/**
 * De lo que extrae el modelo a las filas que ve el usuario. Puro: el modelo
 * solo separa el texto en (alimento, cantidad dicha, comida dicha); qué
 * alimento es, cuántos gramos y en qué comida lo decide este fichero.
 */
import { z } from "zod";
import { cantidadParaAlimento, type TipoUnidad } from "./cantidades";
import { UMBRAL_PROPONER, UMBRAL_SEGURA, buscarCoincidencias } from "./coincidencias";
import { COMIDAS, comidaDicha, type Comida } from "./comidas";

export const NO_DICHA = "no_dicha";

/** Esquema estricto que se pide al modelo (vale para Anthropic y OpenAI). */
export const ESQUEMA_EXTRACCION = {
  type: "object",
  properties: {
    lineas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          alimento: { type: "string", description: "El alimento, sin la cantidad" },
          cantidad: {
            type: "string",
            description: "La cantidad literal tal como se dijo, con su unidad; vacío si no se dijo",
          },
          comida: { type: "string", enum: [...COMIDAS, NO_DICHA] },
        },
        required: ["alimento", "cantidad", "comida"],
        additionalProperties: false,
      },
    },
  },
  required: ["lineas"],
  additionalProperties: false,
} as const;

export const extraccionSchema = z.object({
  lineas: z
    .array(
      z.object({
        alimento: z.string(),
        cantidad: z.string(),
        comida: z.string(),
      })
    )
    .max(30),
});
export type Extraccion = z.infer<typeof extraccionSchema>;

/** El modelo solo separa lo dicho; qué alimento es lo decide el dominio,
 *  por eso no recibe la lista de alimentos (esa va a Whisper como pista). */
export function promptSistema(): string {
  return [
    "Eres el intérprete de un diario de comidas en español. Recibes la transcripción de un dictado",
    "y la separas en líneas, una por alimento que el usuario quiere registrar.",
    "",
    "Para cada línea:",
    "- alimento: el alimento tal como se dijo, sin la cantidad ni la comida. No lo traduzcas ni lo completes.",
    "- cantidad: copia literalmente las palabras de la cantidad con su unidad, sin convertirlas",
    '  (por ejemplo "ciento veinte", "medio kilo", "200 gramos", "dos"). Vacío si no se dijo cantidad.',
    "- comida: desayuno, media_manana, comida, merienda, cena o extra según lo dicho. Una comida dicha",
    "  al principio vale para los alimentos que siguen hasta que se diga otra. Si no se dijo, no_dicha.",
    "",
    "Ignora lo que no sea un alimento a registrar. Si no hay ninguno, devuelve lineas vacío.",
  ].join("\n");
}

export type AlimentoVoz = {
  id: string;
  name: string;
  unitType: TipoUnidad;
  kcalPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
};

export type CandidatoVoz = AlimentoVoz & { puntuacion: number };

export type LineaVoz = {
  dicho: string;
  cantidadDicha: string;
  comida: Comida;
  /** El propuesto; null = sin coincidencia, no se registra hasta elegir uno. */
  foodId: string | null;
  candidatos: CandidatoVoz[];
  cantidad: number;
  tipo: TipoUnidad;
  /** false si no se dijo cantidad y se propone la del formulario. */
  cantidadEntendida: boolean;
  /** Se dijo algo que no cuadra (gramos de algo por unidades, «cucharadas»…). */
  cantidadDudosa: boolean;
  /** Puntuación del propuesto (0..1); por debajo de UMBRAL_SEGURA se avisa. */
  puntuacion: number | null;
  coincidenciaDudosa: boolean;
};

export function componerLineas(
  extraccion: Extraccion,
  alimentos: readonly AlimentoVoz[],
  comidaActual: string
): LineaVoz[] {
  return extraccion.lineas
    .filter((l) => l.alimento.trim() !== "")
    .map((l) => {
      const { mejor, alternativas } = buscarCoincidencias(l.alimento, alimentos);
      const candidatos = [mejor, ...alternativas]
        .filter((c): c is NonNullable<typeof c> => c !== null)
        .map((c) => ({ ...c.alimento, puntuacion: Math.round(c.puntuacion * 100) / 100 }));
      // Un parecido flojo se ofrece en el desplegable, pero no se preselecciona.
      const propuesto = mejor && mejor.puntuacion >= UMBRAL_PROPONER ? mejor : null;
      const tipo: TipoUnidad = propuesto?.alimento.unitType ?? "grams";
      const cantidad = cantidadParaAlimento(l.cantidad, tipo);
      const puntuacion = propuesto ? Math.round(propuesto.puntuacion * 100) / 100 : null;
      return {
        dicho: l.alimento.trim(),
        cantidadDicha: l.cantidad.trim(),
        comida: comidaDicha(l.comida === NO_DICHA ? null : l.comida, comidaActual),
        foodId: propuesto?.alimento.id ?? null,
        candidatos,
        cantidad: cantidad.cantidad,
        tipo,
        cantidadEntendida: cantidad.dicha,
        cantidadDudosa: cantidad.dudosa,
        puntuacion,
        coincidenciaDudosa: puntuacion !== null && puntuacion < UMBRAL_SEGURA,
      };
    });
}
