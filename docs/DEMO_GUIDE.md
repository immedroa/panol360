# Guía de Demostración y Entrega — EL PAÑOL 360

Este documento sirve como guion oficial de sustentación académica y resumen verificable del estado de implementación.

---

## 1. Preparación rápida para la demo

1. Verificar dependencias e inicializar el entorno:
   ```bash
   npm install
   cp .env.example .env
   npm run dev
   ```
2. Abrir `http://localhost:3000` en el navegador.
3. Verificar que el modo demo esté activo (`APP_ENV=development` y `ENABLE_DEMO_SEED=true`), lo cual habilita los accesos rápidos en la pantalla de login.

---

## 2. Guion paso a paso de demostración integrada (B2B → Backoffice → BI)

### Escenario A: Solicitud B2B y trazabilidad multi-tenant
1. Iniciar sesión en `LoginScreen` como cliente B2B: **`compras@andinadelsur.demo`** (`Cliente360!`).
2. Confirmar que el usuario aterriza en el **Portal B2B** de **Constructora Andina del Sur S.A.C.**, con catálogo, cotizaciones y pedidos exclusivamente de su empresa.
3. Agregar unidades de `EP-HEL-1042` al carrito RFQ y enviar solicitud de cotización.
4. Demostrar aislamiento de seguridad intentando navegar manualmente a `/inventario`: la aplicación bloquea la vista con **"Acceso no autorizado"**.
5. Cerrar sesión.

### Escenario B: Ciclo comercial y operativo en Backoffice
1. Iniciar sesión como **`admin@elpanol.demo`** (`Admin360!`).
2. En **CRM**, mostrar la nueva oportunidad creada automáticamente en la etapa **Cotizado** vinculada a la solicitud B2B.
3. En **Cotizaciones**, abrir la cotización generada en estado **Enviada**, aceptar la cotización (**Aceptar**) y convertirla en pedido (**Convertir en pedido**).
4. En **Pedidos**, abrir el nuevo pedido `PED-2026-XXX` en estado **Pendiente** y observar en **Inventario** que el stock disponible de `EP-HEL-1042` aún no cambia.
5. Hacer clic en **Confirmar pedido** → **Pasar a preparación** → **Registrar despacho** → **Confirmar entrega**:
   - **Confirmar pedido**: reserva unidades (`reservedStock` sube, `available` baja).
   - **Registrar despacho**: reduce `physicalStock` y `reservedStock` simultáneamente y deja el movimiento `Despacho` en Kardex.
   - **Confirmar entrega**: marca `Entregado` y registra fecha real de entrega **sin volver a descontar stock**.
6. Abrir **Dashboard** y **Reportes** para verificar que las **Ventas del periodo**, gráficos mensuales y tasa OTIF reflejan el pedido entregado de inmediato y persisten al recargar la página (`F5`).

### Escenario C: Resiliencia ante errores y cancelación
1. En **Inventario**, abrir un producto crítico sin disponibilidad (`EP-IZA-5011`: 3 físico, 3 reservado, 0 disponible) e intentar un ajuste negativo (`-5`): el backend rechaza la operación protegiendo stock negativo / comprometido.
2. Cancelar un pedido en estado `Confirmado` para demostrar la liberación automática de `reservedStock` mediante movimiento `Liberación`.
3. En **Configuración**, mostrar la **Bitácora de auditoría** visible únicamente para `admin`.

---

## 3. Checklist de ingeniería completado (Fases 1–8)

- [x] **Fase 1 — Auditoría**: Inventario técnico, hallazgos y plan en [docs/AUDIT.md](AUDIT.md).
- [x] **Fase 2 — Integridad de BD**: Esquema relacional, `CHECK` constraints, índices FK, índice único parcial en `orders(quote_id)` y triggers en `supabase/migrations/`.
- [x] **Fase 3 — Motor transaccional**: Servidor Express + SQLite WAL + 8 funciones atómicas idempotentes (`server/engine.ts`) y paridad en RPCs PL/pgSQL (`202611290003_transactional_rpcs.sql`).
- [x] **Fase 4 — Integración CRM & Portal B2B**: Flujo RFQ -> Oportunidad -> Cotización -> Pedido -> Reserva -> Despacho -> Entrega -> Auditoría y aislamiento multi-tenant.
- [x] **Fase 5 — Analítica persistida**: Eliminación total de métricas *hardcoded*, filtros por periodo (`this_month`, `3m`, `6m`, `all`, `custom`) y manejo `null` / `"Sin datos"`.
- [x] **Fase 6 — Seguridad**: Autenticación con `scrypt` + HMAC cookie `HttpOnly`, RBAC por rol en endpoints, RLS basado en `app_metadata`/`profiles` (nunca `user_metadata`), separación demo/producción y cero secretos `service_role` en frontend.
- [x] **Fase 7 — Pruebas**: 13 pruebas unitarias/concurrencia HTTP (`npm run test:unit`) y 6 escenarios Playwright E2E reales (`npm run test:e2e`).
- [x] **Fase 8 — Entrega documental**: `.env.example`, `README.md`, `docs/ARCHITECTURE.md`, `docs/ANALYTICS.md` y `docs/DEMO_GUIDE.md`.

---

## 4. Limitaciones conocidas y alcance de despliegue

- **Despliegue remoto en Supabase**: Las migraciones versionadas (`supabase/migrations/`) y el adaptador cliente (`src/services/supabaseRepository.ts`) están listos e implementados, pero no se han ejecutado contra un proyecto Supabase en la nube en esta fase por ausencia de un proyecto Supabase destino dedicado al prototipo (no se alteró ningún proyecto externo existente).
- **Integración Odoo Enterprise**: El sistema actúa como módulo complementario académico; la sincronización bidireccional vía XML-RPC / REST con Odoo permanece planteada como extensión futura sobre el modelo de eventos y auditoría existente.
- **Entorno Node en Windows**: El motor local utiliza el módulo nativo `node:sqlite` (Node 22+), emitiendo únicamente el aviso `ExperimentalWarning: SQLite is an experimental feature`.

---

## 5. Resultados de verificación

| Verificación | Comando | Resultado esperado |
| --- | --- | --- |
| Chequeo de tipos TypeScript | `npm run lint` | `tsc --noEmit` sin errores (exit `0`) |
| Build de producción | `npm run build` | Bundle Vite en `dist/` sin errores (exit `0`) |
| Suite unitaria y concurrencia HTTP | `npm run test:unit` | **13 / 13** pruebas aprobadas (`0` fallos, `0` omitidas) |
| Suite End-to-End Playwright (Chromium) | `npm run test:e2e` | **6 / 6** escenarios aprobados (`0` fallos, `0` omitidos) |
