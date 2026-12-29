import { test } from "node:test";
import assert from "node:assert/strict";
import { esFecha } from "./fechas";

test("solo fechas reales en formato AAAA-MM-DD", () => {
  assert.equal(esFecha("2026-12-29"), true);
  assert.equal(esFecha("2028-02-29"), true);
  for (const s of ["2026-02-30", "2026-13-01", "29/12/2026", "2026-1-1", "hoy", ""]) assert.equal(esFecha(s), false);
});
