/**
 * Qué modelo interpreta el dictado. Lo elige cada usuario en Perfil; si el
 * elegido es de un proveedor del que no tiene clave, se usa el mejor de los
 * que sí puede usar. La transcripción no entra aquí: siempre es Whisper.
 */
export type ProveedorModelo = "anthropic" | "openai";

export const MODELOS = [
  { id: "claude-haiku-5-5", proveedor: "anthropic", nombre: "Claude Haiku 5.5", nota: "rápido y barato (recomendado)" },
  { id: "claude-sonnet-5-5", proveedor: "anthropic", nombre: "Claude Sonnet 5.5", nota: "intermedio" },
  { id: "claude-opus-5-5", proveedor: "anthropic", nombre: "Claude Opus 5.5", nota: "el más capaz, el más caro" },
  { id: "gpt-5-mini", proveedor: "openai", nombre: "OpenAI GPT-5 mini", nota: "usa tu clave de OpenAI" },
] as const satisfies readonly { id: string; proveedor: ProveedorModelo; nombre: string; nota: string }[];

export type IdModelo = (typeof MODELOS)[number]["id"];

export const MODELO_POR_DEFECTO: IdModelo = "claude-haiku-5-5";
const RESPALDO: Record<ProveedorModelo, IdModelo> = { anthropic: "claude-haiku-5-5", openai: "gpt-5-mini" };

export function esModelo(id: unknown): id is IdModelo {
  return MODELOS.some((m) => m.id === id);
}

export function proveedorDe(id: IdModelo): ProveedorModelo {
  return MODELOS.find((m) => m.id === id)!.proveedor;
}

/**
 * El modelo que se usará de verdad. El preferido si hay clave de su
 * proveedor; si no, Anthropic antes que OpenAI; null si no hay ninguna.
 */
export function elegirModelo(
  preferido: string | null | undefined,
  claves: { anthropic?: boolean; openai?: boolean }
): { modelo: IdModelo; proveedor: ProveedorModelo } | null {
  const id: IdModelo = esModelo(preferido) ? preferido : MODELO_POR_DEFECTO;
  const proveedor = proveedorDe(id);
  if (claves[proveedor]) return { modelo: id, proveedor };
  if (claves.anthropic) return { modelo: RESPALDO.anthropic, proveedor: "anthropic" };
  if (claves.openai) return { modelo: RESPALDO.openai, proveedor: "openai" };
  return null;
}
