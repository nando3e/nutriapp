import { test } from "node:test";
import assert from "node:assert/strict";
import { cantidadParaAlimento, leerCantidad } from "./cantidades";

const g = (f: string) => cantidadParaAlimento(f, "grams").cantidad;
const u = (f: string) => cantidadParaAlimento(f, "units").cantidad;

test("ciento veinte de pavo son 120 g", () => {
  assert.equal(g("ciento veinte"), 120);
});

test("números en palabras", () => {
  assert.equal(g("cien"), 100);
  assert.equal(g("ochenta"), 80);
  assert.equal(g("treinta y cinco"), 35);
  assert.equal(g("doscientos cincuenta"), 250);
  assert.equal(g("doscientos cincuenta gramos"), 250);
  assert.equal(g("quinientos"), 500);
  assert.equal(g("mil doscientos"), 1200);
  assert.equal(g("dos mil"), 2000);
  assert.equal(g("veintidós"), 22);
  assert.equal(g("Ciento Veinte"), 120);
});

test("cifras", () => {
  assert.equal(g("120"), 120);
  assert.equal(g("250g"), 250);
  assert.equal(g("250 gr"), 250);
  assert.equal(g("1,5 kg"), 1500);
  assert.equal(g("0.5 kilos"), 500);
});

test("kilos y fracciones", () => {
  assert.equal(g("medio kilo"), 500);
  assert.equal(g("un kilo"), 1000);
  assert.equal(g("kilo y medio"), 1500);
  assert.equal(g("un kilo y medio"), 1500);
  assert.equal(g("un cuarto de kilo"), 250);
  assert.equal(g("tres cuartos de kilo"), 750);
  assert.equal(g("dos kilos y cuarto"), 2250);
});

test("alimentos por unidades", () => {
  assert.equal(u("dos"), 2);
  assert.equal(u("una"), 1);
  assert.equal(u("media"), 0.5);
  assert.equal(u("dos y media"), 2.5);
  assert.equal(u("3"), 3);
  assert.equal(u("una docena"), 12);
});

test("sin cantidad dicha se usa la del formulario y se marca", () => {
  assert.deepEqual(cantidadParaAlimento("", "grams"), { cantidad: 100, tipo: "grams", dicha: false, dudosa: false });
  assert.deepEqual(cantidadParaAlimento(null, "units"), { cantidad: 1, tipo: "units", dicha: false, dudosa: false });
  // «un yogur» en un alimento por gramos: el «un» es artículo, no 1 g
  assert.deepEqual(cantidadParaAlimento("un", "grams"), { cantidad: 100, tipo: "grams", dicha: false, dudosa: false });
  assert.equal(cantidadParaAlimento("un kilo", "grams").cantidad, 1000);
  assert.equal(cantidadParaAlimento("un", "units").cantidad, 1);
});

test("leerCantidad separa número y unidad", () => {
  assert.deepEqual(leerCantidad("doscientos gramos"), { valor: 200, unidad: "g", soloArticulo: false, dudosa: false });
  assert.deepEqual(leerCantidad("medio kilo"), { valor: 0.5, unidad: "kg", soloArticulo: false, dudosa: false });
});

const dudosa = (f: string, tipo: "grams" | "units") => cantidadParaAlimento(f, tipo).dudosa;

test("unidad que no cuadra con el alimento: cantidad del formulario y dudosa", () => {
  assert.deepEqual(cantidadParaAlimento("200 gramos", "units"), { cantidad: 1, tipo: "units", dicha: false, dudosa: true });
  assert.deepEqual(cantidadParaAlimento("medio kilo", "units"), { cantidad: 1, tipo: "units", dicha: false, dudosa: true });
  assert.deepEqual(cantidadParaAlimento("dos unidades", "grams"), { cantidad: 100, tipo: "grams", dicha: false, dudosa: true });
  // «dos plátanos», «medio aguacate» de alimentos en gramos: no son 2 g ni 1 g
  assert.deepEqual(cantidadParaAlimento("dos", "grams"), { cantidad: 100, tipo: "grams", dicha: false, dudosa: true });
  assert.deepEqual(cantidadParaAlimento("medio", "grams"), { cantidad: 100, tipo: "grams", dicha: false, dudosa: true });
});

test("medidas desconocidas se marcan dudosas", () => {
  assert.equal(dudosa("dos cucharadas", "grams"), true);
  assert.equal(dudosa("dos rebanadas", "units"), true);
  assert.equal(dudosa("ciento veinte", "grams"), false);
  assert.equal(dudosa("120 gramos", "grams"), false);
});

test("cifras como las escribe Whisper", () => {
  assert.equal(g("1/2 kilo"), 500);
  assert.equal(g("1.200 gramos"), 1200);
  assert.equal(g("120."), 120);
  assert.equal(g("uno coma cinco kilos"), 1500);
  assert.equal(g("dos punto cinco kilos"), 2500);
});

test("dos cantidades a la vez no se suman en silencio", () => {
  assert.equal(dudosa("cien o ciento veinte", "grams"), true);
});
