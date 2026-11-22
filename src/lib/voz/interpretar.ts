/**
 * Audio → texto → líneas propuestas. No escribe nada: la escritura la hace
 * el usuario al aceptar el modal. Sin BD ni sesión, para poder probarlo con
 * un transcriptor y un modelo falsos.
 */
import { ErrorLLM, PREFIJO_PISTA, type ProveedorLLM, type Transcriptor } from "../llm/contrato";
import { vocabulario } from "../../dominio/coincidencias";
import {
  ESQUEMA_EXTRACCION,
  componerLineas,
  extraccionSchema,
  promptSistema,
  type AlimentoVoz,
  type LineaVoz,
} from "../../dominio/voz";

export type ResultadoVoz = { texto: string; lineas: LineaVoz[]; proveedor: ProveedorLLM["nombre"] };

export async function interpretarDictado(p: {
  audio: Blob;
  nombreFichero: string;
  alimentos: readonly AlimentoVoz[];
  comidaActual: string;
  transcriptor: Transcriptor;
  proveedor: ProveedorLLM;
}): Promise<ResultadoVoz> {
  const texto = await p.transcriptor.transcribir(p.audio, {
    vocabulario: vocabulario(p.alimentos),
    nombreFichero: p.nombreFichero,
  });
  // Con audio casi mudo Whisper a veces devuelve su propia pista como texto.
  if (!texto || texto.startsWith(PREFIJO_PISTA)) throw new ErrorLLM("No se ha entendido nada en el dictado");

  const crudo = await p.proveedor.extraerJSON({
    sistema: promptSistema(),
    usuario: texto,
    esquema: ESQUEMA_EXTRACCION as unknown as Record<string, unknown>,
    nombre: "registro_comidas",
  });
  const extraccion = extraccionSchema.safeParse(crudo);
  // Si el modelo no cumple el formato no se inventan filas.
  if (!extraccion.success) throw new ErrorLLM("El modelo devolvió un formato inesperado");

  return { texto, lineas: componerLineas(extraccion.data, p.alimentos, p.comidaActual), proveedor: p.proveedor.nombre };
}
