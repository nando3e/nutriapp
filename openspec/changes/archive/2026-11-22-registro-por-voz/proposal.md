## Petición original

> tenemos que añadir una entrada por voz. quiero que:
> pueda enviar el mensaje como audio, y que clasifique en la comida que le digo (comida, desayuno cena,... la cantidad y alimento que le pido registrar. que busque la coincidencia más exacta de los existentes, y los muestre. a cosas como "ciento veinte de pavo" tien que entende que son 120 grs. podemos añadir eso? la clave api de antrhopic y openai van en el panel, en config, y en bbdd, no en variable de entorno.
> una vez mostrado lo que se va a añadir, debe permitir editar la cnatidad en el mismo modal que enseña para ver si se entenddió, o aceptarlo y que lo ponga donde corresponde. si tienes dudas de como hacerlo, mira el chat de happydogpark

> ok, con spec y CLAVE_MAESTRA. quiero que si lo usa otro usuario, ponga sus propias claves. la clave maestra no es una apikey de consumo, no?

## Por qué

Registrar comida a mano obliga a buscar el alimento en la lista y ajustar la
cantidad con botones. Dictar «en la cena ciento veinte de pavo y ochenta de
arroz» es más rápido, sobre todo desde el móvil.

## Qué cambia

- **Claves por usuario**: cada usuario guarda en Perfil → Configuración su
  clave de OpenAI y su clave de Anthropic. Se guardan cifradas (AES-256-GCM)
  en la tabla nueva `user_api_keys` y nunca vuelven al navegador: solo se ve
  si está configurada y sus últimos 4 caracteres. No se usan las claves de
  otro usuario como respaldo.
- **`CLAVE_MAESTRA`** (env): secreto aleatorio de 32 bytes que solo sirve para
  cifrar/descifrar esas claves en el servidor. No es una API key de consumo.
- **Micrófono en «Añadir comida»**: mantener pulsado para dictar (deslizar
  arriba fija la grabación), como en happydogApp. Solo aparece si el usuario
  tiene clave de OpenAI.
- **Interpretación**: Whisper (OpenAI) transcribe con los nombres de los
  alimentos del usuario como pista; un LLM (el que elija el usuario en Perfil,
  Claude Haiku 5.5 por defecto; ver design §6) separa el texto en líneas `{comida, alimento dicho, cantidad dicha,
  unidad dicha}`. El dominio convierte la cantidad («ciento veinte» → 120 g)
  y busca la coincidencia más exacta entre los alimentos del usuario, sin LLM.
- **Modal de confirmación**: muestra el texto transcrito y una fila por
  alimento con alimento (mejor coincidencia + alternativas + lista completa),
  cantidad editable, comida editable y kcal recalculadas. «Aceptar» registra
  todo en el día que se está viendo; «Descartar» no escribe nada.

## Capacidades

- Nueva: `claves-usuario`
- Nueva: `registro-por-voz`

## Impacto

- BD: migración `drizzle/0102_user_api_keys.sql` + `src/db/schema.ts`.
- API: `/api/claves` (GET, PUT, DELETE), `/api/voz/interpretar` (POST, no
  escribe nada). Los registros siguen entrando por `/api/food-logs`.
- UI: sección Configuración en Perfil, `Microfono`, `ModalVoz`, integración en
  `AddFoodForm`.
- Env: `CLAVE_MAESTRA` en `.env.example`, `docs/DESPLIEGUE.md` y Dokploy.
- Tests: se añade `node:test` (vía tsx) con `npm test`.

## Fuera de alcance

- Crear alimentos nuevos desde la voz (si no hay coincidencia se elige a mano
  o se quita la fila).
- Registrar actividades o peso por voz.
- Guardar el audio o el historial de dictados.
- Rotación de `CLAVE_MAESTRA` (si cambia, cada usuario vuelve a guardar sus
  claves).

## Supuestos pendientes de confirmar

- Si no se dice la comida, se usa la que esté seleccionada en el formulario.
- Si el alimento se mide en gramos y no se dice unidad, la cantidad son
  gramos; «kilo/kilos» multiplica por 1000. Si se mide por unidades, la
  cantidad son unidades.
