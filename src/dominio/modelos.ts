/**
 * Qué modelo interpreta el dictado. Lo elige cada usuario en Perfil; si el
 * elegido es de un proveedor del que no tiene clave, se usa el mejor de los
 * que sí puede usar. La transcripción no entra aquí: siempre es Whisper.
 */
export type ProveedorModelo = "anthropic" | "openai";

/**
 * `fallback`: si Anthropic repite en otro modelo una petición rechazada.
 * Haiku 5.5 no tiene fallback en servidor; se deja fuera para no depender de
 * cómo trate la API el parámetro en un modelo que no lo admite.
 */
export const MODELOS = [
  { id: "claude-haiku-5-5", proveedor: "anthropic", nombre: "Claude Haiku 5.5", nota: "rápido y barato (recomendado)", fallback: false },
  { id: "claude-sonnet-5-5", proveedor: "anthropic", nombre: "Claude Sonnet 5.5", nota: "intermedio", fallback: true },
  { id: "claude-opus-5-5", proveedor: "anthropic", nombre: "Claude Opus 5.5", nota: "el más capaz, el más caro", fallback: true },
  { id: "gpt-5-mini", proveedor: "openai", nombre: "OpenAI GPT-5 mini", nota: "usa tu clave de OpenAI", fallback: false },
] as const satisfies readonly {
  id: string;
  proveedor: ProveedorModelo;
  nombre: string;
  nota: string;
  fallback: boolean;
}[];

export type IdModelo = (typeof MODELOS)[number]["id"];

export const MODELO_POR_DEFECTO: IdModelo = "claude-haiku-5-5";
const RESPALDO: Record<ProveedorModelo, IdModelo> = { anthropic: "claude-haiku-5-5", openai: "gpt-5-mini" };

export function esModelo(id: unknown): id is IdModelo {
  return MODELOS.some((m) => m.id === id);
}

export function proveedorDe(id: IdModelo): ProveedorModelo {
  return MODELOS.find((m) => m.id === id)!.proveedor;
}

export function admiteFallback(id: string): boolean {
  return MODELOS.find((m) => m.id === id)?.fallback ?? false;
}

export function nombreDeModelo(id: string): string {
  return MODELOS.find((m) => m.id === id)?.nombre ?? id;
}

const NOMBRE_PROVEEDOR: Record<ProveedorModelo, string> = { anthropic: "Anthropic", openai: "OpenAI" };

/**
 * Qué decir junto al desplegable. `usables` null = aún no se sabe qué claves
 * hay (no se avisa de nada que no sea cierto).
 */
export function avisoDeModelo(
  preferido: string,
  usables: { anthropic: boolean; openai: boolean } | null
): { sufijo: (id: IdModelo) => string; texto: string } {
  const sufijo = (id: IdModelo) =>
    usables && !usables[proveedorDe(id)] ? ` (falta clave de ${NOMBRE_PROVEEDOR[proveedorDe(id)]})` : "";
  const base = "La transcripción siempre la hace Whisper con tu clave de OpenAI.";
  if (!usables || !esModelo(preferido) || usables[proveedorDe(preferido)]) return { sufijo, texto: base };
  const real = elegirModelo(preferido, usables);
  const texto = real
    ? `Sin clave de ${NOMBRE_PROVEEDOR[proveedorDe(preferido)]} se usará ${nombreDeModelo(real.modelo)}.`
    : "Sin claves no se puede interpretar ningún dictado.";
  return { sufijo, texto };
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
