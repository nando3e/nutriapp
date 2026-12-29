import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { esquemaFecha } from "@/dominio/fechas";
import { respuestaError } from "@/lib/respuesta-error";
import { registrarPeso } from "@/servicios/registros";

const bodySchema = z.object({
  date: esquemaFecha,
  weightKg: z.number(),
  waistCm: z.number().nullable().optional(),
  moment: z.enum(["start", "end"]).optional(),
});

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    const { date, ...datos } = bodySchema.parse(await req.json());
    await registrarPeso(session.user.id, date, datos);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
