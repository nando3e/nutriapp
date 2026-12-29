/** Tokens de acceso para agentes. Aleatorios de 32 bytes: basta SHA-256. */
import { createHash, randomBytes } from "node:crypto";

export const PERMISOS = ["lectura", "escritura"] as const;
export type Permiso = (typeof PERMISOS)[number];

const FORMATO = /^nutri_[A-Za-z0-9_-]{43}$/;

export function generarToken(): string {
  return `nutri_${randomBytes(32).toString("base64url")}`;
}

export function hashDeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** El token de una cabecera `Authorization: Bearer …`, o null si no lo es. */
export function tokenDeCabecera(cabecera: string | null): string | null {
  const token = /^Bearer\s+(\S+)\s*$/i.exec(cabecera ?? "")?.[1];
  return token && FORMATO.test(token) ? token : null;
}
