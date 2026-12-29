import { test } from "node:test";
import assert from "node:assert/strict";
import { describirFecha, esFecha, esquemaFechaEscritura } from "./fechas";

test("solo fechas reales en formato AAAA-MM-DD", () => {
  assert.equal(esFecha("2026-12-29"), true);
  assert.equal(esFecha("2028-02-29"), true);
  for (const s of ["2026-02-30", "2026-13-01", "29/12/2026", "2026-1-1", "hoy", ""]) assert.equal(esFecha(s), false);
});

test("describe la fecha en letra y avisa si queda lejos", () => {
  const hoy = new Date("2026-12-29T10:00:00Z");
  assert.deepEqual(describirFecha("2026-12-29", hoy), { fecha: "martes, 29 de diciembre de 2026" });
  assert.match(describirFecha("2025-12-29", hoy).aviso ?? "", /365 días de hoy, en el pasado/);
});

test("no se escribe en fechas disparatadas", () => {
  for (const s of ["9999-12-31", "0001-01-01"]) assert.equal(esquemaFechaEscritura.safeParse(s).success, false);
});
