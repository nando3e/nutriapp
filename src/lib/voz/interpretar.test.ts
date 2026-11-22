import { test } from "node:test";
import assert from "node:assert/strict";
import { interpretarDictado } from "./interpretar";
import { ErrorLLM, type PeticionJSON, type ProveedorLLM, type Transcriptor } from "../llm/contrato";
import type { AlimentoVoz } from "../../dominio/voz";

const base = { kcalPer100g: 100, proteinPer100g: 10, fatPer100g: 1, carbsPer100g: 1 };
const alimentos: AlimentoVoz[] = [
  { id: "pavo", name: "Pechuga de pavo", unitType: "grams", ...base },
  { id: "arroz", name: "Arroz blanco", unitType: "grams", ...base },
  { id: "huevo", name: "Huevo", unitType: "units", ...base },
  { id: "patata", name: "Patata", unitType: "grams", ...base },
];

function transcriptor(texto: string, visto: { vocabulario?: string[] } = {}): Transcriptor {
  return {
    async transcribir(_audio, opciones) {
      visto.vocabulario = opciones.vocabulario;
      return texto;
    },
  };
}

function modelo(respuesta: unknown, vista: { peticion?: PeticionJSON } = {}): ProveedorLLM {
  return {
    nombre: "anthropic",
    async extraerJSON(peticion) {
      vista.peticion = peticion;
      return respuesta;
    },
  };
}

const audio = new Blob([new Uint8Array([1, 2, 3])]);

test("«en la cena ciento veinte de pavo y ochenta de arroz» → dos filas en cena", async () => {
  const visto: { vocabulario?: string[] } = {};
  const vista: { peticion?: PeticionJSON } = {};
  const r = await interpretarDictado({
    audio,
    nombreFichero: "d.webm",
    alimentos,
    comidaActual: "comida",
    transcriptor: transcriptor("En la cena ciento veinte de pavo y ochenta de arroz", visto),
    proveedor: modelo(
      {
        lineas: [
          { alimento: "pavo", cantidad: "ciento veinte", comida: "cena" },
          { alimento: "arroz", cantidad: "ochenta", comida: "cena" },
        ],
      },
      vista
    ),
  });
  assert.equal(r.texto, "En la cena ciento veinte de pavo y ochenta de arroz");
  assert.deepEqual(
    r.lineas.map((l) => [l.foodId, l.cantidad, l.tipo, l.comida]),
    [
      ["pavo", 120, "grams", "cena"],
      ["arroz", 80, "grams", "cena"],
    ]
  );
  // Whisper recibe los nombres como pista y el modelo la lista de alimentos.
  assert.ok(visto.vocabulario?.includes("Pechuga de pavo"));
  // El modelo no elige el alimento: no recibe la lista.
  assert.doesNotMatch(vista.peticion!.sistema, /Arroz blanco/);
  assert.equal(vista.peticion!.usuario, r.texto);
});

test("unidades, kilos y comida no dicha", async () => {
  const r = await interpretarDictado({
    audio,
    nombreFichero: "d.webm",
    alimentos,
    comidaActual: "desayuno",
    transcriptor: transcriptor("dos huevos y medio kilo de patata"),
    proveedor: modelo({
      lineas: [
        { alimento: "huevos", cantidad: "dos", comida: "no_dicha" },
        { alimento: "patata", cantidad: "medio kilo", comida: "no_dicha" },
      ],
    }),
  });
  assert.deepEqual(
    r.lineas.map((l) => [l.foodId, l.cantidad, l.tipo, l.comida]),
    [
      ["huevo", 2, "units", "desayuno"],
      ["patata", 500, "grams", "desayuno"],
    ]
  );
});

test("sin coincidencia la fila queda sin alimento", async () => {
  const r = await interpretarDictado({
    audio,
    nombreFichero: "d.webm",
    alimentos,
    comidaActual: "comida",
    transcriptor: transcriptor("doscientos de salmón"),
    proveedor: modelo({ lineas: [{ alimento: "salmón", cantidad: "doscientos", comida: "no_dicha" }] }),
  });
  assert.equal(r.lineas[0].foodId, null);
  assert.deepEqual(r.lineas[0].candidatos, []);
  assert.equal(r.lineas[0].cantidad, 200);
});

test("parecido flojo: se ofrece pero no se preselecciona; medio flojo se marca dudoso", async () => {
  const r = await interpretarDictado({
    audio,
    nombreFichero: "d.webm",
    alimentos,
    comidaActual: "comida",
    transcriptor: transcriptor("pechuga de pollo y doscientos de patata"),
    proveedor: modelo({
      lineas: [
        { alimento: "pechuga de pollo", cantidad: "", comida: "no_dicha" },
        { alimento: "patatas cocidas", cantidad: "doscientos", comida: "no_dicha" },
      ],
    }),
  });
  const [pollo, patata] = r.lineas;
  assert.equal(pollo.foodId, null);
  assert.ok(pollo.candidatos.length > 0);
  assert.equal(patata.foodId, "patata");
  assert.equal(patata.coincidenciaDudosa, true);
});

test("Whisper devuelve su propia pista → no se inventan filas", async () => {
  await assert.rejects(
    interpretarDictado({
      audio,
      nombreFichero: "d.webm",
      alimentos,
      comidaActual: "comida",
      transcriptor: transcriptor("Registro de comidas. Alimentos: Pechuga de pavo, Arroz blanco."),
      proveedor: modelo({ lineas: [{ alimento: "pavo", cantidad: "", comida: "no_dicha" }] }),
    }),
    /No se ha entendido/
  );
});

test("formato inesperado del modelo → error, sin filas inventadas", async () => {
  await assert.rejects(
    interpretarDictado({
      audio,
      nombreFichero: "d.webm",
      alimentos,
      comidaActual: "comida",
      transcriptor: transcriptor("algo"),
      proveedor: modelo({ items: [{ food: "pavo" }] }),
    }),
    ErrorLLM
  );
});

test("transcripción vacía → error claro", async () => {
  await assert.rejects(
    interpretarDictado({
      audio,
      nombreFichero: "d.webm",
      alimentos,
      comidaActual: "comida",
      transcriptor: transcriptor(""),
      proveedor: modelo({ lineas: [] }),
    }),
    /No se ha entendido/
  );
});
