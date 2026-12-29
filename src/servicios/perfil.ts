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
