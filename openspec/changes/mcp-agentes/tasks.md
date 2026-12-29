## 1. Acceso y conexión

- [x] 1.1 Tokens: dominio (generar, hash) con tests, migración 0104, `src/lib/tokens.ts`
- [x] 1.2 `/api/tokens` y sección «Acceso para agentes» en Perfil
- [x] 1.3 `/api/mcp` con Bearer y `ver_perfil`; test con el cliente oficial
- [ ] 1.4 Desplegar y conectar Muse con una lectura real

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

- [ ] 4.1 Revisor y correcciones
- [ ] 4.2 Prueba real de Fernando con Muse: registrar, ver y borrar

Siguiente: task 4.1 — construido y probado en local (web y MCP); falta el revisor, desplegar (1.4) y probar con Muse (4.2).
