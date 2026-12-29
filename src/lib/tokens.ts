/** Tokens de acceso de cada usuario, solo en servidor. */
import { db } from "@/db";
import { agenteTokens } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { generarToken, hashDeToken, tokenDeCabecera, type Permiso } from "@/dominio/tokens";

/** Lo que puede ver el navegador: ni el token ni su hash. */
export async function listarTokens(userId: string) {
  return db
    .select({
      id: agenteTokens.id,
      nombre: agenteTokens.nombre,
      permiso: agenteTokens.permiso,
      final: agenteTokens.final,
      ultimoUso: agenteTokens.ultimoUso,
      createdAt: agenteTokens.createdAt,
    })
    .from(agenteTokens)
    .where(eq(agenteTokens.userId, userId))
    .orderBy(desc(agenteTokens.createdAt));
}

/** Devuelve el token en claro: es la única vez que existe fuera del cliente. */
export async function crearToken(userId: string, nombre: string, permiso: Permiso): Promise<string> {
  const token = generarToken();
  await db.insert(agenteTokens).values({
    userId,
    nombre,
    permiso,
    tokenHash: hashDeToken(token),
    final: token.slice(-4),
  });
  return token;
}

export async function revocarToken(userId: string, id: string) {
  await db.delete(agenteTokens).where(and(eq(agenteTokens.id, id), eq(agenteTokens.userId, userId)));
}

/** De quién es la petición y qué puede hacer, o null si el token no vale. */
export async function autenticarAgente(
  cabecera: string | null
): Promise<{ userId: string; permiso: Permiso } | null> {
  const token = tokenDeCabecera(cabecera);
  if (!token) return null;
  const [fila] = await db
    .update(agenteTokens)
    .set({ ultimoUso: new Date() })
    .where(eq(agenteTokens.tokenHash, hashDeToken(token)))
    .returning({ userId: agenteTokens.userId, permiso: agenteTokens.permiso });
  return fila ? { userId: fila.userId, permiso: fila.permiso as Permiso } : null;
}
