import { test } from "node:test";
import assert from "node:assert/strict";
import { buscarCoincidencias, puntuar } from "./coincidencias";

const alimentos = [
  { name: "Pechuga de pavo" },
  { name: "Pavo braseado" },
  { name: "Arroz blanco" },
  { name: "Huevo" },
  { name: "Plátano" },
  { name: "Pechuga de pollo" },
  { name: "Yogur griego natural" },
];

test("«pavo» propone uno de pavo y el otro como alternativa; no arroz", () => {
  const { mejor, alternativas } = buscarCoincidencias("pavo", alimentos);
  const nombres = [mejor?.alimento.name, ...alternativas.map((a) => a.alimento.name)];
  assert.ok(mejor && /pavo/i.test(mejor.alimento.name));
  assert.ok(nombres.includes("Pechuga de pavo"));
  assert.ok(nombres.includes("Pavo braseado"));
  assert.ok(!nombres.includes("Arroz blanco"));
});

test("plurales, acentos y mayúsculas no importan", () => {
  assert.equal(buscarCoincidencias("huevos", alimentos).mejor?.alimento.name, "Huevo");
  assert.equal(buscarCoincidencias("platanos", alimentos).mejor?.alimento.name, "Plátano");
  assert.equal(buscarCoincidencias("ARROCES", alimentos).mejor?.alimento.name, "Arroz blanco");
});

test("lo más específico gana", () => {
  assert.equal(buscarCoincidencias("pechuga de pollo", alimentos).mejor?.alimento.name, "Pechuga de pollo");
  assert.equal(buscarCoincidencias("pechuga de pavo", alimentos).mejor?.alimento.name, "Pechuga de pavo");
  assert.equal(buscarCoincidencias("yogur griego", alimentos).mejor?.alimento.name, "Yogur griego natural");
});

test("una letra mal transcrita se tolera", () => {
  assert.equal(buscarCoincidencias("yogurt griego", alimentos).mejor?.alimento.name, "Yogur griego natural");
});

test("nada parecido → sin coincidencia", () => {
  const r = buscarCoincidencias("salmón ahumado", alimentos);
  assert.equal(r.mejor, null);
  assert.deepEqual(r.alternativas, []);
});

test("palabras de 5 letras con una letra distinta no coinciden", () => {
  const lista = [{ name: "Jabón" }, { name: "Huevo" }];
  assert.equal(buscarCoincidencias("jamón", lista).mejor, null);
  assert.equal(buscarCoincidencias("nuevo", lista).mejor, null);
});

test("coincidencia exacta puntúa 1", () => {
  assert.equal(puntuar("huevo", "Huevo"), 1);
  assert.ok(puntuar("pavo", "Pechuga de pavo") < 1);
});
