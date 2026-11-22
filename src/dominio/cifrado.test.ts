import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { claveMaestra, cifrar, descifrar, finalDeClave, ErrorCifrado } from "./cifrado";

const maestra = randomBytes(32);

test("ida y vuelta devuelve la clave original", () => {
  const guardado = cifrar("sk-ant-1234567890abcd", maestra);
  assert.notEqual(guardado.includes("sk-ant"), true);
  assert.equal(descifrar(guardado, maestra), "sk-ant-1234567890abcd");
});

test("dos cifrados de lo mismo no se parecen (iv aleatorio)", () => {
  assert.notEqual(cifrar("abc", maestra), cifrar("abc", maestra));
});

test("con otra clave maestra no descifra", () => {
  const guardado = cifrar("secreto", maestra);
  assert.throws(() => descifrar(guardado, randomBytes(32)), ErrorCifrado);
});

test("texto manipulado no descifra", () => {
  const [v, iv, tag, ct] = cifrar("secreto", maestra).split(":");
  const roto = Buffer.from(ct, "base64");
  roto[0] ^= 1;
  assert.throws(() => descifrar([v, iv, tag, roto.toString("base64")].join(":"), maestra), ErrorCifrado);
});

test("clave maestra ausente o de tamaño incorrecto da error claro", () => {
  assert.throws(() => claveMaestra(undefined), /falta CLAVE_MAESTRA/);
  assert.throws(() => claveMaestra(""), /falta CLAVE_MAESTRA/);
  assert.throws(() => claveMaestra(Buffer.alloc(16).toString("base64")), /32 bytes/);
  assert.equal(claveMaestra(maestra.toString("base64")).length, 32);
});

test("solo se enseñan los últimos 4 caracteres", () => {
  assert.equal(finalDeClave("sk-proj-abcdefa1b2"), "a1b2");
});
