import { test } from "node:test";
import assert from "node:assert/strict";
import { admiteFallback, avisoDeModelo, elegirModelo, MODELO_POR_DEFECTO } from "./modelos";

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

test("solo Opus y Sonnet llevan fallback en servidor", () => {
  assert.equal(admiteFallback("claude-haiku-5-5"), false);
  assert.equal(admiteFallback("claude-sonnet-5-5"), true);
  assert.equal(admiteFallback("claude-opus-5-5"), true);
  assert.equal(admiteFallback("gpt-5-mini"), false);
});

test("aviso: elegido sin su clave dice qué se usará", () => {
  const a = avisoDeModelo("claude-sonnet-5-5", { anthropic: false, openai: true });
  assert.match(a.texto, /Sin clave de Anthropic se usará OpenAI GPT-5 mini/);
  assert.equal(a.sufijo("claude-opus-5-5"), " (falta clave de Anthropic)");
  assert.equal(a.sufijo("gpt-5-mini"), "");
});

test("aviso: mientras no se saben las claves no se acusa a nadie", () => {
  const a = avisoDeModelo("claude-sonnet-5-5", null);
  assert.doesNotMatch(a.texto, /Sin clave/);
  assert.equal(a.sufijo("claude-opus-5-5"), "");
});
