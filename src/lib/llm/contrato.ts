/**
 * Contrato propio de LLM: lo único que la app pide a un modelo es extraer un
 * JSON con un esquema dado. Dos adaptadores (Anthropic y OpenAI) lo cumplen;
 * el resto de la app no sabe cuál hay detrás.
 */
export class ErrorLLM extends Error {}

/** Cómo empieza la pista de vocabulario que se pasa a Whisper. */
export const PREFIJO_PISTA = "Registro de comidas. Alimentos:";

export type PeticionJSON = {
  sistema: string;
  usuario: string;
  /** JSON Schema estricto (todo required, additionalProperties: false). */
  esquema: Record<string, unknown>;
  nombre: string;
};

export interface ProveedorLLM {
  readonly nombre: "anthropic" | "openai";
  /** Devuelve el JSON parseado, sin validar: la validación es de quien llama. */
  extraerJSON(peticion: PeticionJSON): Promise<unknown>;
}

export interface Transcriptor {
  transcribir(audio: Blob, opciones: { vocabulario: string[]; nombreFichero: string }): Promise<string>;
}
