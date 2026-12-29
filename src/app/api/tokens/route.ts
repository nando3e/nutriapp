import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { PERMISOS } from "@/dominio/tokens";
import { crearToken, listarTokens, revocarToken } from "@/lib/tokens";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await listarTokens(session.user.id));
}

const crearSchema = z.object({
  nombre: z.string().trim().min(1, "Ponle un nombre").max(60),
  permiso: z.enum(PERMISOS),
});

/** Única respuesta que contiene el token completo. */
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const parsed = crearSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Datos inválidos" }, { status: 400 });
  }
  const token = await crearToken(session.user.id, parsed.data.nombre, parsed.data.permiso);
  return NextResponse.json(
    { token, tokens: await listarTokens(session.user.id) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const id = z.string().uuid().safeParse(new URL(req.url).searchParams.get("id"));
  if (!id.success) {
    return NextResponse.json({ error: "Token desconocido" }, { status: 400 });
  }
  await revocarToken(session.user.id, id.data);
  return NextResponse.json(await listarTokens(session.user.id));
}
