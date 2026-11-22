/** Las comidas del día y cómo se reconocen al dictar. */
import { normalizar } from "./texto";

export const COMIDAS = ["desayuno", "media_manana", "comida", "merienda", "cena", "extra"] as const;
export type Comida = (typeof COMIDAS)[number];

export const ETIQUETAS_COMIDA: Record<Comida, string> = {
  desayuno: "Desayuno",
  media_manana: "Mañana",
  comida: "Comida",
  merienda: "Merienda",
  cena: "Cena",
  extra: "Extra",
};

// El orden importa: «media mañana» antes que «mañana», «almuerzo» antes que nada.
const SINONIMOS: [RegExp, Comida][] = [
  [/\b(media manana|almuerzo|tentempie|a media manana)\b/, "media_manana"],
  [/\b(desayuno|desayunar|desayune)\b/, "desayuno"],
  [/\b(merienda|merendar|merende)\b/, "merienda"],
  [/\b(cena|cenar|cene|noche)\b/, "cena"],
  [/\b(comida|comer|comi|mediodia)\b/, "comida"],
  [/\b(extra|picoteo|snack|picar)\b/, "extra"],
  [/\bmanana\b/, "media_manana"],
];

function esComida(valor: string): valor is Comida {
  return (COMIDAS as readonly string[]).includes(valor);
}

/** La comida dicha o, si no se dijo nada reconocible, la actual del formulario. */
export function comidaDicha(dicha: string | null | undefined, actual: string): Comida {
  const porDefecto: Comida = esComida(actual) ? actual : "comida";
  if (!dicha) return porDefecto;
  const texto = normalizar(dicha).replace(/_/g, " ");
  if (esComida(texto.replace(/ /g, "_"))) return texto.replace(/ /g, "_") as Comida;
  for (const [patron, comida] of SINONIMOS) {
    if (patron.test(texto)) return comida;
  }
  return porDefecto;
}
