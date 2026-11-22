import { test } from "node:test";
import assert from "node:assert/strict";
import { comidaDicha } from "./comidas";

test("la comida dicha manda", () => {
  assert.equal(comidaDicha("cena", "comida"), "cena");
  assert.equal(comidaDicha("Desayuno", "comida"), "desayuno");
  assert.equal(comidaDicha("en la merienda", "comida"), "merienda");
  assert.equal(comidaDicha("media mañana", "comida"), "media_manana");
  assert.equal(comidaDicha("almuerzo", "cena"), "media_manana");
  assert.equal(comidaDicha("media_manana", "cena"), "media_manana");
  assert.equal(comidaDicha("comida", "cena"), "comida");
});

test("sin comida dicha se usa la actual", () => {
  assert.equal(comidaDicha(null, "cena"), "cena");
  assert.equal(comidaDicha("", "merienda"), "merienda");
  assert.equal(comidaDicha("no sé", "desayuno"), "desayuno");
});

test("una actual rara cae en comida", () => {
  assert.equal(comidaDicha(null, "lo-que-sea"), "comida");
});
