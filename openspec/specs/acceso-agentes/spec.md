# acceso-agentes Specification

## Purpose
Dar a un agente externo acceso a la cuenta de un usuario con tokens propios, de lectura o escritura, que se pueden revocar.
## Requirements
### Requirement: Tokens de acceso por usuario
Cada usuario SHALL poder crear desde Perfil tokens con nombre y permiso («solo
lectura» o «lectura y escritura»), ver los que tiene y revocarlos. Un usuario
MUST NOT ver ni revocar los tokens de otro. Los tokens no caducan ni se revocan al
cambiar la contraseña: valen hasta que el usuario los revoca.

#### Scenario: Crear un token
- **WHEN** el usuario crea el token «Muse» con lectura y escritura
- **THEN** ve el token completo junto a la URL del MCP y el aviso de que no se
  volverá a mostrar

#### Scenario: Revocar un token
- **WHEN** el usuario revoca «Muse»
- **THEN** la siguiente petición con ese token recibe un 401

### Requirement: El token no se puede recuperar
El sistema SHALL guardar solo el hash del token y sus últimos 4 caracteres. La
API MUST NOT devolver el token después de crearlo.

#### Scenario: Consultar los tokens
- **WHEN** el usuario vuelve a abrir Perfil
- **THEN** ve nombre, permiso, «…a1b2» y último uso, y la respuesta de la API no
  contiene ni el token ni su hash

### Requirement: Alcance limitado del token
Un token SHALL dar acceso solo al MCP y solo a los datos de su usuario. MUST NOT
servir para las rutas web, la administración, las contraseñas, las claves de API
ni para crear otros tokens.

#### Scenario: Token contra una ruta web
- **WHEN** se llama a `/api/tokens` con el token en `Authorization`
- **THEN** responde 401

