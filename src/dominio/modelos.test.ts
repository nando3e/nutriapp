import { test } from "node:test";
import assert from "node:assert/strict";
import { elegirModelo, MODELO_POR_DEFECTO } from "./modelos";

test("por defecto Haiku", () => {
  assert.equal(MODELO_POR_DEFECTO, "claude-haiku-5-5");
  assert.deepEqual(elegirModelo(null, { anthropic: true, openai: true }), {
    modelo: "claude-haiku-5-5",
    proveedor: "anthropic",
  });
});

test("el preferido manda si hay clave de su proveedor", () => {
  assert.deepEqual(elegirModelo("claude-opus-5-5", { anthropic: true }), { modelo: "claude-opus-5-5", proveedor: "anthropic" });
  assert.deepEqual(elegirModelo("gpt-5-mini", { anthropic: true, openai: true }), { modelo: "gpt-5-mini", proveedor: "openai" });
});

test("sin clave del preferido se usa lo que haya", () => {
  assert.deepEqual(elegirModelo("claude-sonnet-5-5", { openai: true }), { modelo: "gpt-5-mini", proveedor: "openai" });
  assert.deepEqual(elegirModelo("gpt-5-mini", { anthropic: true }), { modelo: "claude-haiku-5-5", proveedor: "anthropic" });
});

test("un id desconocido cae en el por defecto", () => {
  assert.deepEqual(elegirModelo("gpt-2", { anthropic: true }), { modelo: "claude-haiku-5-5", proveedor: "anthropic" });
});

test("sin claves no hay modelo", () => {
  assert.equal(elegirModelo("claude-haiku-5-5", {}), null);
});
