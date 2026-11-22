## 1. Base

- [x] 1.1 Montar `npm test` (node:test + tsx) con un test trivial que pase
- [x] 1.2 `src/dominio/cifrado.ts`: cifrar/descifrar AES-256-GCM con CLAVE_MAESTRA, `final(clave)`; tests (ida y vuelta, clave maestra inválida, texto manipulado)

## 2. Claves por usuario

- [x] 2.1 Migración `drizzle/0102_user_api_keys.sql` + tabla en `schema.ts`
- [x] 2.2 `/api/claves` GET/PUT/DELETE por usuario de sesión, sin devolver la clave; `src/lib/claves.ts` para leerlas descifradas en servidor
- [x] 2.3 Sección Configuración en Perfil (guardar, sustituir, borrar, ver «…a1b2»)
- [x] 2.4 `CLAVE_MAESTRA` en `.env.example`, `docs/DESPLIEGUE.md` y README

## 3. Dominio de la voz

- [x] 3.1 `src/dominio/cantidades.ts`: números en español (cifras, palabras, «medio», «kilo») → cantidad + unidad según `unitType`; tests con los escenarios de la spec
- [x] 3.2 `src/dominio/coincidencias.ts`: normalizar y puntuar alimentos, mejor + 3 alternativas, sin coincidencia; tests
- [x] 3.3 `src/dominio/comidas.ts`: comida dicha → id de MEALS, con la actual por defecto; tests

## 4. LLM y endpoint

- [x] 4.1 `src/lib/llm/`: contrato `extraerJSON`, adaptadores Anthropic y OpenAI, transcripción Whisper
- [x] 4.2 `POST /api/voz/interpretar`: audio → texto → líneas validadas con zod → cantidades y candidatos; no escribe; test de la composición con LLM falso

## 5. Interfaz

- [x] 5.1 `Microfono.tsx` (mantener pulsado, fijar, descartar, barras de volumen)
- [x] 5.2 `ModalVoz.tsx`: texto, filas editables, kcal, aceptar/descartar, filas sin coincidencia bloqueadas
- [x] 5.3 Integrar en `AddFoodForm` (solo con clave de OpenAI); build y API probadas en local con curl

## 6. Revisor (Fable) — corregido

- [x] 6.1 Cantidades: unidad que no cuadra, número suelto < 5 g, «cucharadas», dos cantidades → por defecto y `dudosa`; «1/2», «1.200», «coma», punto final; tests
- [x] 6.2 Coincidencias: sin tolerancia de una letra en palabras de 5; < 0,5 no se preselecciona, < 0,7 se marca; el LLM ya no recibe la lista; tests
- [x] 6.3 Micrófono: mínimo 0,7 s, máximo 120 s, doble pulsación, micro suelto si falla la grabadora; pista de Whisper devuelta como texto → error
- [x] 6.4 Claves: estado `legible`; Perfil y voz distinguen «no se puede leer»; validación ASCII al guardar
- [x] 6.5 Modal: mapa con los candidatos del servidor, try/finally, no pisar cantidad editada, avisos ámbar
- [x] 6.6 Probar en móvil real con claves de verdad: dictado, modal, aceptar — probado por Fernando, funciona (2026-11-22)

## 7. Modelo elegible (petición de Fernando tras desplegar)

- [x] 7.1 Dominio `modelos.ts`: lista, Haiku por defecto y respaldo sin clave; tests
- [x] 7.2 Tabla `user_preferencias` (0103) y `/api/preferencias` GET/PUT; adaptadores reciben el modelo; Haiku sin `fallbacks`
- [x] 7.3 Desplegable en Perfil junto a las claves; la voz usa el modelo elegido

## 8. Revisor (Fable) sobre la sección 7 — corregido

- [x] 8.1 Tests de costura: modelo elegido → adaptador, Haiku sin `fallbacks` y Opus/Sonnet con ellos (rojos si se rompe)
- [x] 8.2 `fallback` como dato de cada modelo en `MODELOS`, no lista aparte en el adaptador
- [x] 8.3 Aviso del desplegable en dominio (`avisoDeModelo`) con test; no avisa hasta saber las claves; select bloqueado mientras guarda
- [x] 8.4 Con fallback servido, solo el texto del modelo que respondió; mensaje neutro al agotar `max_tokens`
- [x] 8.5 El modal dice con qué modelo se interpretó; proposal y design al día

## Revisor — descartado

- Modelo `claude-haiku-5-5` en lugar de `claude-opus-5-5`: lo decidió Fernando → hecho en la sección 7 (Haiku por defecto, elegible).
- `raiz` con «tomates» → «tomat»: sigue ganando «Tomate» por prefijo; no compensa la complejidad.
- Llamada real a Haiku con `fallbacks: "default"` para ver si el parámetro sobra: no compensa gastar en probarlo; se deja fuera en Haiku, que es lo seguro.
- `elegirModelo` cae a Haiku si se eligió GPT-5 mini sin clave de OpenAI: inalcanzable, sin OpenAI no hay transcripción.
- AAD en GCM (mover cifrados entre filas): exige acceso de escritura a la BD, que ya da todo.
- Validación de `foodId` propio y cantidad > 0 en `/api/food-logs`: es previo a este change; va a IDEAS.md.
