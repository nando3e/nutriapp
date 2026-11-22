import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { PROVEEDORES, borrarClave, estadoDeClaves, guardarClave } from "@/lib/claves";
import { ErrorCifrado } from "@/dominio/cifrado";

/** Nunca devuelve la clave: solo si está configurada y su final. */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await estadoDeClaves(session.user.id));
}

const guardarSchema = z.object({
  proveedor: z.enum(PROVEEDORES),
  clave: z
    .string()
    .trim()
    .min(10, "La clave parece demasiado corta")
    .max(500)
    // Un pegado con espacios o caracteres raros rompería la cabecera Authorization.
    .regex(/^[\x21-\x7e]+$/, "La clave tiene caracteres no válidos (¿espacios o saltos de línea?)"),
});

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const parsed = guardarSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Datos inválidos" }, { status: 400 });
  }
  try {
    await guardarClave(session.user.id, parsed.data.proveedor, parsed.data.clave);
  } catch (e) {
    if (e instanceof ErrorCifrado) {
      return NextResponse.json({ error: e.message }, { status: 503 });
    }
    console.error("[claves] guardar:", e);
    return NextResponse.json({ error: "No se pudo guardar la clave" }, { status: 500 });
  }
  return NextResponse.json(await estadoDeClaves(session.user.id));
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const proveedor = new URL(req.url).searchParams.get("proveedor");
  const parsed = z.enum(PROVEEDORES).safeParse(proveedor);
  if (!parsed.success) {
    return NextResponse.json({ error: "Proveedor desconocido" }, { status: 400 });
  }
  await borrarClave(session.user.id, parsed.data);
  return NextResponse.json(await estadoDeClaves(session.user.id));
}
