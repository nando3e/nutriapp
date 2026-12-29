## ADDED Requirements

### Requirement: Servidor MCP remoto
La app SHALL ofrecer un servidor MCP por Streamable HTTP en `/api/mcp`,
autenticado con `Authorization: Bearer <token>`. Sin token válido SHALL
responder 401 sin revelar las herramientas.

#### Scenario: Sin token
- **WHEN** llega una petición sin token o con uno inventado
- **THEN** responde 401

#### Scenario: Descubrir herramientas
- **WHEN** un cliente con token válido pide `tools/list`
- **THEN** recibe cada herramienta con descripción, parámetros y si modifica o
  borra datos

### Requirement: Permiso del token
Un token de solo lectura SHALL ver y poder usar solo las herramientas de lectura.

#### Scenario: Escribir con token de lectura
- **WHEN** un token de solo lectura llama a `registrar_comidas`
- **THEN** la herramienta no existe para él y no se escribe nada

### Requirement: Mismos números que la web
Las herramientas SHALL usar la misma lógica que la web, de modo que un día o un
rango dé las mismas cifras en ambos sitios.

#### Scenario: Ver el día
- **WHEN** el agente llama a `ver_dia` con una fecha
- **THEN** recibe comidas, actividad, peso, macros, metas y balance iguales a los
  que enseña la web para ese día

### Requirement: Registro de varias comidas a la vez
`registrar_comidas` SHALL aceptar varias líneas, del catálogo o manuales, y
registrarlas todas o ninguna. La fecha SHALL ser obligatoria y real, y la
cantidad SHALL ser mayor que 0 y en la unidad del alimento.

#### Scenario: Una línea falla
- **WHEN** se envían dos líneas y una usa un alimento que no existe
- **THEN** no se registra ninguna y el error dice cuál falla

#### Scenario: Unidad equivocada
- **WHEN** se envían gramos para un alimento que se mide por unidades
- **THEN** se rechaza indicando que ese alimento va por unidades

### Requirement: Solo alimentos y actividades propios
Al registrar, el sistema SHALL comprobar que el alimento o la actividad son del
usuario, tanto en la web como en el MCP.

#### Scenario: Alimento de otro usuario
- **WHEN** se registra una comida con el id de un alimento de otro usuario
- **THEN** se rechaza como no encontrado y no se escribe nada

### Requirement: Día cerrado
Las herramientas MUST NOT modificar los registros de un día cerrado; SHALL
indicar que hay que reabrirlo antes.

#### Scenario: Registrar en un día cerrado
- **WHEN** el agente registra una comida en un día cerrado
- **THEN** recibe un error que propone `reabrir_dia` y no se escribe nada

### Requirement: Borrado de alimento con historial
`borrar_alimento` SHALL exigir `confirmar` cuando el alimento tenga registros,
diciendo cuántos se borrarían con él.

#### Scenario: Alimento con registros
- **WHEN** se pide borrar un alimento con 12 registros sin `confirmar`
- **THEN** no se borra y la respuesta avisa de los 12 registros

### Requirement: Reintentos sin duplicados
Las herramientas de registro de comidas y actividad SHALL aceptar una clave de
idempotencia por usuario; repetirla MUST NOT duplicar el registro.

#### Scenario: Reintento
- **WHEN** el agente repite `registrar_comidas` con la misma clave
- **THEN** la respuesta dice que ya estaba registrado y el día no cambia

### Requirement: Confirmación en el chat del agente
Las instrucciones del MCP SHALL pedir al agente que enseñe al usuario lo que va a
registrar, cambiar o borrar y espere su confirmación.

#### Scenario: Instrucciones al conectar
- **WHEN** un cliente inicializa la conexión
- **THEN** recibe unas instrucciones que incluyen esa norma
