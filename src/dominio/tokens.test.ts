import { test } from "node:test";
import assert from "node:assert/strict";
import { generarToken, hashDeToken, tokenDeCabecera } from "./tokens";

test("cada token es distinto y su hash no lo contiene", () => {
  const a = generarToken();
  assert.notEqual(a, generarToken());
  assert.match(hashDeToken(a), /^[0-9a-f]{64}$/);
  assert.equal(hashDeToken(a), hashDeToken(a));
});

test("lee el token de la cabecera Bearer", () => {
  const t = generarToken();
  assert.equal(tokenDeCabecera(`Bearer ${t}`), t);
  assert.equal(tokenDeCabecera(`bearer ${t}`), t);
});

test("rechaza cabeceras ausentes, de otro tipo o con otro formato", () => {
  const t = generarToken();
  for (const c of [null, "", t, `Basic ${t}`, "Bearer ", "Bearer sk-123", `Bearer ${t}x`]) {
    assert.equal(tokenDeCabecera(c), null);
  }
});
