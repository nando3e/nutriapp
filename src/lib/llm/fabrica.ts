import type { ProveedorLLM, Transcriptor } from "./contrato";
import { AdaptadorAnthropic } from "./anthropic";
import { AdaptadorOpenAI, TranscriptorOpenAI } from "./openai";

type Claves = { openai?: string; anthropic?: string };

/** Sin clave de OpenAI no hay voz: la transcripción solo la hace Whisper. */
export function crearTranscriptor(claves: Claves): Transcriptor | null {
  return claves.openai ? new TranscriptorOpenAI(claves.openai) : null;
}

/** Anthropic si el usuario tiene su clave; si no, OpenAI. */
export function crearProveedor(claves: Claves): ProveedorLLM | null {
  if (claves.anthropic) return new AdaptadorAnthropic(claves.anthropic);
  if (claves.openai) return new AdaptadorOpenAI(claves.openai);
  return null;
}
