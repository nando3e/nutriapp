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

- [ ] 4.1 `src/lib/llm/`: contrato `extraerJSON`, adaptadores Anthropic y OpenAI, transcripción Whisper
- [ ] 4.2 `POST /api/voz/interpretar`: audio → texto → líneas validadas con zod → cantidades y candidatos; no escribe; test de la composición con LLM falso

## 5. Interfaz

- [ ] 5.1 `Microfono.tsx` (mantener pulsado, fijar, descartar, barras de volumen)
- [ ] 5.2 `ModalVoz.tsx`: texto, filas editables, kcal, aceptar/descartar, filas sin coincidencia bloqueadas
- [ ] 5.3 Integrar en `AddFoodForm` (solo con clave de OpenAI) y probar en el navegador

Siguiente: task 4.1 — contrato LLM y adaptadores; dominio de la voz (cantidades, coincidencias, comidas) hecho con tests.
