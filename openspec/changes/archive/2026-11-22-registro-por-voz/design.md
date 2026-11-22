## Contexto

Next.js 14 con route handlers, Drizzle y sin tests. En happydogApp el dictado
ya está resuelto (`web/src/componentes/Microfono.tsx`, `api/app/llm/`); se
reutiliza el patrón, no el código (aquel es Python).

## Decisiones

### 1. Claves por usuario, cifradas con CLAVE_MAESTRA
Tabla `user_api_keys (user_id, proveedor, valor_cifrado, final, updated_at)`,
PK `(user_id, proveedor)`, `proveedor ∈ {openai, anthropic}`.
Cifrado AES-256-GCM con `node:crypto`; formato `v1:<iv>:<tag>:<ct>` en
base64. `CLAVE_MAESTRA` = 32 bytes en base64 (`openssl rand -base64 32`).
Sin `CLAVE_MAESTRA` válida: guardar devuelve error claro y la voz queda
desactivada; la app sigue funcionando. Las claves en claro solo existen en
memoria del servidor durante la petición.

Se descartó reutilizar `NEXTAUTH_SECRET`: cambiarlo invalidaría sesiones y
claves a la vez.

### 2. El LLM extrae, el dominio decide
El LLM devuelve el fragmento literal de la cantidad (`"ciento veinte"`,
`"120"`, `"medio kilo"`) y la unidad dicha, no el número final. El dominio
(`src/dominio/cantidades.ts`) convierte a número con un parser de números en
español, y `src/dominio/coincidencias.ts` puntúa los alimentos del usuario
(normaliza acentos, mayúsculas, plurales y palabras vacías; puntúa por tokens
compartidos y prefijos, con bonus a la coincidencia exacta). Así lo que
importa es determinista y tiene tests.

### 3. Contrato LLM propio con dos adaptadores
`src/lib/llm/contrato.ts` define `extraerJSON(sistema, usuario, esquema)`;
`anthropic.ts` y `openai.ts` lo implementan con `fetch`. Elección: Anthropic
si el usuario tiene clave, si no OpenAI. La transcripción va siempre por
OpenAI (Whisper). La respuesta del LLM se valida con zod; si no cumple, error
y no se muestra nada inventado.

### 4. Interpretar no escribe
`POST /api/voz/interpretar` (multipart: `audio`, `comidaActual`) devuelve
`{ texto, lineas[] }` con candidatos ya puntuados. La escritura la hace el
navegador al aceptar, una llamada a `/api/food-logs` por fila (el endpoint
existente, con su validación y recálculo del snapshot). Si una falla, el modal
lo dice y deja las filas no guardadas.

### 6. Modelo elegible (añadido tras el primer despliegue)
Fernando pidió Haiku para gastar menos y poder elegir. `src/dominio/modelos.ts`
lista los modelos (Haiku 5.5 por defecto, Sonnet 5.5, Opus 5.5, GPT-5 mini) y
cuáles llevan fallback en servidor. La preferencia va en la tabla
`user_preferencias` (no en `profiles`, que es el perfil nutricional). Sin
clave del proveedor elegido: Haiku si hay clave de Anthropic, si no GPT-5 mini;
el modal dice con qué se interpretó. Haiku 5.5 no tiene fallback en servidor:
no se le envía `fallbacks` ni el beta.

### 5. Tests
`node --import tsx --test` sobre `src/**/*.test.ts`. Solo dominio y cifrado
(funciones puras, sin alias `@/`).
