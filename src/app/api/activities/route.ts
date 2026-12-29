import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { respuestaError } from "@/lib/respuesta-error";
import { crearActividad, listarActividades } from "@/servicios/catalogo";

const createSchema = z.object({
  name: z.string().min(1),
  met: z.number().positive(),
});

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await listarActividades(session.user.id));
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    await crearActividad(session.user.id, createSchema.parse(await req.json()));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
