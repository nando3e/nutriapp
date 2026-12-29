/** Servidor MCP de un usuario. Se crea uno por petición: no guarda estado. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Permiso } from "@/dominio/tokens";
import { verPerfil } from "@/servicios/perfil";

const INSTRUCCIONES = `NutriApp: registro diario de comidas, actividad física y peso de un usuario.
Antes de registrar, cambiar o borrar algo, enseña al usuario exactamente qué vas a hacer y espera su confirmación.
Las fechas van en formato AAAA-MM-DD, en la zona horaria del usuario.`;

const json = (datos: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(datos) }] });

export function crearServidor({ userId }: { userId: string; permiso: Permiso }) {
  const servidor = new McpServer({ name: "nutriapp", version: "1.0.0" }, { instructions: INSTRUCCIONES });

  servidor.registerTool(
    "ver_perfil",
    {
      description: "Datos corporales, metas diarias (kcal y macros en gramos) y último peso del usuario.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      const p = await verPerfil(userId);
      if (!p) return json({ perfil: null });
      const { id: _id, userId: _u, createdAt: _c, updatedAt: _m, ...perfil } = p;
      return json({ perfil });
    }
  );

  return servidor;
}
