import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { esquemaFecha } from "@/dominio/fechas";
import { respuestaError } from "@/lib/respuesta-error";
import { registrarActividad } from "@/servicios/registros";

const bodySchema = z.object({
  date: esquemaFecha,
  activityId: z.string().uuid().nullable(),
  durationMinutes: z.number().nullable(),
  manualKcal: z.number().nullable(),
  wahooCorrection: z.boolean().optional(),
});

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    const { date, ...datos } = bodySchema.parse(await req.json());
    await registrarActividad(session.user.id, date, datos);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
