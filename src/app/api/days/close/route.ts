import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { esquemaFecha } from "@/dominio/fechas";
import { respuestaError } from "@/lib/respuesta-error";
import { cerrarDia } from "@/servicios/dia";

const bodySchema = z.object({
  date: esquemaFecha,
  close: z.boolean(),
});

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    const body = await req.json();
    const { date, close } = bodySchema.parse(body);
    await cerrarDia(session.user.id, date, close);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
