import Anthropic from "@anthropic-ai/sdk";
import { ErrorLLM, type PeticionJSON, type ProveedorLLM } from "./contrato";
import { admiteFallback } from "../../dominio/modelos";

/** El cuerpo de la petición, aparte para poder comprobarlo sin red. */
export function parametrosAnthropic(
  modelo: string,
  { sistema, usuario, esquema }: PeticionJSON
): Anthropic.Beta.MessageCreateParamsNonStreaming {
  return {
    model: modelo,
    max_tokens: 4000,
    // En los modelos que lo tienen, si el modelo rechaza la petición, la API
    // la repite en otro. Cuáles lo tienen está en MODELOS.
    ...(admiteFallback(modelo) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    // Extraer cuatro campos de una frase no necesita pensar mucho.
    output_config: { effort: "low", format: { type: "json_schema", schema: esquema } },
    system: sistema,
    messages: [{ role: "user", content: usuario }],
  };
}

/** Texto de la respuesta; si hubo fallback, solo lo del modelo que respondió. */
export function textoDeRespuesta(contenido: readonly Anthropic.Beta.BetaContentBlock[]): string {
  const ultimoFallback = contenido.map((b) => b.type).lastIndexOf("fallback");
  return contenido
    .slice(ultimoFallback + 1)
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

export class AdaptadorAnthropic implements ProveedorLLM {
  readonly nombre = "anthropic" as const;
  private cliente: Anthropic;

  constructor(apiKey: string, readonly modelo: string) {
    this.cliente = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 });
  }

  async extraerJSON(peticion: PeticionJSON): Promise<unknown> {
    let respuesta: Anthropic.Beta.BetaMessage;
    try {
      respuesta = await this.cliente.beta.messages.create(parametrosAnthropic(this.modelo, peticion));
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
        throw new ErrorLLM("La clave de Anthropic no es válida");
      }
      if (error instanceof Anthropic.RateLimitError) {
        throw new ErrorLLM("Anthropic está limitando las peticiones; prueba en un momento");
      }
      if (error instanceof Anthropic.APIError) {
        console.error("[anthropic]", error.status, error.message);
        throw new ErrorLLM(`Anthropic respondió con error ${error.status ?? ""}`.trim());
      }
      throw new ErrorLLM("No se pudo contactar con Anthropic");
    }

    if (respuesta.stop_reason === "refusal") throw new ErrorLLM("El modelo no quiso interpretar el dictado");
    // El tope incluye lo que el modelo piensa: no siempre es culpa del dictado.
    if (respuesta.stop_reason === "max_tokens") throw new ErrorLLM("El modelo se quedó sin espacio para responder");
    const texto = textoDeRespuesta(respuesta.content);
    try {
      return JSON.parse(texto);
    } catch {
      throw new ErrorLLM("La respuesta del modelo no es JSON");
    }
  }
}
