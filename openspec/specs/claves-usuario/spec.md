# claves-usuario Specification

## Purpose
TBD - created by archiving change registro-por-voz. Update Purpose after archive.
## Requirements
### Requirement: Cada usuario guarda sus propias claves
Cada usuario SHALL poder guardar, sustituir y borrar desde Perfil su clave de
OpenAI y su clave de Anthropic. Las claves SHALL ser propias de ese usuario y
el sistema MUST NOT usar las claves de otro usuario como respaldo.

#### Scenario: Usuario sin claves
- **WHEN** un usuario que no ha guardado claves abre «Añadir comida»
- **THEN** no ve el micrófono, aunque otro usuario sí tenga claves guardadas

#### Scenario: Sustituir una clave
- **WHEN** el usuario guarda una clave de OpenAI nueva teniendo ya una
- **THEN** la anterior queda reemplazada y la nueva es la que se usa

### Requirement: Claves cifradas y nunca devueltas
Las claves SHALL guardarse en base de datos cifradas con AES-256-GCM usando
`CLAVE_MAESTRA` del entorno. La API MUST NOT devolver nunca la clave en claro;
SHALL devolver solo si está configurada y sus últimos 4 caracteres.

#### Scenario: Consultar las claves
- **WHEN** el usuario abre la sección Configuración de Perfil
- **THEN** ve por cada proveedor «configurada · …a1b2» o «sin configurar», y
  la respuesta de la API no contiene la clave completa

#### Scenario: Clave guardada que ya no se puede leer
- **WHEN** `CLAVE_MAESTRA` ha cambiado desde que el usuario guardó su clave
- **THEN** Perfil la muestra «no se puede leer · vuelve a guardarla», el
  micrófono no aparece y el dictado responde con ese mismo motivo

#### Scenario: Sin CLAVE_MAESTRA
- **WHEN** el servidor no tiene `CLAVE_MAESTRA` válida y el usuario intenta
  guardar una clave
- **THEN** recibe un error que dice que el cifrado no está configurado y no
  se guarda nada

