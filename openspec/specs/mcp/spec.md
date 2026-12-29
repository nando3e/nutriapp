# mcp Specification

## Purpose
Usar NutriApp entera desde un agente externo (Meta Muse u otro) por MCP, con las mismas reglas y cifras que la web.
## Requirements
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
rango dé las mismas cifras en ambos sitios. Un día cerrado SHALL enseñar sus kcal
congeladas y uno abierto SHALL calcularse al momento, en el día y en el resumen.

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
indicar que hay que reabrirlo antes. La única excepción es borrar un alimento con
`confirmar`: quita sus registros también de los días cerrados, que conservan sus
kcal congeladas.

#### Scenario: Registrar en un día cerrado
- **WHEN** el agente registra una comida en un día cerrado
- **THEN** recibe un error que propone `reabrir_dia` y no se escribe nada

### Requirement: Borrado de alimento con historial
`borrar_alimento` SHALL exigir `confirmar` cuando el alimento tenga registros,
diciendo cuántos se borrarían con él y cuántos están en días cerrados.

#### Scenario: Alimento con registros
- **WHEN** se pide borrar un alimento con 12 registros sin `confirmar`
- **THEN** no se borra y la respuesta avisa de los 12 registros

### Requirement: Reintentos sin duplicados
Las herramientas de registro de comidas y actividad SHALL aceptar una clave de
idempotencia por usuario; repetirla MUST NOT duplicar el registro.

#### Scenario: Reintento
- **WHEN** el agente repite `registrar_comidas` con la misma clave
- **THEN** la respuesta dice que ya estaba registrado, con los ids originales, y
  el día no cambia, aunque se haya cerrado entre medias

#### Scenario: Misma clave con otro contenido
- **WHEN** el agente usa una clave ya gastada para registrar otra cosa
- **THEN** recibe un error que lo explica y no se escribe nada

### Requirement: Confirmación en el chat del agente
Las instrucciones del MCP SHALL pedir al agente que enseñe al usuario lo que va a
registrar, cambiar o borrar y espere su confirmación.

#### Scenario: Instrucciones al conectar
- **WHEN** un cliente inicializa la conexión
- **THEN** recibe unas instrucciones que incluyen esa norma

### Requirement: Fechas a prueba de despistes
Al escribir en un día, la respuesta SHALL incluir la fecha en letra y un aviso si
queda a más de 60 días de hoy. SHALL rechazar fechas a más de un año vista.

#### Scenario: Año equivocado
- **WHEN** el agente registra una comida con la fecha de hace un año
- **THEN** la respuesta avisa de la distancia y pide comprobar el año

### Requirement: Límites de las demás herramientas
`registrar_peso` SHALL dejar un solo peso por día y conservar la cintura si no se
envía. `borrar_actividad` SHALL exigir `confirmar` si tiene registros.
`cambiar_cantidad_comida` SHALL rechazar comidas manuales. `ver_resumen` SHALL
admitir hasta 366 días.

#### Scenario: Pesos simultáneos
- **WHEN** llegan varios `registrar_peso` a la vez para el mismo día
- **THEN** todos responden bien y queda un solo peso

