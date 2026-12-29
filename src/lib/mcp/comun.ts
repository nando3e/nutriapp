import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { foods } from "@/db/schema";
import { ErrorNegocio } from "@/servicios/errores";

/** Ejecuta y responde en JSON. Los fallos internos no se le cuentan al agente. */
export async function responder(accion: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return { content: [{ type: "text", text: JSON.stringify(await accion()) }] };
  } catch (e) {
    const propio = e instanceof ErrorNegocio;
    if (!propio) console.error("[mcp]", e);
    return {
      isError: true,
      content: [{ type: "text", text: propio ? e.message : "Error interno de NutriApp: no se pudo completar" }],
    };
  }
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** En los alimentos por unidades, las columnas «por 100 g» guardan valores por unidad. */
export function alimentoParaAgente(a: typeof foods.$inferSelect) {
  return {
    id: a.id,
    nombre: a.name,
    categoria: a.category,
    medida: a.unitType === "units" ? "unidades" : "gramos",
    valores_por: a.unitType === "units" ? "1 unidad" : "100 g",
    kcal: r1(a.kcalPer100g),
    proteina: r1(a.proteinPer100g),
    grasa: r1(a.fatPer100g),
    hidratos: r1(a.carbsPer100g),
  };
}
