## 1. Acceso y conexión

- [x] 1.1 Tokens: dominio (generar, hash) con tests, migración 0104, `src/lib/tokens.ts`
- [x] 1.2 `/api/tokens` y sección «Acceso para agentes» en Perfil
- [x] 1.3 `/api/mcp` con Bearer y `ver_perfil`; test con el cliente oficial
- [x] 1.4 Desplegar y conectar Muse (conexión confirmada por Fernando el 2026-12-29)

## 2. Servicios compartidos

- [x] 2.1 Test de integración contra Postgres; `ErrorNegocio`, alimentos y actividades
- [x] 2.2 Registros de comida, actividad y peso: pertenencia, unidad, cantidad, idempotencia; las rutas los usan
- [x] 2.3 Día, resumen y perfil: la página y las rutas los usan, con las mismas cifras

## 3. Herramientas

- [x] 3.1 Lectura: `ver_dia`, `ver_resumen`, `buscar_alimentos`, `listar_actividades`
- [x] 3.2 Escritura: comidas, actividad, peso, cierre de día
- [x] 3.3 Escritura: catálogo de alimentos y actividades, perfil
- [x] 3.4 Documentar en README cómo conectar un agente

## 4. Cierre

- [x] 4.1 Revisor y correcciones: clave atada al contenido, escrituras en paralelo, fechas, días cerrados; tests
- [ ] 4.2 Prueba real de Fernando con Muse: registrar, ver y borrar — sin confirmar;
  cerrado así a petición de Fernando

## Revisor — segunda pasada

Corregido: un reintento ya no recalcula las kcal de un día cerrado; migración 0105
para bases con la primera versión de 0104; el error de clave gastada pide mirar el día.

## Revisor — descartado

- Cerrar un día sin fila en `days` a la vez que se registra puede dejar la comida
  dentro del día cerrado: ventana mínima, un solo usuario y las kcal quedan coherentes.
- Repetir la clave de un registro ya borrado devuelve su id original: es lo
  coherente con «ya se registró»; no lo vuelve a crear.
