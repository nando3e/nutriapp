import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { respuestaError } from "@/lib/respuesta-error";
import { crearAlimentos, listarAlimentos } from "@/servicios/catalogo";

const createSchema = z.object({
  name: z.string().min(1),
  kcalPer100g: z.number(),
  proteinPer100g: z.number().default(0),
  fatPer100g: z.number().default(0),
  carbsPer100g: z.number().default(0),
  unitType: z.enum(["grams", "units"]).default("grams"),
  category: z.string().max(64).optional().nullable(),
});

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await listarAlimentos(session.user.id));
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    await crearAlimentos(session.user.id, [createSchema.parse(await req.json())]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
