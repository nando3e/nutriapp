# registro-por-voz Specification

## Purpose
TBD - created by archiving change registro-por-voz. Update Purpose after archive.
## Requirements
### Requirement: Dictar desde Añadir comida
El formulario «Añadir comida» SHALL ofrecer un micrófono de mantener pulsado
cuando el usuario tenga clave de OpenAI. Al soltar, el audio SHALL
transcribirse con Whisper usando los nombres de los alimentos del usuario
como pista de vocabulario. Deslizar hacia arriba SHALL fijar la grabación y
permitir descartarla.

#### Scenario: Dictado normal
- **WHEN** el usuario mantiene pulsado el micrófono, dice «ciento veinte de
  pavo» y suelta
- **THEN** se abre el modal de confirmación con el texto transcrito

### Requirement: Cantidades dichas en palabras
El sistema SHALL convertir la cantidad dicha a número en el dominio, sin LLM,
aceptando cifras y números en palabras en español. Sin unidad dicha, la
cantidad SHALL ser gramos si el alimento se mide en gramos y unidades si se
mide por unidades; «kilo/kilos» SHALL multiplicar por 1000.

#### Scenario: Ciento veinte de pavo
- **WHEN** se dicta «ciento veinte de pavo» y la coincidencia es un alimento
  en gramos
- **THEN** la fila propone 120 g

#### Scenario: Medio kilo
- **WHEN** se dicta «medio kilo de patata»
- **THEN** la fila propone 500 g

#### Scenario: Unidades
- **WHEN** se dicta «dos huevos» y el alimento «Huevo» se mide por unidades
- **THEN** la fila propone 2 unidades

### Requirement: Comida del día dicha
El sistema SHALL asignar cada línea a la comida dicha (desayuno, media
mañana, comida, merienda, cena, extra). Si no se dice, SHALL usar la comida
seleccionada en el formulario.

#### Scenario: Varias líneas con comida dicha
- **WHEN** se dicta «en la cena ciento veinte de pavo y ochenta de arroz»
- **THEN** el modal muestra dos filas, ambas en Cena, con 120 g y 80 g

### Requirement: Coincidencia más exacta entre los alimentos existentes
Para cada línea, el sistema SHALL proponer el alimento del usuario con mayor
puntuación de coincidencia sobre lo dicho (sin LLM) y SHALL ofrecer hasta 3
alternativas más la lista completa. Una coincidencia floja (puntuación < 0,5)
SHALL ofrecerse sin preseleccionarla, y una intermedia (< 0,7) SHALL
preseleccionarse marcada «revisa». Si ningún alimento queda preseleccionado,
la fila SHALL marcarse «sin coincidencia» y el botón Aceptar SHALL quedar
desactivado hasta que el usuario elija uno o quite la fila.

#### Scenario: Nombre parcial
- **WHEN** se dicta «pavo» y el usuario tiene «Pechuga de pavo» y «Pavo
  braseado» y «Arroz»
- **THEN** se propone uno de los dos de pavo y el otro aparece como
  alternativa; «Arroz» no se propone

#### Scenario: Sin coincidencia
- **WHEN** se dicta un alimento que no se parece a ninguno del usuario
- **THEN** la fila aparece como «sin coincidencia» y el botón Aceptar queda
  desactivado mientras siga así

#### Scenario: Parecido flojo
- **WHEN** se dicta «pechuga de pollo» y el usuario solo tiene «Pechuga de
  pavo»
- **THEN** «Pechuga de pavo» aparece como opción pero la fila no la trae
  elegida

### Requirement: Avisar de lo que no cuadra
El sistema SHALL marcar la fila para revisar y proponer la cantidad por
defecto del formulario (100 g o 1 ud) cuando la cantidad dicha no cuadre con
cómo se mide el alimento: gramos de un alimento por unidades, un número suelto
menor de 5 de un alimento en gramos, medidas como «cucharadas» o dos
cantidades distintas. No se registra en silencio una conversión absurda.
Sin cantidad dicha SHALL proponerse 100 g o 1 ud con aviso; «un/una» ante un
alimento en gramos no cuenta como cantidad.

#### Scenario: Dos plátanos en gramos
- **WHEN** se dicta «dos plátanos» y «Plátano» se mide en gramos
- **THEN** la fila propone 100 g marcada «revisa la cantidad», no 2 g

#### Scenario: Toque corto o audio mudo
- **WHEN** el micrófono se suelta antes de 0,7 s o Whisper devuelve su propia
  pista de vocabulario
- **THEN** no se abre el modal y se avisa de que no se ha entendido nada

### Requirement: Confirmar antes de registrar
Interpretar un dictado MUST NOT escribir nada en el día. El modal SHALL
permitir editar alimento, cantidad y comida de cada fila, quitar filas,
ver las kcal recalculadas y, al aceptar, registrar todas las filas válidas en
el día que se está viendo. Descartar SHALL cerrar sin escribir.

#### Scenario: Editar la cantidad y aceptar
- **WHEN** el modal propone 120 g de pavo, el usuario lo cambia a 150 y pulsa
  Aceptar
- **THEN** se registra 150 g de ese alimento en la comida indicada del día
  visto

#### Scenario: Descartar
- **WHEN** el usuario pulsa Descartar
- **THEN** no se crea ningún registro

### Requirement: Modelo de interpretación elegible
El usuario SHALL poder elegir en Perfil, con un desplegable, qué modelo
interpreta sus dictados: Claude Haiku 5.5 (por defecto), Claude Sonnet 5.5,
Claude Opus 5.5 u OpenAI GPT-5 mini. Si no tiene clave del proveedor del
modelo elegido, SHALL usarse Claude Haiku 5.5 si tiene clave de Anthropic y
GPT-5 mini si solo tiene la de OpenAI, y el modal SHALL indicar con qué modelo
se interpretó. Si la respuesta del modelo no cumple el formato esperado, el
sistema SHALL mostrar un error y MUST NOT inventar filas.

#### Scenario: Por defecto Haiku
- **WHEN** el usuario tiene claves de OpenAI y Anthropic y no ha elegido
  modelo
- **THEN** el dictado lo interpreta Claude Haiku 5.5

#### Scenario: Elegido sin su clave
- **WHEN** el usuario eligió Claude Sonnet 5.5 pero solo tiene clave de OpenAI
- **THEN** el desplegable avisa de que falta la clave de Anthropic, el
  dictado lo interpreta GPT-5 mini y el modal dice «Interpretado con OpenAI
  GPT-5 mini»

