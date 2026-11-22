import type { ProveedorLLM, Transcriptor } from "./contrato";
import { AdaptadorAnthropic } from "./anthropic";
import { AdaptadorOpenAI, TranscriptorOpenAI } from "./openai";
import { elegirModelo, type IdModelo } from "../../dominio/modelos";

type Claves = { openai?: string; anthropic?: string };

/** Sin clave de OpenAI no hay voz: la transcripción solo la hace Whisper. */
export function crearTranscriptor(claves: Claves): Transcriptor | null {
  return claves.openai ? new TranscriptorOpenAI(claves.openai) : null;
}

/** El modelo que eligió el usuario si tiene clave de su proveedor; si no, el que pueda usar. */
export function crearProveedor(
  claves: Claves,
  preferido: string | null
): { proveedor: ProveedorLLM; modelo: IdModelo } | null {
  const elegido = elegirModelo(preferido, { anthropic: !!claves.anthropic, openai: !!claves.openai });
  if (!elegido) return null;
  const proveedor =
    elegido.proveedor === "anthropic"
      ? new AdaptadorAnthropic(claves.anthropic!, elegido.modelo)
      : new AdaptadorOpenAI(claves.openai!, elegido.modelo);
  return { proveedor, modelo: elegido.modelo };
}
