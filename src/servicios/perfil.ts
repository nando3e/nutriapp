import { db } from "@/db";
import { profiles, weightLogs } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

/** Perfil con el último peso registrado, o null si aún no lo ha rellenado. */
export async function verPerfil(userId: string) {
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const [ultimo] = await db
    .select({ weightKg: weightLogs.weightKg, date: weightLogs.date })
    .from(weightLogs)
    .where(eq(weightLogs.userId, userId))
    .orderBy(desc(weightLogs.date))
    .limit(1);
  return p ? { ...p, latestWeightKg: ultimo?.weightKg ?? null, latestWeightDate: ultimo?.date ?? null } : null;
}

export type CambiosPerfil = Partial<
  Omit<typeof profiles.$inferInsert, "id" | "userId" | "createdAt" | "updatedAt">
>;

/** Cambia solo los campos que llegan; crea el perfil si no existía. */
export async function editarPerfil(userId: string, data: CambiosPerfil) {
  const [existing] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) updatePayload[k] = v === "" ? null : v;
  }
  if (existing) {
    await db
      .update(profiles)
      .set(updatePayload as typeof profiles.$inferInsert)
      .where(eq(profiles.id, existing.id));
  } else {
    const insertData: Record<string, unknown> = { userId };
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined && v !== "") insertData[k] = v;
    }
    await db.insert(profiles).values(insertData as typeof profiles.$inferInsert);
  }
}
