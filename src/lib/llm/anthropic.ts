import Anthropic from "@anthropic-ai/sdk";
import { ErrorLLM, type PeticionJSON, type ProveedorLLM } from "./contrato";

// Haiku 5.5 no tiene fallback en servidor: con él, el parámetro sobra.
const CON_FALLBACK = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);

export class AdaptadorAnthropic implements ProveedorLLM {
  readonly nombre = "anthropic" as const;
  private cliente: Anthropic;

  constructor(apiKey: string, private modelo: string) {
    this.cliente = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 });
  }

  async extraerJSON({ sistema, usuario, esquema }: PeticionJSON): Promise<unknown> {
    let respuesta: Anthropic.Beta.BetaMessage;
    try {
      respuesta = await this.cliente.beta.messages.create({
        model: this.modelo,
        max_tokens: 4000,
        // Si el modelo rechaza la petición, la API la repite en otro modelo.
        ...(CON_FALLBACK.has(this.modelo)
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
          : {}),
        // Extraer cuatro campos de una frase no necesita pensar mucho.
        output_config: { effort: "low", format: { type: "json_schema", schema: esquema } },
        system: sistema,
        messages: [{ role: "user", content: usuario }],
      });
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
    if (respuesta.stop_reason === "max_tokens") throw new ErrorLLM("El dictado es demasiado largo");
    const texto = respuesta.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    try {
      return JSON.parse(texto);
    } catch {
      throw new ErrorLLM("La respuesta del modelo no es JSON");
    }
  }
}
