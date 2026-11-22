/**
 * Cifrado de las claves de API de cada usuario.
 *
 * AES-256-GCM con CLAVE_MAESTRA (32 bytes en base64, del entorno). La clave
 * maestra NO es una API key de consumo: solo cifra y descifra lo que se guarda
 * en `user_api_keys`. Si se pierde o se cambia, lo guardado no se puede leer y
 * cada usuario vuelve a introducir sus claves.
 *
 * Formato guardado: `v1:<iv>:<tag>:<cifrado>`, todo en base64.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = "v1";

export class ErrorCifrado extends Error {}

/** La clave maestra decodificada, o error claro si falta o no mide 32 bytes. */
export function claveMaestra(valor: string | undefined): Buffer {
  if (!valor || !valor.trim()) {
    throw new ErrorCifrado("El cifrado no está configurado (falta CLAVE_MAESTRA)");
  }
  const bytes = Buffer.from(valor.trim(), "base64");
  if (bytes.length !== 32) {
    throw new ErrorCifrado(
      "CLAVE_MAESTRA no es válida: deben ser 32 bytes en base64 (openssl rand -base64 32)"
    );
  }
  return bytes;
}

export function cifrar(texto: string, maestra: Buffer): string {
  const iv = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", maestra, iv);
  const cifrado = Buffer.concat([cifrador.update(texto, "utf8"), cifrador.final()]);
  const tag = cifrador.getAuthTag();
  return [VERSION, iv.toString("base64"), tag.toString("base64"), cifrado.toString("base64")].join(":");
}

export function descifrar(guardado: string, maestra: Buffer): string {
  const partes = guardado.split(":");
  if (partes.length !== 4 || partes[0] !== VERSION) {
    throw new ErrorCifrado("Formato de clave cifrada desconocido");
  }
  const [, iv, tag, cifrado] = partes;
  try {
    const descifrador = createDecipheriv("aes-256-gcm", maestra, Buffer.from(iv, "base64"));
    descifrador.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([
      descifrador.update(Buffer.from(cifrado, "base64")),
      descifrador.final(),
    ]).toString("utf8");
  } catch {
    // GCM falla si el texto se manipuló o la clave maestra no es la misma.
    throw new ErrorCifrado("No se pudo descifrar la clave (¿ha cambiado CLAVE_MAESTRA?)");
  }
}

/** Lo único que se enseña de una clave: sus últimos 4 caracteres. */
export function finalDeClave(clave: string): string {
  return clave.trim().slice(-4);
}
