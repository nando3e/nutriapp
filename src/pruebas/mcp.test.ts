import { before, after, test, describe } from "node:test";
import assert from "node:assert/strict";
import { omitir, prepararBase } from "./base";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

describe("MCP contra Postgres", { skip: omitir }, () => {
  let ruta: typeof import("@/app/api/mcp/route");
  let tokens: typeof import("@/lib/tokens");
  let bd: typeof import("@/db");
  let esquema: typeof import("@/db/schema");
  let ana: string;
  let luis: string;

  before(async () => {
    await prepararBase();
    ruta = await import("@/app/api/mcp/route");
    tokens = await import("@/lib/tokens");
    bd = await import("@/db");
    esquema = await import("@/db/schema");
    const filas = await bd.db
      .insert(esquema.users)
      .values([{ email: "ana@x.es", passwordHash: "x" }, { email: "luis@x.es", passwordHash: "x" }])
      .returning({ id: esquema.users.id });
    [ana, luis] = filas.map((f) => f.id);
    await bd.db.insert(esquema.profiles).values([
      { userId: ana, name: "Ana" },
      { userId: luis, name: "Luis" },
    ]);
  });
  after(async () => {
    await bd?.db.$client.end();
  });

  const conectar = async (token: string) => {
    const cliente = new Client({ name: "prueba", version: "1" });
    await cliente.connect(
      new StreamableHTTPClientTransport(new URL("http://local/api/mcp"), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
        fetch: async (url, init) => {
          const req = new Request(url, init as RequestInit);
          return req.method === "POST" ? ruta.POST(req) : ruta.GET();
        },
      })
    );
    return cliente;
  };
  const leer = (r: any) => JSON.parse(r.content[0].text);

  test("sin token o con uno inventado responde 401", async () => {
    const { generarToken } = await import("@/dominio/tokens");
    for (const h of [{}, { Authorization: `Bearer ${generarToken()}` }]) {
      const r = await ruta.POST(new Request("http://local/api/mcp", { method: "POST", headers: h as any, body: "{}" }));
      assert.equal(r.status, 401);
      assert.doesNotMatch(await r.text(), /ver_perfil/);
    }
  });

  test("conecta, recibe la norma de confirmar y lee solo su perfil", async () => {
    const c = await conectar(await tokens.crearToken(ana, "Muse", "lectura"));
    assert.match(c.getInstructions() ?? "", /confirmación/);
    assert.ok((await c.listTools()).tools.some((t) => t.name === "ver_perfil"));
    const { perfil } = leer(await c.callTool({ name: "ver_perfil", arguments: {} }));
    assert.equal(perfil.name, "Ana");
    assert.equal("userId" in perfil, false);
  });

  test("listar no enseña el token ni su hash; otro usuario no puede revocarlo; revocado da 401", async () => {
    const token = await tokens.crearToken(luis, "Muse", "escritura");
    const [fila] = await tokens.listarTokens(luis);
    assert.equal(fila.final, token.slice(-4));
    assert.deepEqual(Object.keys(fila).sort(), ["createdAt", "final", "id", "nombre", "permiso", "ultimoUso"]);
    await tokens.revocarToken(ana, fila.id);
    assert.ok(await tokens.autenticarAgente(`Bearer ${token}`));
    await tokens.revocarToken(luis, fila.id);
    await assert.rejects(conectar(token));
  });
});
