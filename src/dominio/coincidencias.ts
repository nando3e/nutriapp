/**
 * Qué alimento del usuario es el que se ha dicho. Sin LLM: se puntúa cada
 * alimento por las palabras que comparte con lo dicho (ignorando acentos,
 * plurales y palabras vacías), con tolerancia a una letra mal transcrita.
 */
import { normalizar } from "./texto";

const VACIAS = new Set([
  "de", "del", "la", "el", "los", "las", "un", "una", "unos", "unas", "con",
  "en", "a", "al", "y", "o", "para", "mi", "su",
]);

/** Plural → singular aproximado; la z final se iguala a c (arroz/arroces). */
function raiz(palabra: string): string {
  let p = palabra;
  if (p.length > 4 && p.endsWith("es") && !/[aeiou]/.test(p[p.length - 3])) p = p.slice(0, -2);
  else if (p.length > 3 && p.endsWith("s")) p = p.slice(0, -1);
  return p.replace(/z$/, "c");
}

export function palabrasClave(texto: string): string[] {
  return normalizar(texto)
    .replace(/[.,/]/g, " ")
    .split(" ")
    .filter((p) => p && !VACIAS.has(p) && !/^\d+$/.test(p))
    .map(raiz);
}

function distancia(a: string, b: string): number {
  const fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let previo = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const guardado = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, previo + (a[i - 1] === b[j - 1] ? 0 : 1));
      previo = guardado;
    }
  }
  return fila[b.length];
}

/** Cuánto se parece una palabra dicha a una del alimento (0..1). */
function parecido(dicha: string, delAlimento: string): number {
  if (dicha === delAlimento) return 1;
  const corta = dicha.length < delAlimento.length ? dicha : delAlimento;
  const larga = corta === dicha ? delAlimento : dicha;
  if (corta.length >= 4 && larga.startsWith(corta)) return 0.75;
  // Una letra mal transcrita solo en palabras largas: en las de 5 letras
  // «jamón»/«jabón» o «nuevo»/«huevo» son otra cosa.
  if (corta.length >= 6 && distancia(dicha, delAlimento) <= 1) return 0.8;
  return 0;
}

/** Puntuación 0..1 de un alimento frente a lo dicho. */
export function puntuar(dicho: string, nombreAlimento: string): number {
  const d = palabrasClave(dicho);
  const a = palabrasClave(nombreAlimento);
  if (d.length === 0 || a.length === 0) return 0;
  if (d.join(" ") === a.join(" ")) return 1;

  let cubierto = 0; // cuánto de lo dicho está en el alimento
  const usadas = new Set<number>();
  for (const palabra of d) {
    let mejor = 0;
    let indice = -1;
    a.forEach((otra, i) => {
      const p = parecido(palabra, otra);
      if (p > mejor) {
        mejor = p;
        indice = i;
      }
    });
    cubierto += mejor;
    if (indice >= 0) usadas.add(indice);
  }
  if (cubierto === 0) return 0;
  const cobertura = cubierto / d.length;
  const precision = usadas.size / a.length; // nombres más cortos y justos ganan
  return Math.min(0.99, 0.75 * cobertura + 0.24 * precision);
}

export type Candidato<T> = { alimento: T; puntuacion: number };

/** Por debajo de esto ni siquiera se ofrece como alternativa. */
export const UMBRAL = 0.35;
/** Por debajo de esto se ofrece, pero no se preselecciona. */
export const UMBRAL_PROPONER = 0.5;
/** Por debajo de esto se preselecciona marcado «revisa». */
export const UMBRAL_SEGURA = 0.7;
const MAX_ALTERNATIVAS = 3;

/** El mejor alimento y hasta 3 alternativas; `mejor` es null si nada se parece. */
export function buscarCoincidencias<T extends { name: string }>(
  dicho: string,
  alimentos: readonly T[]
): { mejor: Candidato<T> | null; alternativas: Candidato<T>[] } {
  const ordenados = alimentos
    .map((alimento) => ({ alimento, puntuacion: puntuar(dicho, alimento.name) }))
    .filter((c) => c.puntuacion >= UMBRAL)
    .sort((x, y) => y.puntuacion - x.puntuacion || x.alimento.name.length - y.alimento.name.length);
  return { mejor: ordenados[0] ?? null, alternativas: ordenados.slice(1, 1 + MAX_ALTERNATIVAS) };
}

/** Los nombres que se pasan a Whisper como pista de vocabulario. */
export function vocabulario(alimentos: readonly { name: string }[], maximo = 80): string[] {
  return Array.from(new Set(alimentos.map((a) => a.name.trim()).filter(Boolean))).slice(0, maximo);
}
