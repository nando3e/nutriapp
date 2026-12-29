/** Lo que se apunta en un día: comidas, actividad y peso. */
import { createHash } from "node:crypto";
import { db } from "@/db";
import { activities, activityLogs, foodLogs, foods, idempotencia, weightLogs } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { computeAndSaveDaySnapshot } from "@/lib/day-snapshot";
import { exigirDiaAbierto } from "./dia";
import { ErrorNegocio } from "./errores";

export const COMIDAS = ["desayuno", "media_manana", "comida", "merienda", "cena", "extra"] as const;
export type Comida = (typeof COMIDAS)[number];

export type LineaComida = { meal?: Comida } & (
  | { foodId: string; quantityGrams?: number | null; quantityUnits?: number | null }
  | { custom: { name: string; kcal: number; protein?: number; fat?: number; carbs?: number } }
);

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type OpcionesEscritura = {
  /** Repetirla con el mismo contenido no vuelve a escribir. */
  clave?: string;
  /** Los agentes no pueden escribir en un día cerrado; la web sí. */
  soloDiaAbierto?: boolean;
};

/**
 * Escribe una sola vez por clave. Un reintento devuelve los ids originales aunque
 * el día se haya cerrado después; la misma clave con otro contenido es un error.
 */
async function escribirUnaVez(
  userId: string,
  date: string,
  contenido: unknown,
  { clave, soloDiaAbierto }: OpcionesEscritura,
  escribir: (tx: Tx) => Promise<string[]>
) {
  const resultado = await db.transaction(async (tx) => {
    const huella = createHash("sha256").update(JSON.stringify([date, contenido])).digest("hex");
    const esta = and(eq(idempotencia.userId, userId), eq(idempotencia.clave, clave ?? ""));
    if (clave) {
      // Si otra petición con la misma clave está a medias, espera a que termine.
      const nuevas = await tx
        .insert(idempotencia)
        .values({ userId, clave, huella, ids: [] })
        .onConflictDoNothing()
        .returning({ clave: idempotencia.clave });
      if (nuevas.length === 0) {
        const [previa] = await tx.select().from(idempotencia).where(esta);
        if (previa.huella !== huella) {
          throw new ErrorNegocio(
            "No se ha registrado nada: esa clave_idempotencia ya se usó con otro contenido. Mira ver_dia por si ya está apuntado antes de repetir con una clave nueva",
            409
          );
        }
        return { repetido: true, ids: previa.ids };
      }
    }
    if (soloDiaAbierto) await exigirDiaAbierto(userId, date, tx);
    const ids = await escribir(tx);
    if (clave) await tx.update(idempotencia).set({ ids }).where(esta);
    return { repetido: false, ids };
  });
  // Un reintento no ha escrito nada: recalcular pisaría las kcal de un día cerrado.
  if (!resultado.repetido) await computeAndSaveDaySnapshot(userId, date);
  return resultado;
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
export async function registrarComidas(
  userId: string,
  date: string,
  lineas: LineaComida[],
  opciones: OpcionesEscritura = {}
) {
  return escribirUnaVez(userId, date, lineas, opciones, async (tx) => {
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
    return filas.map((f) => f.id);
  });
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

export async function registrarActividad(
  userId: string,
  date: string,
  datos: DatosActividad,
  opciones: OpcionesEscritura = {}
) {
  const { activityId, durationMinutes, manualKcal } = datos;
  if (manualKcal == null && (activityId == null || durationMinutes == null)) {
    throw new ErrorNegocio("Indica la actividad con sus minutos, o las kcal manuales");
  }
  return escribirUnaVez(userId, date, datos, opciones, async (tx) => {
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
    return [fila.id];
  });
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
  const valores = {
    weightKg: datos.weightKg,
    waistCm: datos.waistCm ?? undefined,
    moment: datos.moment ?? ("start" as const),
  };
  await db.transaction(async (tx) => {
    // Sin esto, dos peticiones a la vez dejarían dos pesos el mismo día.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`peso:${userId}:${date}`}, 0))`);
    const [existente] = await tx
      .select({ id: weightLogs.id })
      .from(weightLogs)
      .where(and(eq(weightLogs.userId, userId), eq(weightLogs.date, date)))
      .limit(1);
    if (existente) await tx.update(weightLogs).set(valores).where(eq(weightLogs.id, existente.id));
    else await tx.insert(weightLogs).values({ userId, date, ...valores });
  });
  await computeAndSaveDaySnapshot(userId, date);
}
