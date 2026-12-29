import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { describirFecha, esquemaFecha, esquemaFechaEscritura } from "@/dominio/fechas";
import {
  borrarActividad,
  borrarAlimento,
  crearActividad,
  crearAlimentos,
  editarAlimento,
  usoDeActividad,
  usoDeAlimento,
} from "@/servicios/catalogo";
import { cerrarDia, exigirDiaAbierto } from "@/servicios/dia";
import { ErrorNegocio } from "@/servicios/errores";
import { editarPerfil } from "@/servicios/perfil";
import {
  borrarComida,
  borrarRegistroActividad,
  cambiarCantidadComida,
  COMIDAS,
  fechaDeActividad,
  fechaDeComida,
  registrarActividad,
  registrarComidas,
  registrarPeso,
} from "@/servicios/registros";
import { alimentoParaAgente, responder } from "./comun";

const ANADE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const BORRA = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };
const CAMBIA = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };

const fecha = esquemaFechaEscritura.describe("AAAA-MM-DD");
const id = z.string().uuid();
const nombre = z.string().trim().min(1).max(255);
const valor = z.number().min(0).max(10_000);
const positivo = z.number().positive().max(100_000);
const comida = z.enum(COMIDAS);
const medida = z.enum(["gramos", "unidades"]);
const clave = z
  .string()
  .min(8)
  .max(80)
  .optional()
  .describe("Un valor aleatorio nuevo (p. ej. un UUID) para cada registro. Solo si reintentas la misma llamada, repite su clave: no se duplicará.");
const confirmar = z.boolean().optional().describe("true solo si el usuario ya ha aceptado perder esos registros");

const unidadBD = (m: "gramos" | "unidades") => (m === "unidades" ? ("units" as const) : ("grams" as const));

export function herramientasEscritura(servidor: McpServer, userId: string) {
  servidor.registerTool(
    "registrar_comidas",
    {
      description:
        "Apunta una o varias comidas en un día, del catálogo o manuales. Se registran todas o ninguna. Confirma antes con el usuario.",
      inputSchema: {
        fecha,
        del_catalogo: z
          .array(
            z.object({
              alimento_id: id.describe("id de buscar_alimentos"),
              cantidad: positivo.describe("En la medida del alimento"),
              medida: medida.describe("La que indica buscar_alimentos para ese alimento"),
              comida,
            })
          )
          .max(50)
          .optional(),
        manuales: z
          .array(
            z.object({
              nombre,
              kcal: valor.describe("Totales de la ración, no por 100 g"),
              proteina: valor.optional(),
              grasa: valor.optional(),
              hidratos: valor.optional(),
              comida,
            })
          )
          .max(50)
          .optional()
          .describe("Para algo que no está en el catálogo"),
        clave_idempotencia: clave,
      },
      annotations: ANADE,
    },
    (a) =>
      responder(async () => {
        const lineas = [
          ...(a.del_catalogo ?? []).map((l) => ({
            meal: l.comida,
            foodId: l.alimento_id,
            ...(l.medida === "unidades" ? { quantityUnits: l.cantidad } : { quantityGrams: l.cantidad }),
          })),
          ...(a.manuales ?? []).map((l) => ({
            meal: l.comida,
            custom: { name: l.nombre, kcal: l.kcal, protein: l.proteina, fat: l.grasa, carbs: l.hidratos },
          })),
        ];
        if (lineas.length === 0) throw new ErrorNegocio("Indica al menos una comida");
        const r = await registrarComidas(userId, a.fecha, lineas, {
          clave: a.clave_idempotencia && `comidas:${a.clave_idempotencia}`,
          soloDiaAbierto: true,
        });
        return {
          ...(r.repetido ? { ya_registrado: true } : { registrado: true }),
          ...describirFecha(a.fecha),
          registro_ids: r.ids,
        };
      })
  );

  servidor.registerTool(
    "cambiar_cantidad_comida",
    {
      description: "Cambia la cantidad de una comida ya registrada (no sirve para las manuales).",
      inputSchema: { registro_id: id.describe("registro_id de ver_dia"), cantidad: positivo, medida },
      annotations: CAMBIA,
    },
    (a) =>
      responder(async () => {
        await exigirDiaAbierto(userId, await fechaDeComida(userId, a.registro_id));
        await cambiarCantidadComida(
          userId,
          a.registro_id,
          a.medida === "unidades" ? { quantityUnits: a.cantidad } : { quantityGrams: a.cantidad }
        );
        return { cambiado: true };
      })
  );

  servidor.registerTool(
    "borrar_comida",
    {
      description: "Quita del día una comida registrada.",
      inputSchema: { registro_id: id.describe("registro_id de ver_dia") },
      annotations: BORRA,
    },
    (a) =>
      responder(async () => {
        await exigirDiaAbierto(userId, await fechaDeComida(userId, a.registro_id));
        await borrarComida(userId, a.registro_id);
        return { borrado: true };
      })
  );

  servidor.registerTool(
    "registrar_actividad",
    {
      description:
        "Apunta una actividad en un día: o una del catálogo con sus minutos, o las kcal gastadas a mano (p. ej. las de un reloj).",
      inputSchema: {
        fecha,
        actividad_id: id.optional().describe("id de listar_actividades"),
        minutos: z.number().positive().max(1440).optional(),
        kcal_manuales: valor.optional(),
        correccion_wahoo: z.boolean().optional().describe("Resta un 20 % a las kcal manuales"),
        clave_idempotencia: clave,
      },
      annotations: ANADE,
    },
    (a) =>
      responder(async () => {
        if (a.kcal_manuales != null && (a.actividad_id || a.minutos != null)) {
          throw new ErrorNegocio("Elige una forma: actividad del catálogo con minutos, o kcal manuales");
        }
        const r = await registrarActividad(
          userId,
          a.fecha,
          {
            activityId: a.actividad_id,
            durationMinutes: a.minutos,
            manualKcal: a.kcal_manuales,
            wahooCorrection: a.kcal_manuales != null && a.correccion_wahoo,
          },
          { clave: a.clave_idempotencia && `actividad:${a.clave_idempotencia}`, soloDiaAbierto: true }
        );
        return {
          ...(r.repetido ? { ya_registrado: true } : { registrado: true }),
          ...describirFecha(a.fecha),
          registro_id: r.ids[0],
        };
      })
  );

  servidor.registerTool(
    "borrar_registro_actividad",
    {
      description: "Quita del día una actividad registrada. No toca el catálogo.",
      inputSchema: { registro_id: id.describe("registro_id de ver_dia") },
      annotations: BORRA,
    },
    (a) =>
      responder(async () => {
        await exigirDiaAbierto(userId, await fechaDeActividad(userId, a.registro_id));
        await borrarRegistroActividad(userId, a.registro_id);
        return { borrado: true };
      })
  );

  servidor.registerTool(
    "registrar_peso",
    {
      description: "Apunta el peso de un día y, si se da, la cintura. Hay uno por día: si ya existe, lo sustituye.",
      inputSchema: {
        fecha,
        kg: z.number().min(20).max(400),
        cintura_cm: z.number().min(20).max(300).optional(),
        momento: z.enum(["inicio", "fin"]).default("inicio").describe("Inicio o fin del día"),
      },
      annotations: CAMBIA,
    },
    (a) =>
      responder(async () => {
        await exigirDiaAbierto(userId, a.fecha);
        await registrarPeso(userId, a.fecha, {
          weightKg: a.kg,
          waistCm: a.cintura_cm,
          moment: a.momento === "fin" ? "end" : "start",
        });
        return { registrado: true, ...describirFecha(a.fecha) };
      })
  );

  for (const [nombreHerramienta, cerrar, description] of [
    ["cerrar_dia", true, "Cierra un día: congela sus kcal y no admite cambios hasta reabrirlo."],
    ["reabrir_dia", false, "Reabre un día cerrado para poder cambiarlo. Pregunta antes al usuario."],
  ] as const) {
    servidor.registerTool(
      nombreHerramienta,
      { description, inputSchema: { fecha }, annotations: CAMBIA },
      (a) =>
        responder(async () => {
          await cerrarDia(userId, a.fecha, cerrar);
          return { cerrado: cerrar, ...describirFecha(a.fecha) };
        })
    );
  }

  servidor.registerTool(
    "crear_alimentos",
    {
      description: "Añade uno o varios alimentos al catálogo. Busca antes para no duplicarlos.",
      inputSchema: {
        alimentos: z
          .array(
            z.object({
              nombre,
              medida: medida.describe("Cómo se cuenta al registrarlo"),
              kcal: valor.describe("Por 100 g si la medida es gramos; por 1 unidad si es unidades. Igual las macros."),
              proteina: valor.default(0),
              grasa: valor.default(0),
              hidratos: valor.default(0),
              categoria: z.string().trim().max(64).optional(),
            })
          )
          .min(1)
          .max(200),
      },
      annotations: ANADE,
    },
    (a) =>
      responder(async () => ({
        creados: (
          await crearAlimentos(
            userId,
            a.alimentos.map((x) => ({
              name: x.nombre,
              unitType: unidadBD(x.medida),
              kcalPer100g: x.kcal,
              proteinPer100g: x.proteina,
              fatPer100g: x.grasa,
              carbsPer100g: x.hidratos,
              category: x.categoria || null,
            }))
          )
        ).map(alimentoParaAgente),
      }))
  );

  servidor.registerTool(
    "editar_alimento",
    {
      description:
        "Cambia datos de un alimento del catálogo; solo los campos que se envían. Afecta también a los días abiertos donde ya está registrado.",
      inputSchema: {
        alimento_id: id,
        nombre: nombre.optional(),
        kcal: valor.optional().describe("Por 100 g o por unidad, según la medida del alimento. Igual las macros."),
        proteina: valor.optional(),
        grasa: valor.optional(),
        hidratos: valor.optional(),
        categoria: z.string().trim().max(64).optional().describe("Vacía para quitarla"),
      },
      annotations: CAMBIA,
    },
    (a) =>
      responder(async () =>
        alimentoParaAgente(
          await editarAlimento(userId, a.alimento_id, {
            name: a.nombre,
            kcalPer100g: a.kcal,
            proteinPer100g: a.proteina,
            fatPer100g: a.grasa,
            carbsPer100g: a.hidratos,
            category: a.categoria === undefined ? undefined : a.categoria || null,
          })
        )
      )
  );

  servidor.registerTool(
    "borrar_alimento",
    {
      description:
        "Borra un alimento del catálogo Y todos sus registros en el diario, sin vuelta atrás. Si tiene registros, avisa de cuántos y exige «confirmar».",
      inputSchema: { alimento_id: id, confirmar },
      annotations: BORRA,
    },
    (a) =>
      responder(async () => {
        const uso = await usoDeAlimento(userId, a.alimento_id);
        if (uso.registros > 0 && !a.confirmar) {
          throw new ErrorNegocio(
            `No se ha borrado nada. «${uso.name}» tiene ${uso.registros} registros en el diario${uso.enDiasCerrados ? ` (${uso.enDiasCerrados} en días cerrados)` : ""} que se borrarían con él. Pregunta al usuario y, si acepta, repite con confirmar: true`
          );
        }
        await borrarAlimento(userId, a.alimento_id);
        return { borrado: uso.name, registros_borrados: uso.registros };
      })
  );

  servidor.registerTool(
    "crear_actividad",
    {
      description: "Añade una actividad al catálogo con su MET (caminar ≈ 3,5; correr ≈ 9).",
      inputSchema: { nombre, met: z.number().positive().max(30) },
      annotations: ANADE,
    },
    (a) =>
      responder(async () => {
        const f = await crearActividad(userId, { name: a.nombre, met: a.met });
        return { id: f.id, nombre: f.name, met: f.met };
      })
  );

  servidor.registerTool(
    "borrar_actividad",
    {
      description:
        "Borra una actividad del catálogo. Sus registros se quedan sin nombre y dejan de sumar gasto: si los tiene, avisa de cuántos y exige «confirmar».",
      inputSchema: { actividad_id: id, confirmar },
      annotations: BORRA,
    },
    (a) =>
      responder(async () => {
        const uso = await usoDeActividad(userId, a.actividad_id);
        if (uso.registros > 0 && !a.confirmar) {
          throw new ErrorNegocio(
            `No se ha borrado nada. «${uso.name}» tiene ${uso.registros} registros que dejarían de sumar gasto. Pregunta al usuario y, si acepta, repite con confirmar: true`
          );
        }
        await borrarActividad(userId, a.actividad_id);
        return { borrado: uso.name, registros_afectados: uso.registros };
      })
  );

  servidor.registerTool(
    "editar_perfil",
    {
      description: "Cambia metas diarias o datos corporales; solo los campos que se envían.",
      inputSchema: {
        nombre: nombre.optional(),
        sexo: z.enum(["hombre", "mujer"]).optional(),
        fecha_nacimiento: esquemaFecha.optional(),
        altura_cm: z.number().min(50).max(260).optional(),
        peso_objetivo_kg: z.number().min(20).max(400).optional(),
        fecha_objetivo: esquemaFecha.optional(),
        meta_kcal: z.number().int().min(500).max(10_000).optional(),
        meta_proteina: z.number().int().min(0).max(1000).optional(),
        meta_grasa: z.number().int().min(0).max(1000).optional(),
        meta_hidratos: z.number().int().min(0).max(2000).optional(),
        factor_neat: z.number().min(1.1).max(1.5).optional().describe("De 1,1 (sedentario) a 1,5"),
      },
      annotations: CAMBIA,
    },
    (a) =>
      responder(async () => {
        if (Object.values(a).every((v) => v === undefined)) throw new ErrorNegocio("Indica al menos un campo");
        await editarPerfil(userId, {
          name: a.nombre,
          sex: a.sexo && (a.sexo === "hombre" ? "male" : "female"),
          birthDate: a.fecha_nacimiento,
          heightCm: a.altura_cm,
          targetWeightKg: a.peso_objetivo_kg,
          targetDate: a.fecha_objetivo,
          calorieGoal: a.meta_kcal,
          proteinGoal: a.meta_proteina,
          fatGoal: a.meta_grasa,
          carbGoal: a.meta_hidratos,
          neatFactor: a.factor_neat && Math.round(a.factor_neat * 10) / 10,
        });
        return { guardado: true };
      })
  );
}
