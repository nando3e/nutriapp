/**
 * OpenAI por HTTP directo: Whisper para transcribir (siempre OpenAI) y chat
 * con json_schema cuando el usuario no tiene clave de Anthropic.
 */
import { ErrorLLM, PREFIJO_PISTA, type PeticionJSON, type ProveedorLLM, type Transcriptor } from "./contrato";

const BASE = "https://api.openai.com/v1";
const MODELO_CHAT = "gpt-5-mini";
const MODELO_VOZ = "whisper-1";
// Whisper corta el prompt a 224 tokens; con los nombres más probables basta.
const MAX_PISTA = 700;

async function errorDeOpenAI(respuesta: Response, que: string): Promise<ErrorLLM> {
  if (respuesta.status === 401 || respuesta.status === 403) {
    return new ErrorLLM("La clave de OpenAI no es válida");
  }
  if (respuesta.status === 429) {
    return new ErrorLLM("OpenAI está limitando las peticiones o no hay saldo en la cuenta");
  }
  const detalle = (await respuesta.text().catch(() => "")).slice(0, 200);
  console.error(`[openai] ${que} ${respuesta.status}: ${detalle}`);
  return new ErrorLLM(`OpenAI respondió con error ${respuesta.status} al ${que}`);
}

export class TranscriptorOpenAI implements Transcriptor {
  constructor(private apiKey: string) {}

  async transcribir(audio: Blob, { vocabulario, nombreFichero }: { vocabulario: string[]; nombreFichero: string }) {
    if (audio.size === 0) throw new ErrorLLM("El dictado llegó vacío");
    const datos = new FormData();
    datos.append("file", audio, nombreFichero);
    datos.append("model", MODELO_VOZ);
    datos.append("language", "es");
    // El truco que más acierto da: los nombres de los alimentos como contexto.
    if (vocabulario.length > 0) {
      datos.append("prompt", `${PREFIJO_PISTA} ${vocabulario.join(", ")}.`.slice(0, MAX_PISTA));
    }
    let respuesta: Response;
    try {
      respuesta = await fetch(`${BASE}/audio/transcriptions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: datos,
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new ErrorLLM("No se pudo contactar con OpenAI para transcribir");
    }
    if (!respuesta.ok) throw await errorDeOpenAI(respuesta, "transcribir");
    const cuerpo = (await respuesta.json().catch(() => null)) as { text?: unknown } | null;
    if (typeof cuerpo?.text !== "string") throw new ErrorLLM("Transcripción inesperada");
    return cuerpo.text.trim();
  }
}

export class AdaptadorOpenAI implements ProveedorLLM {
  readonly nombre = "openai" as const;
  constructor(private apiKey: string) {}

  async extraerJSON({ sistema, usuario, esquema, nombre }: PeticionJSON): Promise<unknown> {
    let respuesta: Response;
    try {
      respuesta = await fetch(`${BASE}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: MODELO_CHAT,
          // Separar unas líneas no necesita razonar: menos espera.
          reasoning_effort: "low",
          messages: [
            { role: "system", content: sistema },
            { role: "user", content: usuario },
          ],
          response_format: { type: "json_schema", json_schema: { name: nombre, strict: true, schema: esquema } },
        }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new ErrorLLM("No se pudo contactar con OpenAI");
    }
    if (!respuesta.ok) throw await errorDeOpenAI(respuesta, "interpretar");
    const cuerpo = (await respuesta.json().catch(() => null)) as {
      choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[];
    } | null;
    const eleccion = cuerpo?.choices?.[0];
    const mensaje = eleccion?.message;
    if (eleccion?.finish_reason === "length") throw new ErrorLLM("El dictado es demasiado largo");
    if (mensaje?.refusal) throw new ErrorLLM("El modelo no quiso interpretar el dictado");
    try {
      return JSON.parse(mensaje?.content ?? "");
    } catch {
      throw new ErrorLLM("La respuesta del modelo no es JSON");
    }
  }
}
