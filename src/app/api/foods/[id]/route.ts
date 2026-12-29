import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { respuestaError } from "@/lib/respuesta-error";
import { borrarAlimento, editarAlimento } from "@/servicios/catalogo";

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  kcalPer100g: z.number().optional(),
  proteinPer100g: z.number().optional(),
  fatPer100g: z.number().optional(),
  carbsPer100g: z.number().optional(),
  unitType: z.enum(["grams", "units"]).optional(),
  category: z.string().max(64).optional().nullable(),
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
    await editarAlimento(session.user.id, id, updateSchema.parse(await req.json()));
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
  await borrarAlimento(session.user.id, id);
  return NextResponse.json({ ok: true });
}
