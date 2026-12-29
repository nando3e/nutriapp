import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { respuestaError } from "@/lib/respuesta-error";
import { borrarComida, cambiarCantidadComida } from "@/servicios/registros";

const patchSchema = z.object({
  quantityGrams: z.number().positive().optional().nullable(),
  quantityUnits: z.number().positive().optional().nullable(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const { id } = await params;
  try {
    await cambiarCantidadComida(session.user.id, id, patchSchema.parse(await req.json()));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const { id } = await params;
  await borrarComida(session.user.id, id);
  return NextResponse.json({ ok: true });
}
