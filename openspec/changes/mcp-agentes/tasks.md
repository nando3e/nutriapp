## 1. Acceso y conexión

- [ ] 1.1 Tokens: dominio (generar, hash) con tests, migración 0104, `src/lib/tokens.ts`
- [ ] 1.2 `/api/tokens` y sección «Acceso para agentes» en Perfil
- [ ] 1.3 `/api/mcp` con Bearer y `ver_perfil`; test con el cliente oficial
- [ ] 1.4 Desplegar y conectar Muse con una lectura real

## 2. Servicios compartidos

- [ ] 2.1 Test de integración contra Postgres; `ErrorNegocio`, alimentos y actividades
- [ ] 2.2 Registros de comida, actividad y peso: pertenencia, unidad, cantidad, idempotencia; las rutas los usan
- [ ] 2.3 Día, resumen y perfil: la página y las rutas los usan, con las mismas cifras

## 3. Herramientas

- [ ] 3.1 Lectura: `ver_dia`, `ver_resumen`, `buscar_alimentos`, `listar_actividades`
- [ ] 3.2 Escritura: comidas, actividad, peso, cierre de día
- [ ] 3.3 Escritura: catálogo de alimentos y actividades, perfil
- [ ] 3.4 Documentar en README cómo conectar un agente

## 4. Cierre

- [ ] 4.1 Revisor y correcciones
- [ ] 4.2 Prueba real de Fernando con Muse: registrar, ver y borrar

Siguiente: task 1.1 — specs escritas, nada construido aún.
