/** Alimentos y actividades de cada usuario. */
import { db } from "@/db";
import { activities, activityLogs, days, foodLogs, foods } from "@/db/schema";
import { and, asc, count, eq } from "drizzle-orm";
import { ErrorNegocio } from "./errores";

export type DatosAlimento = Pick<
  typeof foods.$inferInsert,
  "name" | "kcalPer100g" | "proteinPer100g" | "fatPer100g" | "carbsPer100g" | "unitType" | "category"
>;

export function listarAlimentos(userId: string) {
  return db.select().from(foods).where(eq(foods.userId, userId)).orderBy(asc(foods.category), asc(foods.name));
}

export function crearAlimentos(userId: string, alimentos: DatosAlimento[]) {
  return db
    .insert(foods)
    .values(alimentos.map((a) => ({ ...a, userId })))
    .returning();
}

export async function editarAlimento(userId: string, id: string, cambios: Partial<DatosAlimento>) {
  // Un campo sin valor no se toca; category admite null para vaciarla.
  const set = Object.fromEntries(
    Object.entries(cambios).filter(([k, v]) => v !== undefined && (v !== null || k === "category"))
  );
  const propio = and(eq(foods.id, id), eq(foods.userId, userId));
  const [fila] = Object.keys(set).length
    ? await db.update(foods).set(set).where(propio).returning()
    : await db.select().from(foods).where(propio);
  if (!fila) throw new ErrorNegocio("Alimento no encontrado", 404);
  return fila;
}

/** Nombre y cuántos registros del diario dependen de él. */
export async function usoDeAlimento(userId: string, id: string) {
  const [a] = await db.select({ name: foods.name }).from(foods).where(and(eq(foods.id, id), eq(foods.userId, userId)));
  if (!a) throw new ErrorNegocio("Alimento no encontrado", 404);
  const [{ n, cerrados }] = await db
    .select({ n: count(), cerrados: count(days.closedAt) })
    .from(foodLogs)
    .leftJoin(days, and(eq(days.userId, foodLogs.userId), eq(days.date, foodLogs.dayDate)))
    .where(eq(foodLogs.foodId, id));
  return { name: a.name, registros: n, enDiasCerrados: cerrados };
}

/** Borra también sus registros del diario (cascada en BD). */
export async function borrarAlimento(userId: string, id: string) {
  await db.delete(foods).where(and(eq(foods.id, id), eq(foods.userId, userId)));
}

export function listarActividades(userId: string) {
  return db.select().from(activities).where(eq(activities.userId, userId)).orderBy(activities.name);
}

export async function crearActividad(userId: string, datos: { name: string; met: number }) {
  const [fila] = await db.insert(activities).values({ ...datos, userId }).returning();
  return fila;
}

export async function usoDeActividad(userId: string, id: string) {
  const [a] = await db
    .select({ name: activities.name })
    .from(activities)
    .where(and(eq(activities.id, id), eq(activities.userId, userId)));
  if (!a) throw new ErrorNegocio("Actividad no encontrada", 404);
  const [{ n }] = await db.select({ n: count() }).from(activityLogs).where(eq(activityLogs.activityId, id));
  return { name: a.name, registros: n };
}

/** Sus registros se quedan, pero sin MET: dejan de sumar gasto. */
export async function borrarActividad(userId: string, id: string) {
  await db.delete(activities).where(and(eq(activities.id, id), eq(activities.userId, userId)));
}
