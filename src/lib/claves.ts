/**
 * Claves de API de cada usuario, solo en servidor.
 *
 * Cada usuario usa SUS claves: no hay respaldo con las de otro ni con env.
 * La clave en claro solo existe en memoria durante la petición.
 */
import { db } from "@/db";
import { userApiKeys } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { claveMaestra, cifrar, descifrar, finalDeClave } from "@/dominio/cifrado";

export const PROVEEDORES = ["openai", "anthropic"] as const;
export type Proveedor = (typeof PROVEEDORES)[number];

export type EstadoClave = { proveedor: Proveedor; configurada: boolean; final: string | null };

/** Lo que puede ver el navegador: si está y sus 4 últimos caracteres. */
export async function estadoDeClaves(userId: string): Promise<EstadoClave[]> {
  const filas = await db
    .select({ proveedor: userApiKeys.proveedor, final: userApiKeys.final })
    .from(userApiKeys)
    .where(eq(userApiKeys.userId, userId));
  return PROVEEDORES.map((proveedor) => {
    const fila = filas.find((f) => f.proveedor === proveedor);
    return { proveedor, configurada: !!fila, final: fila?.final ?? null };
  });
}

export async function guardarClave(userId: string, proveedor: Proveedor, clave: string) {
  const maestra = claveMaestra(process.env.CLAVE_MAESTRA);
  const limpia = clave.trim();
  const valores = {
    valorCifrado: cifrar(limpia, maestra),
    final: finalDeClave(limpia),
    updatedAt: new Date(),
  };
  await db
    .insert(userApiKeys)
    .values({ userId, proveedor, ...valores })
    .onConflictDoUpdate({ target: [userApiKeys.userId, userApiKeys.proveedor], set: valores });
}

export async function borrarClave(userId: string, proveedor: Proveedor) {
  await db
    .delete(userApiKeys)
    .where(and(eq(userApiKeys.userId, userId), eq(userApiKeys.proveedor, proveedor)));
}

/** Las claves descifradas del usuario. Las que no se pueden leer no cuentan. */
export async function clavesDescifradas(userId: string): Promise<Partial<Record<Proveedor, string>>> {
  const filas = await db
    .select()
    .from(userApiKeys)
    .where(eq(userApiKeys.userId, userId));
  if (filas.length === 0) return {};
  let maestra: Buffer;
  try {
    maestra = claveMaestra(process.env.CLAVE_MAESTRA);
  } catch (e) {
    console.error("[claves]", (e as Error).message);
    return {};
  }
  const resultado: Partial<Record<Proveedor, string>> = {};
  for (const fila of filas) {
    try {
      resultado[fila.proveedor as Proveedor] = descifrar(fila.valorCifrado, maestra);
    } catch (e) {
      console.error(`[claves] ${fila.proveedor} de ${userId}:`, (e as Error).message);
    }
  }
  return resultado;
}
