import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { autenticarAgente } from "@/lib/tokens";
import { crearServidor } from "@/lib/mcp/servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const error = (status: number, message: string, headers: Record<string, string>) =>
  Response.json({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }, { status, headers });

export async function POST(req: Request) {
  const agente = await autenticarAgente(req.headers.get("authorization"));
  if (!agente) {
    return error(401, "Token ausente o no válido", { "WWW-Authenticate": 'Bearer realm="nutriapp"' });
  }
  const transporte = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // sin estado
    enableJsonResponse: true,
  });
  await crearServidor(agente).connect(transporte);
  return transporte.handleRequest(req);
}

// Sin sesiones no hay flujo que abrir ni que cerrar.
const noPermitido = () => error(405, "Método no permitido", { Allow: "POST" });
export { noPermitido as GET, noPermitido as DELETE };
