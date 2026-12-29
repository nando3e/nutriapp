/** Base para tests de integración: exige TEST_DATABASE_URL (una BD desechable). */
import { readFileSync, readdirSync } from "node:fs";
import postgres from "postgres";

export const URL_PRUEBAS = process.env.TEST_DATABASE_URL;
if (process.env.CI && !URL_PRUEBAS) throw new Error("Falta TEST_DATABASE_URL: en CI no se omiten");
export const omitir = URL_PRUEBAS ? false : "sin TEST_DATABASE_URL";
// Antes de que nadie importe @/db. Sin BD de pruebas, nunca la de verdad.
process.env.DATABASE_URL = URL_PRUEBAS ?? "postgresql://nadie@127.0.0.1:1/nada";

/** Aplica todas las migraciones sobre un esquema vacío. */
export async function prepararBase() {
  const sql = postgres(URL_PRUEBAS!, { max: 1, onnotice: () => {} });
  if (!/prueba/.test((await sql`SELECT current_database() AS n`)[0].n)) {
    await sql.end();
    throw new Error("La BD de TEST_DATABASE_URL debe llevar «prueba» en el nombre: se borra entera");
  }
  await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  for (const f of readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort()) {
    await sql.unsafe(readFileSync(`drizzle/${f}`, "utf-8"));
  }
  await sql.end();
}
