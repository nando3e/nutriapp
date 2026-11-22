/**
 * Cantidades dichas en voz → número y unidad. Sin LLM: el modelo solo nos da
 * el fragmento literal («ciento veinte», «medio kilo», «250g») y aquí se
 * decide el número, para que sea determinista y con tests.
 */
import { normalizar } from "./texto";

export type UnidadDicha = "g" | "kg" | "u" | null;
export type TipoUnidad = "grams" | "units";

const UNIDADES: Record<string, number> = {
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

/** El número y la unidad que aparecen en el fragmento, tal cual se dijeron. */
export function leerCantidad(fragmento: string): {
  valor: number | null;
  unidad: UnidadDicha;
  /** Solo se dijo «un/una»: puede ser artículo («un yogur») y no cantidad. */
  soloArticulo: boolean;
} {
  const texto = normalizar(fragmento)
    .replace(/(\d),(\d)/g, "$1.$2") // 1,5 → 1.5
    .replace(/(\d)([a-z])/g, "$1 $2") // 250g → 250 g
    .replace(/-/g, " ");

  let total = 0; // lo ya cerrado por «mil»
  let actual = 0; // lo que se va sumando
  let fraccion = 0; // «y medio», «y cuarto»
  let hayNumero = false;
  let trasY = false;
  let unidad: UnidadDicha = null;
  let palabrasNumero = 0;
  let articulos = 0;

  for (const palabra of texto.split(" ").filter(Boolean)) {
    if (/^\d+(\.\d+)?$/.test(palabra)) {
      actual += parseFloat(palabra);
      hayNumero = true;
      palabrasNumero++;
    } else if (palabra in UNIDADES) {
      actual += UNIDADES[palabra];
      hayNumero = true;
      palabrasNumero++;
      if (ARTICULOS.has(palabra)) articulos++;
    } else if (palabra === "docena" || palabra === "docenas") {
      actual = (actual || 1) * 12;
      hayNumero = true;
      palabrasNumero++;
    } else if (palabra === "mil") {
      total += (actual || 1) * 1000;
      actual = 0;
      hayNumero = true;
      palabrasNumero++;
    } else if (palabra === "medio" || palabra === "media") {
      if (trasY) fraccion += 0.5;
      else {
        // «un medio» no se dice; «medio kilo» sí.
        actual = actual ? actual * 0.5 : 0.5;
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
    }
    trasY = false;
  }

  let valor: number | null = hayNumero ? total + actual + fraccion : null;
  // «kilo y medio», «un kilo»: la unidad sin número vale uno.
  if (valor === null && unidad === "kg") valor = 1 + fraccion;
  if (valor === null && fraccion > 0) valor = fraccion;
  const soloArticulo = articulos > 0 && articulos === palabrasNumero && fraccion === 0;
  return { valor, unidad, soloArticulo };
}

export type Cantidad = { cantidad: number; tipo: TipoUnidad; dicha: boolean };

/** Por defecto cuando no se dijo cantidad: lo que propone el formulario. */
const POR_DEFECTO: Record<TipoUnidad, number> = { grams: 100, units: 1 };

/**
 * La cantidad que se registra para un alimento que se mide en `tipo`.
 * Gramos: sin unidad dicha son gramos; «kilo» multiplica por 1000.
 * Unidades: el número dicho son unidades.
 */
export function cantidadParaAlimento(fragmento: string | null | undefined, tipo: TipoUnidad): Cantidad {
  const { valor, unidad, soloArticulo } = leerCantidad(fragmento ?? "");
  // «un yogur» de un alimento en gramos no son 1 g: no se dijo cantidad.
  const articuloSinUnidad = soloArticulo && unidad === null && tipo === "grams";
  if (valor === null || valor <= 0 || articuloSinUnidad) {
    return { cantidad: POR_DEFECTO[tipo], tipo, dicha: false };
  }
  if (tipo === "units") {
    return { cantidad: redondear(valor, 2), tipo, dicha: true };
  }
  const gramos = unidad === "kg" ? valor * 1000 : valor;
  return { cantidad: Math.round(gramos), tipo, dicha: true };
}

function redondear(n: number, decimales: number) {
  const f = 10 ** decimales;
  return Math.round(n * f) / f;
}
