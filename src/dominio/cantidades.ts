/**
 * Cantidades dichas en voz → número y unidad. Sin LLM: el modelo solo nos da
 * el fragmento literal («ciento veinte», «medio kilo», «250g») y aquí se
 * decide el número, para que sea determinista y con tests.
 *
 * Lo que no cuadra no se adivina en silencio: se marca `dudosa` y el modal
 * lo pinta para que el usuario lo revise.
 */
import { normalizar } from "./texto";

export type UnidadDicha = "g" | "kg" | "u" | null;
export type TipoUnidad = "grams" | "units";

const NUMEROS: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6,
  siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13,
  catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18,
  diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21,
  veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70,
  ochenta: 80, noventa: 90, cien: 100, ciento: 100,
  doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500,
  seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700,
  ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};

const ARTICULOS = new Set(["un", "uno", "una"]);
const PALABRAS_KG = new Set(["kilo", "kilos", "kg", "kgs", "k", "kilogramo", "kilogramos"]);
const PALABRAS_G = new Set(["g", "gr", "grs", "gramo", "gramos"]);
const PALABRAS_U = new Set(["u", "ud", "uds", "unidad", "unidades", "pieza", "piezas"]);
// Palabras que acompañan a una cantidad sin cambiarla.
const NEUTRAS = new Set(["de", "del", "la", "el", "los", "las", "unos", "unas", "como", "mas", "o", "menos", "aproximadamente", "sobre"]);

export type Lectura = {
  valor: number | null;
  unidad: UnidadDicha;
  /** Solo se dijo «un/una»: puede ser artículo («un yogur») y no cantidad. */
  soloArticulo: boolean;
  /** Hay algo que no se ha sabido leer: dos números, «cucharadas»… */
  dudosa: boolean;
};

/** Cifras escritas por Whisper → forma que entiende el bucle de palabras. */
function prepararCifras(texto: string): string {
  return texto
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_, a, b) => (Number(b) ? String(Number(a) / Number(b)) : `${a} ${b}`)) // 1/2
    .replace(/\b(\d{1,3})\.(\d{3})\b(?!\.\d)/g, "$1$2") // 1.200 → 1200 (millar)
    .replace(/(\d),(\d)/g, "$1.$2") // 1,5 → 1.5
    .replace(/\.(?!\d)/g, " ") // punto final
    .replace(/(\d)([a-z])/g, "$1 $2") // 250g → 250 g
    .replace(/-/g, " ");
}

/** El número y la unidad que aparecen en el fragmento, tal cual se dijeron. */
export function leerCantidad(fragmento: string): Lectura {
  const palabras = prepararCifras(normalizar(fragmento)).split(" ").filter(Boolean);

  let total = 0; // lo ya cerrado por «mil»
  let actual = 0; // lo que se va sumando
  let fraccion = 0; // «y medio», «y cuarto»
  let decimales: string | null = null; // tras «coma»/«punto»: «uno coma cinco»
  let hayNumero = false;
  let trasY = false;
  let unidad: UnidadDicha = null;
  let palabrasNumero = 0;
  let articulos = 0;
  let dudosa = false;
  let huecoTrasNumero = false; // un número, algo raro y otro número = «cien o ciento veinte»

  const sumarNumero = (n: number, esArticulo = false) => {
    if (huecoTrasNumero) dudosa = true;
    if (decimales !== null) {
      decimales += String(n);
    } else {
      actual += n;
    }
    hayNumero = true;
    palabrasNumero++;
    if (esArticulo) articulos++;
  };

  for (const palabra of palabras) {
    if (/^\d+(\.\d+)?$/.test(palabra)) {
      sumarNumero(parseFloat(palabra));
    } else if (palabra in NUMEROS) {
      sumarNumero(NUMEROS[palabra], ARTICULOS.has(palabra));
    } else if (palabra === "mil") {
      total += (actual || 1) * 1000;
      actual = 0;
      hayNumero = true;
      palabrasNumero++;
    } else if (palabra === "docena" || palabra === "docenas") {
      actual = (actual || 1) * 12;
      hayNumero = true;
      palabrasNumero++;
    } else if ((palabra === "coma" || palabra === "punto") && hayNumero && decimales === null) {
      decimales = "";
      continue;
    } else if (palabra === "medio" || palabra === "media") {
      if (trasY) fraccion += 0.5;
      else {
        actual = actual ? actual * 0.5 : 0.5; // «medio kilo»
        hayNumero = true;
        palabrasNumero++;
      }
    } else if (palabra === "cuarto" || palabra === "cuartos") {
      if (trasY) fraccion += 0.25;
      else {
        actual = (actual || 1) * 0.25; // «un cuarto», «tres cuartos»
        hayNumero = true;
        palabrasNumero++;
      }
    } else if (palabra === "y") {
      trasY = hayNumero || unidad !== null;
      continue;
    } else if (PALABRAS_KG.has(palabra)) {
      unidad = "kg";
    } else if (PALABRAS_G.has(palabra)) {
      unidad = "g";
    } else if (PALABRAS_U.has(palabra)) {
      unidad = "u";
    } else if (NEUTRAS.has(palabra)) {
      if (hayNumero) huecoTrasNumero = true;
    } else {
      // «cucharadas», «rebanadas», «puñado»: no sabemos cuántos gramos son.
      dudosa = true;
      if (hayNumero) huecoTrasNumero = true;
    }
    trasY = false;
  }

  let entero = total + actual;
  if (decimales) entero += Number(`0.${decimales}`);
  let valor: number | null = hayNumero ? entero + fraccion : null;
  // «kilo y medio», «un kilo»: la unidad sin número vale uno.
  if (valor === null && unidad === "kg") valor = 1 + fraccion;
  if (valor === null && fraccion > 0) valor = fraccion;
  const soloArticulo = articulos > 0 && articulos === palabrasNumero && fraccion === 0;
  return { valor, unidad, soloArticulo, dudosa };
}

export type Cantidad = {
  cantidad: number;
  tipo: TipoUnidad;
  /** false si no se dijo cantidad y se propone la del formulario. */
  dicha: boolean;
  /** true si se dijo algo que no cuadra con cómo se mide el alimento. */
  dudosa: boolean;
};

/** Por defecto cuando no se dijo cantidad: lo que propone el formulario. */
const POR_DEFECTO: Record<TipoUnidad, number> = { grams: 100, units: 1 };
// Menos de esto en gramos sin decir «gramos» no es una ración: «dos plátanos».
const MIN_GRAMOS_SIN_UNIDAD = 5;

/**
 * La cantidad que se registra para un alimento que se mide en `tipo`.
 * Gramos: sin unidad dicha son gramos; «kilo» multiplica por 1000.
 * Unidades: el número dicho son unidades.
 * Si la unidad dicha no cuadra (gramos de un alimento por unidades, «dos» de
 * uno por gramos) se propone la cantidad del formulario y se marca dudosa.
 */
export function cantidadParaAlimento(fragmento: string | null | undefined, tipo: TipoUnidad): Cantidad {
  const lectura = leerCantidad(fragmento ?? "");
  const { valor, unidad, soloArticulo } = lectura;
  const porDefecto = (dudosa: boolean): Cantidad => ({ cantidad: POR_DEFECTO[tipo], tipo, dicha: false, dudosa });

  if (valor === null || valor <= 0) return porDefecto(lectura.dudosa);

  if (tipo === "units") {
    if (unidad === "g" || unidad === "kg") return porDefecto(true);
    return { cantidad: redondear(valor, 2), tipo, dicha: true, dudosa: lectura.dudosa };
  }

  // Alimento en gramos
  if (unidad === "u") return porDefecto(true);
  // «un yogur» de un alimento en gramos no son 1 g: no se dijo cantidad.
  if (soloArticulo && unidad === null) return porDefecto(lectura.dudosa);
  const gramos = unidad === "kg" ? valor * 1000 : valor;
  if (unidad === null && gramos < MIN_GRAMOS_SIN_UNIDAD) return porDefecto(true);
  return { cantidad: Math.round(gramos), tipo, dicha: true, dudosa: lectura.dudosa };
}

function redondear(n: number, decimales: number) {
  const f = 10 ** decimales;
  return Math.round(n * f) / f;
}
