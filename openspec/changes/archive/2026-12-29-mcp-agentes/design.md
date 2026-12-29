# Diseño

1. **Dentro de Next, sin estado.** `/api/mcp` usa el transporte web estándar del
   SDK oficial, un servidor por petición y respuesta JSON. No hay sesiones en
   memoria: sobrevive a reinicios y no exige otro contenedor.
2. **Bearer, no OAuth.** El agente elegido lo admite. Token de 32 bytes
   aleatorios con prefijo `nutri_`; al ser aleatorio basta SHA-256 (no hace falta
   bcrypt) y se busca por hash.
3. **`src/servicios/`** contiene la lógica con BD y recibe `userId`. Lanza
   `ErrorNegocio` (mensaje para el usuario + estado HTTP). Las rutas y las
   herramientas solo validan, llaman y traducen el error.
4. **Permiso por ausencia.** Con token de lectura no se registran las
   herramientas de escritura, en vez de comprobarlo en cada una.
5. **Idempotencia** en tabla propia `(user_id, clave)`, insertada en la misma
   transacción que el registro, con una huella del contenido y los ids creados.
   Misma clave y contenido devuelve lo original; con otro contenido, error.
6. **Día cerrado** solo se exige a los agentes (`soloDiaAbierto`): la web
   permite editar un día cerrado con su botón «Editar».
