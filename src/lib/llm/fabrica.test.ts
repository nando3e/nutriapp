import { test } from "node:test";
import assert from "node:assert/strict";
import { crearProveedor } from "./fabrica";
import { AdaptadorAnthropic, parametrosAnthropic, textoDeRespuesta } from "./anthropic";
import { AdaptadorOpenAI } from "./openai";

const peticion = { sistema: "s", usuario: "u", esquema: {}, nombre: "n" };

test("el modelo elegido llega al adaptador", () => {
  const r = crearProveedor({ anthropic: "a", openai: "o" }, "claude-opus-5-5")!;
  assert.ok(r.proveedor instanceof AdaptadorAnthropic);
  assert.equal((r.proveedor as AdaptadorAnthropic).modelo, "claude-opus-5-5");
});

test("sin preferencia y con las dos claves: Haiku", () => {
  const r = crearProveedor({ anthropic: "a", openai: "o" }, null)!;
  assert.equal(r.proveedor.nombre, "anthropic");
  assert.equal((r.proveedor as AdaptadorAnthropic).modelo, "claude-haiku-5-5");
});

test("elegido Sonnet sin clave de Anthropic: GPT-5 mini", () => {
  const r = crearProveedor({ openai: "o" }, "claude-sonnet-5-5")!;
  assert.ok(r.proveedor instanceof AdaptadorOpenAI);
  assert.equal(r.modelo, "gpt-5-mini");
  assert.equal((r.proveedor as AdaptadorOpenAI).modelo, "gpt-5-mini");
});

test("Haiku va sin fallbacks; Opus y Sonnet con ellos", () => {
  const haiku = parametrosAnthropic("claude-haiku-5-5", peticion);
  assert.equal("fallbacks" in haiku, false);
  assert.equal("betas" in haiku, false);
  for (const modelo of ["claude-opus-5-5", "claude-sonnet-5-5"]) {
    const p = parametrosAnthropic(modelo, peticion) as unknown as Record<string, unknown>;
    assert.equal(p.fallbacks, "default");
    assert.deepEqual(p.betas, ["server-side-fallback-2026-07-01"]);
  }
});

test("con fallback servido solo cuenta el texto del modelo que respondió", () => {
  const contenido = [
    { type: "text", text: '{"lin' },
    { type: "fallback" },
    { type: "thinking", thinking: "", signature: "x" },
    { type: "text", text: '{"lineas":[]}' },
  ] as unknown as Parameters<typeof textoDeRespuesta>[0];
  assert.equal(textoDeRespuesta(contenido), '{"lineas":[]}');
});
