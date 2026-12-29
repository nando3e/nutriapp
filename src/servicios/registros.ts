/** Lo que se apunta en un día: comidas, actividad y peso. */
import { db } from "@/db";
import { activities, activityLogs, foodLogs, foods, idempotencia, weightLogs } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { computeAndSaveDaySnapshot } from "@/lib/day-snapshot";
import { ErrorNegocio } from "./errores";

export const COMIDAS = ["desayuno", "media_manana", "comida", "merienda", "cena", "extra"] as const;
export type Comida = (typeof COMIDAS)[number];

export type LineaComida = { meal?: Comida } & (
  | { foodId: string; quantityGrams?: number | null; quantityUnits?: number | null }
  | { custom: { name: string; kcal: number; protein?: number; fat?: number; carbs?: number } }
);

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** false si esa clave ya se usó: la escritura es un reintento. */
async function reservarClave(tx: Tx, userId: string, clave: string | undefined) {
  if (!clave) return true;
  const filas = await tx.insert(idempotencia).values({ userId, clave }).onConflictDoNothing().returning();
  return filas.length > 0;
}

function comprobarCantidad(
  nombre: string,
  unitType: "grams" | "units",
  c: { quantityGrams?: number | null; quantityUnits?: number | null }
) {
  const [cantidad, otra] = unitType === "units" ? [c.quantityUnits, c.quantityGrams] : [c.quantityGrams, c.quantityUnits];
  const unidad = unitType === "units" ? "unidades" : "gramos";
  if (cantidad == null || otra != null) throw new ErrorNegocio(`«${nombre}» se mide en ${unidad}`);
  if (!(cantidad > 0)) throw new ErrorNegocio(`La cantidad de «${nombre}» debe ser mayor que 0`);
}

/** Registra todas las líneas o ninguna. `repetido` si la clave ya se había usado. */
export async function registrarComidas(userId: string, date: string, lineas: LineaComida[], clave?: string) {
  const resultado = await db.transaction(async (tx) => {
    if (!(await reservarClave(tx, userId, clave))) return { repetido: true, ids: [] as string[] };
    const idsAlimento = lineas.flatMap((l) => ("foodId" in l ? [l.foodId] : []));
    const propios = idsAlimento.length
      ? await tx.select().from(foods).where(and(eq(foods.userId, userId), inArray(foods.id, idsAlimento)))
      : [];
    const valores = lineas.map((l, i) => {
      const comun = { userId, dayDate: date, meal: l.meal ?? "comida" };
      if ("custom" in l) {
        return {
          ...comun,
          customName: l.custom.name,
          customKcal: l.custom.kcal,
          customProtein: l.custom.protein ?? null,
          customFat: l.custom.fat ?? null,
          customCarbs: l.custom.carbs ?? null,
        };
      }
      const alimento = propios.find((f) => f.id === l.foodId);
      if (!alimento) {
        throw new ErrorNegocio(`${lineas.length > 1 ? `Línea ${i + 1}: a` : "A"}limento no encontrado`, 404);
      }
      comprobarCantidad(alimento.name, alimento.unitType, l);
      return { ...comun, foodId: l.foodId, quantityGrams: l.quantityGrams ?? null, quantityUnits: l.quantityUnits ?? null };
    });
    const filas = await tx.insert(foodLogs).values(valores).returning({ id: foodLogs.id });
    return { repetido: false, ids: filas.map((f) => f.id) };
  });
  await computeAndSaveDaySnapshot(userId, date);
  return resultado;
}

export async function fechaDeComida(userId: string, id: string) {
  const [log] = await db
    .select({ dayDate: foodLogs.dayDate })
    .from(foodLogs)
    .where(and(eq(foodLogs.id, id), eq(foodLogs.userId, userId)));
  if (!log) throw new ErrorNegocio("Registro de comida no encontrado", 404);
  return log.dayDate;
}

export async function cambiarCantidadComida(
  userId: string,
  id: string,
  cantidad: { quantityGrams?: number | null; quantityUnits?: number | null }
) {
  const [log] = await db
    .select({ dayDate: foodLogs.dayDate, name: foods.name, unitType: foods.unitType })
    .from(foodLogs)
    .leftJoin(foods, eq(foodLogs.foodId, foods.id))
    .where(and(eq(foodLogs.id, id), eq(foodLogs.userId, userId)));
  if (!log) throw new ErrorNegocio("Registro de comida no encontrado", 404);
  if (!log.name || !log.unitType) {
    throw new ErrorNegocio("Es una comida manual, sin cantidad: bórrala y regístrala de nuevo");
  }
  comprobarCantidad(log.name, log.unitType, cantidad);
  await db
    .update(foodLogs)
    .set({ quantityGrams: cantidad.quantityGrams ?? null, quantityUnits: cantidad.quantityUnits ?? null })
    .where(and(eq(foodLogs.id, id), eq(foodLogs.userId, userId)));
  await computeAndSaveDaySnapshot(userId, log.dayDate);
}

export async function borrarComida(userId: string, id: string) {
  const [log] = await db
    .delete(foodLogs)
    .where(and(eq(foodLogs.id, id), eq(foodLogs.userId, userId)))
    .returning({ dayDate: foodLogs.dayDate });
  if (log) await computeAndSaveDaySnapshot(userId, log.dayDate);
}

export type DatosActividad = {
  activityId?: string | null;
  durationMinutes?: number | null;
  manualKcal?: number | null;
  wahooCorrection?: boolean;
};

export async function registrarActividad(userId: string, date: string, datos: DatosActividad, clave?: string) {
  const { activityId, durationMinutes, manualKcal } = datos;
  if (manualKcal == null && (activityId == null || durationMinutes == null)) {
    throw new ErrorNegocio("Indica la actividad con sus minutos, o las kcal manuales");
  }
  const resultado = await db.transaction(async (tx) => {
    if (!(await reservarClave(tx, userId, clave))) return { repetido: true, id: null };
    if (activityId) {
      const [propia] = await tx
        .select({ id: activities.id })
        .from(activities)
        .where(and(eq(activities.id, activityId), eq(activities.userId, userId)));
      if (!propia) throw new ErrorNegocio("Actividad no encontrada", 404);
    }
    const [fila] = await tx
      .insert(activityLogs)
      .values({
        userId,
        dayDate: date,
        activityId: activityId ?? null,
        durationMinutes: durationMinutes ?? null,
        manualKcal: manualKcal ?? null,
        wahooCorrection: datos.wahooCorrection ?? false,
      })
      .returning({ id: activityLogs.id });
    return { repetido: false, id: fila.id };
  });
  await computeAndSaveDaySnapshot(userId, date);
  return resultado;
}

export async function fechaDeActividad(userId: string, id: string) {
  const [log] = await db
    .select({ dayDate: activityLogs.dayDate })
    .from(activityLogs)
    .where(and(eq(activityLogs.id, id), eq(activityLogs.userId, userId)));
  if (!log) throw new ErrorNegocio("Registro de actividad no encontrado", 404);
  return log.dayDate;
}

export async function borrarRegistroActividad(userId: string, id: string) {
  const [log] = await db
    .delete(activityLogs)
    .where(and(eq(activityLogs.id, id), eq(activityLogs.userId, userId)))
    .returning({ dayDate: activityLogs.dayDate });
  if (log) await computeAndSaveDaySnapshot(userId, log.dayDate);
}

/** Un peso por día: si ya hay, lo sustituye. Sin cintura, conserva la que hubiera. */
export async function registrarPeso(
  userId: string,
  date: string,
  datos: { weightKg: number; waistCm?: number | null; moment?: "start" | "end" }
) {
  const [existente] = await db
    .select({ id: weightLogs.id })
    .from(weightLogs)
    .where(and(eq(weightLogs.userId, userId), eq(weightLogs.date, date)))
    .limit(1);
  const valores = {
    weightKg: datos.weightKg,
    waistCm: datos.waistCm ?? undefined,
    moment: datos.moment ?? ("start" as const),
  };
  if (existente) await db.update(weightLogs).set(valores).where(eq(weightLogs.id, existente.id));
  else await db.insert(weightLogs).values({ userId, date, ...valores });
  await computeAndSaveDaySnapshot(userId, date);
}
