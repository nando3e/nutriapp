import { z } from "zod";

/** AAAA-MM-DD y además existe: 2026-02-30 no vale. */
export function esFecha(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const esquemaFecha = z.string().refine(esFecha, "Fecha no válida: usa AAAA-MM-DD");

const DIA = 86_400_000;

/** La fecha en letra y, si queda lejos de hoy, un aviso: los agentes confunden el año. */
export function describirFecha(fecha: string, ahora = new Date()): { fecha: string; aviso?: string } {
  const d = new Date(`${fecha}T00:00:00Z`);
  const texto = d.toLocaleDateString("es-ES", { dateStyle: "full", timeZone: "UTC" });
  const lejos = Math.round((d.getTime() - Date.parse(ahora.toISOString().slice(0, 10))) / DIA);
  if (Math.abs(lejos) <= 60) return { fecha: texto };
  return {
    fecha: texto,
    aviso: `Esta fecha queda a ${Math.abs(lejos)} días de hoy, en el ${lejos < 0 ? "pasado" : "futuro"}: comprueba el año con el usuario`,
  };
}

/** Para escribir: nadie apunta comidas a más de un año vista. */
export const esquemaFechaEscritura = esquemaFecha.refine(
  (s) => Date.parse(s) <= Date.now() + 366 * DIA && s >= "2000-01-01",
  "Fecha fuera de rango: comprueba el año"
);
