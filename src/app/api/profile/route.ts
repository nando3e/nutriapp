import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { respuestaError } from "@/lib/respuesta-error";
import { editarPerfil, verPerfil } from "@/servicios/perfil";

const updateSchema = z.object({
  name: z.string().optional().nullable(),
  sex: z.enum(["male", "female"]).optional().nullable(),
  birthDate: z.string().optional().nullable(),
  heightCm: z.union([z.number(), z.string()]).optional().nullable().transform((v) => (v === "" || v === null || v === undefined ? undefined : Number(v))),
  targetWeightKg: z.union([z.number(), z.string()]).optional().nullable().transform((v) => (v === "" || v === null || v === undefined ? undefined : Number(v))),
  targetDate: z.string().optional().nullable(),
  calorieGoal: z.union([z.number(), z.string()]).optional().transform((v) => (v === "" || v === null || v === undefined ? undefined : Number(v))),
  proteinGoal: z.union([z.number(), z.string()]).optional().transform((v) => (v === "" || v === null || v === undefined ? undefined : Number(v))),
  fatGoal: z.union([z.number(), z.string()]).optional().nullable().transform((v) => (v === "" || v === null || v === undefined ? undefined : Number(v))),
  carbGoal: z.union([z.number(), z.string()]).optional().nullable().transform((v) => (v === "" || v === null || v === undefined ? undefined : Number(v))),
  neatFactor: z.union([z.number(), z.string()]).optional().nullable().transform((v) => (v === "" || v === null || v === undefined ? undefined : Number(v))),
});

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await verPerfil(session.user.id));
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    const body = await req.json();
    const data = updateSchema.parse(body);
    await editarPerfil(session.user.id, data);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
