import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { puntuar, UMBRAL } from "@/dominio/coincidencias";
import { esquemaFecha } from "@/dominio/fechas";
import { listarActividades, listarAlimentos } from "@/servicios/catalogo";
import { verDia } from "@/servicios/dia";
import { ErrorNegocio } from "@/servicios/errores";
import { verPerfil } from "@/servicios/perfil";
import { verResumen } from "@/servicios/resumen";
import { alimentoParaAgente, responder } from "./comun";

const LECTURA = { readOnlyHint: true, openWorldHint: false };
const MAX_DIAS = 366;

export function herramientasLectura(servidor: McpServer, userId: string) {
  servidor.registerTool(
    "ver_dia",
    {
      description:
        "Todo lo de un día: comidas y actividades con el id de cada registro, peso, totales de kcal y macros (g), metas, gasto y balance (ingerido − gastado).",
      inputSchema: { fecha: esquemaFecha.describe("AAAA-MM-DD") },
      annotations: LECTURA,
    },
    ({ fecha }) =>
      responder(async () => {
        const d = await verDia(userId, fecha);
        return {
          fecha,
          cerrado: d.isClosed,
          totales: { kcal: d.totalKcal, proteina: d.totalProtein, grasa: d.totalFat, hidratos: d.totalCarbs },
          metas: {
            kcal: d.calorieGoal,
            proteina: d.proteinGoal,
            grasa: d.fatGoal ?? null,
            hidratos: d.carbGoal ?? null,
          },
          gasto_kcal: d.dailyExpenditure,
          de_ello_actividad_kcal: d.activityKcal,
          balance_kcal: d.totalKcal - d.dailyExpenditure,
          peso:
            d.weightKg == null
              ? null
              : { kg: d.weightKg, cintura_cm: d.waistCm ?? null, momento: d.weightMoment === "end" ? "fin" : "inicio" },
          comidas: d.foodLogs.map((l) => {
            const manual = l.customKcal != null;
            const cantidad = l.unitType === "units" ? l.quantityUnits : l.quantityGrams;
            const factor = l.unitType === "units" ? cantidad ?? 0 : (cantidad ?? 0) / 100;
            return {
              registro_id: l.id,
              comida: l.meal,
              nombre: manual ? l.customName : l.name,
              ...(manual
                ? { manual: true }
                : { alimento_id: l.foodId, cantidad, medida: l.unitType === "units" ? "unidades" : "gramos" }),
              kcal: Math.round(manual ? l.customKcal! : (l.kcalPer100g ?? 0) * factor),
            };
          }),
          actividades: d.activityLogs.map((a) => ({
            registro_id: a.id,
            nombre: a.name ?? "Actividad manual",
            minutos: a.durationMinutes,
            kcal_manuales: a.manualKcal,
            correccion_wahoo: a.wahooCorrection,
          })),
        };
      })
  );

  servidor.registerTool(
    "ver_resumen",
    {
      description: `Totales de kcal, macros, gasto y balance entre dos fechas incluidas, con el detalle de cada día. Máximo ${MAX_DIAS} días.`,
      inputSchema: { desde: esquemaFecha.describe("AAAA-MM-DD"), hasta: esquemaFecha.describe("AAAA-MM-DD") },
      annotations: LECTURA,
    },
    ({ desde, hasta }) =>
      responder(async () => {
        const dias = (Date.parse(hasta) - Date.parse(desde)) / 86_400_000 + 1;
        if (dias < 1) throw new ErrorNegocio("«desde» no puede ser posterior a «hasta»");
        if (dias > MAX_DIAS) throw new ErrorNegocio(`El rango máximo es de ${MAX_DIAS} días`);
        const r = await verResumen(userId, desde, hasta);
        return {
          desde,
          hasta,
          kcal_ingeridas: r.totalKcalIn,
          kcal_gastadas: r.totalKcalOut,
          balance_kcal: r.balance,
          proteina: r.totalProtein,
          grasa: r.totalFat,
          hidratos: r.totalCarbs,
          dias_con_datos: r.byDay
            .filter((d) => d.hasData)
            .map((d) => ({ fecha: d.date, ingeridas: d.kcalIn, gastadas: d.kcalOut, balance: d.balance })),
        };
      })
  );

  servidor.registerTool(
    "buscar_alimentos",
    {
      description:
        "Alimentos del catálogo del usuario con su id, medida y macros. Con texto, los más parecidos primero; sin texto, todos.",
      inputSchema: { texto: z.string().trim().max(200).optional().describe("Nombre o parte de él, p. ej. «pavo»") },
      annotations: LECTURA,
    },
    ({ texto }) =>
      responder(async () => {
        const todos = await listarAlimentos(userId);
        if (!texto) return { alimentos: todos.map(alimentoParaAgente) };
        const parecidos = todos
          .map((a) => ({ a, p: puntuar(texto, a.name) }))
          .filter((x) => x.p >= UMBRAL)
          .sort((x, y) => y.p - x.p || x.a.name.length - y.a.name.length)
          .slice(0, 10);
        return { alimentos: parecidos.map((x) => alimentoParaAgente(x.a)) };
      })
  );

  servidor.registerTool(
    "listar_actividades",
    {
      description: "Actividades del catálogo del usuario con su id y MET (gasto = MET × peso × horas).",
      annotations: LECTURA,
    },
    () =>
      responder(async () => ({
        actividades: (await listarActividades(userId)).map((a) => ({ id: a.id, nombre: a.name, met: a.met })),
      }))
  );

  servidor.registerTool(
    "ver_perfil",
    {
      description: "Datos corporales, metas diarias (kcal y macros en gramos) y último peso del usuario.",
      annotations: LECTURA,
    },
    () =>
      responder(async () => {
        const p = await verPerfil(userId);
        return {
          perfil: p && {
            nombre: p.name,
            sexo: p.sex === "male" ? "hombre" : p.sex === "female" ? "mujer" : null,
            fecha_nacimiento: p.birthDate,
            altura_cm: p.heightCm,
            peso_objetivo_kg: p.targetWeightKg,
            fecha_objetivo: p.targetDate,
            meta_kcal: p.calorieGoal,
            meta_proteina: p.proteinGoal,
            meta_grasa: p.fatGoal,
            meta_hidratos: p.carbGoal,
            factor_neat: p.neatFactor,
            ultimo_peso_kg: p.latestWeightKg,
            ultimo_peso_fecha: p.latestWeightDate,
          },
        };
      })
  );
}
