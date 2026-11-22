import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { db } from "@/db";
import { foods, userPreferencias } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { clavesDescifradas, estadoDeClaves } from "@/lib/claves";
import { crearProveedor, crearTranscriptor } from "@/lib/llm/fabrica";
import { ErrorLLM } from "@/lib/llm/contrato";
import { interpretarDictado } from "@/lib/voz/interpretar";

export const runtime = "nodejs";
// Transcribir + interpretar puede pasar de los 10 s por defecto de algunos proxies.
export const maxDuration = 60;

// Un dictado de más de esto no es un dictado.
const MAX_AUDIO = 10 * 1024 * 1024;

/** Propone qué registrar a partir de un dictado. No escribe nada. */
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const userId = session.user.id;

  const claves = await clavesDescifradas(userId);
  const [preferencias] = await db
    .select({ modeloVoz: userPreferencias.modeloVoz })
    .from(userPreferencias)
    .where(eq(userPreferencias.userId, userId))
    .limit(1);
  const transcriptor = crearTranscriptor(claves);
  const elegido = crearProveedor(claves, preferencias?.modeloVoz ?? null);
  if (!transcriptor || !elegido) {
    const estado = await estadoDeClaves(userId);
    const openai = estado.find((e) => e.proveedor === "openai");
    const error =
      openai?.configurada && !openai.legible
        ? "Tu clave de OpenAI no se puede leer (ha cambiado el cifrado del servidor): vuelve a guardarla en Perfil"
        : "Configura tu clave de OpenAI en Perfil para usar la voz";
    return NextResponse.json({ error }, { status: 503 });
  }

  let datos: FormData;
  try {
    datos = await req.formData();
  } catch {
    return NextResponse.json({ error: "No llegó el audio" }, { status: 400 });
  }
  const audio = datos.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json({ error: "No llegó el audio" }, { status: 400 });
  }
  if (audio.size > MAX_AUDIO) {
    return NextResponse.json({ error: "El dictado es demasiado largo" }, { status: 413 });
  }
  const comidaActual = String(datos.get("comidaActual") ?? "comida");
  const nombreFichero = audio instanceof File && audio.name ? audio.name : "dictado.webm";

  const alimentos = await db
    .select({
      id: foods.id,
      name: foods.name,
      unitType: foods.unitType,
      kcalPer100g: foods.kcalPer100g,
      proteinPer100g: foods.proteinPer100g,
      fatPer100g: foods.fatPer100g,
      carbsPer100g: foods.carbsPer100g,
    })
    .from(foods)
    .where(eq(foods.userId, userId))
    // Orden estable: decide qué nombres caben en la pista de Whisper.
    .orderBy(asc(foods.name));

  try {
    const resultado = await interpretarDictado({
      audio,
      nombreFichero,
      alimentos,
      comidaActual,
      transcriptor,
      proveedor: elegido.proveedor,
    });
    return NextResponse.json({ ...resultado, modelo: elegido.modelo });
  } catch (e) {
    if (e instanceof ErrorLLM) {
      return NextResponse.json({ error: e.message }, { status: 502 });
    }
    console.error("[voz] interpretar:", e);
    return NextResponse.json({ error: "No se pudo interpretar el dictado" }, { status: 500 });
  }
}
