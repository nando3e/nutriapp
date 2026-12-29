import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { esquemaFecha } from "@/dominio/fechas";
import { respuestaError } from "@/lib/respuesta-error";
import { COMIDAS, registrarComidas } from "@/servicios/registros";

const bodySchemaWithFood = z.object({
  date: esquemaFecha,
  foodId: z.string().uuid(),
  quantityGrams: z.number().nullable(),
  quantityUnits: z.number().nullable(),
  meal: z.enum(COMIDAS).optional(),
});

const customSchema = z.object({
  name: z.string().min(1, "Nombre obligatorio"),
  kcal: z.number().min(0),
  protein: z.number().min(0).optional(),
  fat: z.number().min(0).optional(),
  carbs: z.number().min(0).optional(),
});

const bodySchemaWithCustom = z.object({
  date: esquemaFecha,
  meal: z.enum(COMIDAS).optional(),
  custom: customSchema,
});

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    const body = await req.json();
    const { date, ...linea } =
      body?.custom != null ? bodySchemaWithCustom.parse(body) : bodySchemaWithFood.parse(body);
    await registrarComidas(session.user.id, date, [linea]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
