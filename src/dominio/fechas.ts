import { z } from "zod";

/** AAAA-MM-DD y además existe: 2026-02-30 no vale. */
export function esFecha(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const esquemaFecha = z.string().refine(esFecha, "Fecha no válida: usa AAAA-MM-DD");
