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
    assert.equal(perfil.nombre, "Ana");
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

  /** Llama y separa el resultado del error. */
  const usar = async (c: Client, name: string, args: object = {}) => {
    const r: any = await c.callTool({ name, arguments: args as any });
    return r.isError ? { error: r.content[0].text as string } : leer(r);
  };
  const crear = async (c: Client, nombre: string, medida: string, kcal: number) =>
    (await usar(c, "crear_alimentos", { alimentos: [{ nombre, medida, kcal, proteina: 10 }] })).creados[0].id as string;

  test("un token de lectura no ve ni puede usar las de escritura", async () => {
    const c = await conectar(await tokens.crearToken(ana, "lector", "lectura"));
    const { tools } = await c.listTools();
    assert.ok(tools.every((t) => t.annotations?.readOnlyHint));
    assert.equal(tools.length, 5);
    const r = await c
      .callTool({ name: "registrar_peso", arguments: { fecha: "2026-01-01", kg: 80 } })
      .then((x) => x.isError, () => true);
    assert.equal(r, true);
    assert.equal((await usar(c, "ver_dia", { fecha: "2026-01-01" })).peso, null);
  });

  test("registra varias comidas; reintentar con la misma clave no duplica", async () => {
    const c = await conectar(await tokens.crearToken(ana, "a", "escritura"));
    const pavo = await crear(c, "Pavo", "gramos", 100);
    const huevo = await crear(c, "Huevo", "unidades", 80);
    const args = {
      fecha: "2026-12-01",
      del_catalogo: [
        { alimento_id: pavo, cantidad: 120, medida: "gramos", comida: "cena" },
        { alimento_id: huevo, cantidad: 2, medida: "unidades", comida: "cena" },
      ],
      manuales: [{ nombre: "Café", kcal: 30, comida: "desayuno" }],
      clave_idempotencia: "cena-1-diciembre",
    };
    assert.equal((await usar(c, "registrar_comidas", args)).registro_ids.length, 3);
    const repetida = await usar(c, "registrar_comidas", args);
    assert.equal(repetida.ya_registrado, true);
    assert.equal(repetida.registro_ids.length, 3);
    const otra = { ...args, manuales: [{ nombre: "Lentejas", kcal: 600, comida: "comida" }] };
    assert.match((await usar(c, "registrar_comidas", otra)).error, /ya se usó con otro contenido/);
    const dia = await usar(c, "ver_dia", { fecha: "2026-12-01" });
    assert.equal(dia.comidas.length, 3);
    assert.equal(dia.totales.kcal, 120 + 160 + 30);

    const { verDia } = await import("@/servicios/dia");
    const web = await verDia(ana, "2026-12-01");
    assert.equal(web.totalKcal, dia.totales.kcal);
    const resumen = await usar(c, "ver_resumen", { desde: "2026-12-01", hasta: "2026-12-01" });
    assert.equal(resumen.kcal_ingeridas, dia.totales.kcal);
    assert.equal(resumen.balance_kcal, dia.balance_kcal);

    const deHuevo = dia.comidas.find((x: any) => x.nombre === "Huevo").registro_id;
    await usar(c, "cambiar_cantidad_comida", { registro_id: deHuevo, cantidad: 3, medida: "unidades" });
    assert.equal((await usar(c, "ver_dia", { fecha: "2026-12-01" })).totales.kcal, 390);
    await usar(c, "borrar_comida", { registro_id: deHuevo });
    assert.equal((await usar(c, "ver_dia", { fecha: "2026-12-01" })).totales.kcal, 150);
  });

  test("todo o nada: línea mala, unidad equivocada, alimento ajeno, fecha irreal; la clave queda libre", async () => {
    const a = await conectar(await tokens.crearToken(ana, "a", "escritura"));
    const l = await conectar(await tokens.crearToken(luis, "l", "escritura"));
    const mio = await crear(a, "Arroz", "gramos", 350);
    const ajeno = await crear(l, "Secreto", "gramos", 1);
    const linea = (alimento_id: string, medida = "gramos") => ({ alimento_id, cantidad: 10, medida, comida: "comida" });
    const probar = (fecha: string, ...del_catalogo: object[]) =>
      usar(a, "registrar_comidas", { fecha, del_catalogo, clave_idempotencia: "clave-reutilizada" });

    assert.match((await probar("2026-12-02", linea(mio), linea(ajeno))).error, /Línea 2.*no encontrado/);
    assert.match((await probar("2026-12-02", linea(mio, "unidades"))).error, /se mide en gramos/);
    assert.ok((await probar("2026-02-30", linea(mio))).error);
    assert.equal((await usar(a, "ver_dia", { fecha: "2026-12-02" })).comidas.length, 0);
    assert.equal((await probar("2026-12-02", linea(mio))).registrado, true);

    for (const [h, args] of [
      ["editar_alimento", { alimento_id: ajeno, nombre: "x" }],
      ["borrar_alimento", { alimento_id: ajeno, confirmar: true }],
    ] as const) assert.match((await usar(a, h, args)).error, /no encontrado/);
    const registro = (await usar(a, "ver_dia", { fecha: "2026-12-02" })).comidas[0].registro_id;
    assert.match((await usar(l, "borrar_comida", { registro_id: registro })).error, /no encontrado/);
  });

  test("actividad y peso: catálogo o kcal manuales, y suman al gasto", async () => {
    const c = await conectar(await tokens.crearToken(ana, "a", "escritura"));
    const l = await conectar(await tokens.crearToken(luis, "l", "escritura"));
    const fecha = "2026-12-03";
    await usar(c, "registrar_peso", { fecha, kg: 80, cintura_cm: 90 });
    await usar(c, "registrar_peso", { fecha, kg: 81 });
    const correr = (await usar(c, "crear_actividad", { nombre: "Correr", met: 10 })).id;
    await usar(c, "registrar_actividad", { fecha, actividad_id: correr, minutos: 60 });
    await usar(c, "registrar_actividad", { fecha, kcal_manuales: 100, correccion_wahoo: true });
    const dia = await usar(c, "ver_dia", { fecha });
    assert.equal(dia.peso.kg, 81);
    assert.equal(dia.peso.cintura_cm, 90);
    assert.equal(dia.de_ello_actividad_kcal, 810 + 80);
    assert.match((await usar(l, "registrar_actividad", { fecha, actividad_id: correr, minutos: 5 })).error, /no encontrada/);
    assert.ok((await usar(c, "registrar_actividad", { fecha, actividad_id: correr })).error);
    assert.match((await usar(c, "borrar_actividad", { actividad_id: correr })).error, /1 registros/);
    await usar(c, "borrar_registro_actividad", { registro_id: dia.actividades[0].registro_id });
    assert.equal((await usar(c, "ver_dia", { fecha })).actividades.length, 1);
  });

  test("un día cerrado no admite cambios hasta reabrirlo", async () => {
    const c = await conectar(await tokens.crearToken(ana, "a", "escritura"));
    const fecha = "2026-12-04";
    const manual = { fecha, manuales: [{ nombre: "Pan", kcal: 90, comida: "comida" }] };
    const conClave = { ...manual, clave_idempotencia: "antes-de-cerrar" };
    const { registro_ids } = await usar(c, "registrar_comidas", conClave);
    const { registro_id } = await usar(c, "registrar_actividad", { fecha, kcal_manuales: 50 });
    await usar(c, "cerrar_dia", { fecha });
    for (const [h, args] of [
      ["registrar_comidas", manual],
      ["borrar_comida", { registro_id: registro_ids[0] }],
      ["registrar_actividad", { fecha, kcal_manuales: 5 }],
      ["registrar_peso", { fecha, kg: 80 }],
      ["cambiar_cantidad_comida", { registro_id: registro_ids[0], cantidad: 5, medida: "gramos" }],
      ["borrar_registro_actividad", { registro_id }],
    ] as const) assert.match((await usar(c, h, args)).error, /reabrir_dia/);
    assert.equal((await usar(c, "registrar_comidas", conClave)).ya_registrado, true);
    await usar(c, "reabrir_dia", { fecha });
    assert.equal((await usar(c, "borrar_comida", { registro_id: registro_ids[0] })).borrado, true);
  });

  test("borrar un alimento con historial exige confirmar", async () => {
    const c = await conectar(await tokens.crearToken(ana, "a", "escritura"));
    const id = await crear(c, "Tofu", "gramos", 120);
    const fecha = "2026-12-05";
    await usar(c, "registrar_comidas", {
      fecha,
      del_catalogo: [{ alimento_id: id, cantidad: 50, medida: "gramos", comida: "cena" }],
    });
    assert.match((await usar(c, "borrar_alimento", { alimento_id: id })).error, /1 registros/);
    assert.equal((await usar(c, "buscar_alimentos", { texto: "tofu" })).alimentos.length, 1);
    assert.equal((await usar(c, "borrar_alimento", { alimento_id: id, confirmar: true })).registros_borrados, 1);
    assert.equal((await usar(c, "ver_dia", { fecha })).comidas.length, 0);
  });

  test("editar alimento y perfil toca solo lo enviado", async () => {
    const c = await conectar(await tokens.crearToken(ana, "a", "escritura"));
    const id = await crear(c, "Yogur", "gramos", 60);
    const a = await usar(c, "editar_alimento", { alimento_id: id, kcal: 70 });
    assert.equal(a.kcal, 70);
    assert.equal(a.proteina, 10);
    for (const factor_neat of [1.1, 1.2, 1.3, 1.4, 1.5]) {
      assert.equal((await usar(c, "editar_perfil", { factor_neat })).guardado, true);
    }
    await usar(c, "editar_perfil", { meta_kcal: 2000, fecha_objetivo: "2027-06-01" });
    const { perfil } = await usar(c, "ver_perfil");
    assert.equal(perfil.meta_kcal, 2000);
    assert.equal(perfil.fecha_objetivo, "2027-06-01");
    assert.equal(perfil.nombre, "Ana");
  });

  test("llamadas en paralelo sobre un día nuevo: ninguna falla y queda un solo peso", async () => {
    const c = await conectar(await tokens.crearToken(ana, "a", "escritura"));
    const fecha = "2026-12-06";
    const manual = { fecha, manuales: [{ nombre: "Pan", kcal: 10, comida: "comida" }], clave_idempotencia: "paralela-1" };
    const r = await Promise.all([
      ...[80, 81, 82, 83].map((kg) => usar(c, "registrar_peso", { fecha, kg })),
      ...[1, 2, 3, 4].map(() => usar(c, "registrar_comidas", manual)),
    ]);
    assert.deepEqual(r.filter((x) => x.error), []);
    assert.equal(r.filter((x) => x.ya_registrado).length, 3);
    const { and, eq } = await import("drizzle-orm");
    const w = esquema.weightLogs;
    assert.equal((await bd.db.select().from(w).where(and(eq(w.userId, ana), eq(w.date, fecha)))).length, 1);
    const cierres = await Promise.all([1, 2, 3].map(() => usar(c, "cerrar_dia", { fecha: "2026-12-07" })));
    assert.deepEqual(cierres.filter((x) => x.error), []);
  });

  test("tras editar un alimento, día y resumen coinciden; el día cerrado conserva sus kcal", async () => {
    const c = await conectar(await tokens.crearToken(ana, "a", "escritura"));
    const id = await crear(c, "Quinoa", "gramos", 100);
    const [abierto, cerrado] = ["2026-11-02", "2026-11-01"];
    for (const fecha of [abierto, cerrado]) {
      const del_catalogo = [{ alimento_id: id, cantidad: 100, medida: "gramos", comida: "cena" }];
      await usar(c, "registrar_comidas", { fecha, del_catalogo, clave_idempotencia: `quinoa-${fecha}` });
    }
    await usar(c, "cerrar_dia", { fecha: cerrado });
    await usar(c, "editar_alimento", { alimento_id: id, kcal: 300 });
    // Un reintento tardío tampoco recalcula el día cerrado.
    await usar(c, "registrar_comidas", {
      fecha: cerrado,
      del_catalogo: [{ alimento_id: id, cantidad: 100, medida: "gramos", comida: "cena" }],
      clave_idempotencia: `quinoa-${cerrado}`,
    });
    for (const [fecha, kcal] of [[abierto, 300], [cerrado, 100]] as const) {
      assert.equal((await usar(c, "ver_dia", { fecha })).totales.kcal, kcal);
      assert.equal((await usar(c, "ver_resumen", { desde: fecha, hasta: fecha })).kcal_ingeridas, kcal);
    }
    assert.match((await usar(c, "borrar_alimento", { alimento_id: id })).error, /2 registros en el diario \(1 en días cerrados\)/);
  });

  test("los servicios que usa la web rechazan lo ajeno y la cantidad 0, y dejan editar un día cerrado", async () => {
    const { registrarActividad, registrarComidas } = await import("@/servicios/registros");
    const { crearActividad, crearAlimentos } = await import("@/servicios/catalogo");
    const datos = { name: "Pera", kcalPer100g: 50, unitType: "grams" as const };
    const [[mio], [ajeno]] = [await crearAlimentos(ana, [datos]), await crearAlimentos(luis, [datos])];
    const ajena = await crearActividad(luis, { name: "Remo", met: 7 });
    const f = "2026-12-07"; // cerrado en el test anterior
    await assert.rejects(registrarComidas(ana, f, [{ foodId: ajeno.id, quantityGrams: 5 }]), /no encontrado/);
    await assert.rejects(registrarComidas(ana, f, [{ foodId: mio.id, quantityGrams: 0 }]), /mayor que 0/);
    await assert.rejects(registrarActividad(ana, f, { activityId: ajena.id, durationMinutes: 5 }), /no encontrada/);
    assert.equal((await registrarComidas(ana, f, [{ foodId: mio.id, quantityGrams: 5 }])).ids.length, 1);
  });
});
