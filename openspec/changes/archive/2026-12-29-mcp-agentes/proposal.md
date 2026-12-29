## Petición original

> necesito crear un endpoint o mcp para llevar a cabo todas las funciones que permite la app. mejor un mcp, no? para darselo a un agente, tipo Muse

> ok, tal cual, es Meta Muse y ya está con https

> [respuesta del agente, pegada por Fernando] Necesito solo esto, sin secretos
> por el chat: URL HTTPS del MCP. Tipo de autenticación: API key/Bearer u OAuth
> 2.0. Qué herramientas tiene, o lo descubro al conectar con list-tools. […]
> hago una llamada de lectura de prueba y queda guardado como conector tuyo.

## Por qué

Hoy la app solo se maneja desde el navegador: toda la API exige la cookie de
sesión, así que un agente externo no puede entrar. Un MCP le da las funciones
ya descritas (nombre, parámetros, para qué sirve) y lo usan igual Muse, Claude
u otro cliente. Una API REST suelta obligaría a explicársela a cada agente.

## Qué cambia

- **Servidor MCP remoto en la propia app**: `https://<dominio>/api/mcp`
  (Streamable HTTP, sin estado, SDK oficial). Mismo despliegue y misma BD.
- **Tokens de acceso por usuario**: en Perfil se crean con nombre («Muse»), se
  ven una sola vez y se revocan. En BD solo se guarda su hash. El agente los
  envía como `Authorization: Bearer …` y solo toca los datos de ese usuario.
  Al crearlo se elige «solo lectura» o «lectura y escritura».
- **Lógica compartida**: lo que hoy está dentro de las rutas y de la página del
  día pasa a `src/servicios/`, y web y MCP llaman a lo mismo.

## Herramientas

| Área | Herramientas |
|---|---|
| Día | `ver_dia` (comidas, actividad, peso, macros, metas, balance), `cerrar_dia`, `reabrir_dia` |
| Comidas | `registrar_comidas` (varias a la vez, del catálogo o manuales), `cambiar_cantidad_comida`, `borrar_comida` |
| Alimentos | `buscar_alimentos`, `crear_alimentos`, `editar_alimento`, `borrar_alimento` |
| Actividad | `listar_actividades`, `crear_actividad`, `borrar_actividad`, `registrar_actividad`, `borrar_registro_actividad` |
| Peso | `registrar_peso` (y cintura) |
| Perfil | `ver_perfil`, `editar_perfil` (metas y datos corporales) |
| Resumen | `ver_resumen` (rango de fechas) |

## Reglas

- **Confirmación**: la app no escribe en el día sin confirmación del usuario.
  Con un agente, la confirmación ocurre en su chat: las instrucciones del MCP
  se la piden, pero el servidor no puede comprobar que la haya pedido.
- **Fecha obligatoria** al registrar: el servidor no adivina qué día es «hoy».
- **Día cerrado**: el MCP rechaza las escrituras hasta reabrirlo. La web no
  cambia: su botón «Editar» permite tocar un día cerrado a propósito.
- **Borrar un alimento** borra también todos sus registros históricos (cascada
  en BD). La herramienta dice cuántos son y exige repetir con `confirmar`.
- **Pertenencia**: se comprueba que alimento y actividad son del usuario. Hoy
  `/api/food-logs` y `/api/activity-logs` no lo hacen; se corrige para ambos.
- **Reintentos**: clave de idempotencia al registrar, para no duplicar.

Los dos últimos puntos absorben la idea pendiente de `IDEAS.md` sobre
`/api/food-logs`, junto con exigir cantidad > 0.

## Capacidades

- Nueva: `acceso-agentes` (tokens)
- Nueva: `mcp` (servidor y herramientas)

## Impacto

- BD: migración nueva con la tabla de tokens y la clave de idempotencia.
- API: `/api/mcp` y `/api/tokens`; las rutas actuales conservan su contrato,
  salvo los rechazos nuevos descritos en Reglas.
- UI: sección «Acceso para agentes» en Perfil.
- Dependencias: `@modelcontextprotocol/sdk`; `zod` sube a ≥ 3.25.
- Env: ninguna variable nueva.

## Fuera de alcance

- Administración de usuarios, contraseñas y claves de OpenAI/Anthropic: un
  token filtrado no debe dar acceso a eso.
- Dictado por voz y su modelo: el agente ya entiende lenguaje natural.
- OAuth: solo si el agente elegido no admite token Bearer.

## Supuestos

- Confirmado por Fernando: el agente es Meta Muse y la app está en HTTPS.
- El propio agente dice que admite MCP por HTTPS con Bearer y `tools/list`.
  Falta verlo funcionar: se prueba con una sola herramienta desplegada antes
  de dar por bueno el resto.
