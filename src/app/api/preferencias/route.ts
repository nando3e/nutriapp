import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { db } from "@/db";
import { userPreferencias } from "@/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { MODELOS, MODELO_POR_DEFECTO, esModelo } from "@/dominio/modelos";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const [fila] = await db
    .select({ modeloVoz: userPreferencias.modeloVoz })
    .from(userPreferencias)
    .where(eq(userPreferencias.userId, session.user.id))
    .limit(1);
  return NextResponse.json({
    modeloVoz: esModelo(fila?.modeloVoz) ? fila.modeloVoz : MODELO_POR_DEFECTO,
    modelos: MODELOS,
  });
}

const schema = z.object({
  modeloVoz: z.string().refine(esModelo, "Modelo desconocido"),
});

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Datos inválidos" }, { status: 400 });
  }
  const valores = { modeloVoz: parsed.data.modeloVoz, updatedAt: new Date() };
  await db
    .insert(userPreferencias)
    .values({ userId: session.user.id, ...valores })
    .onConflictDoUpdate({ target: userPreferencias.userId, set: valores });
  return NextResponse.json({ modeloVoz: parsed.data.modeloVoz });
}
