# Auditoría Técnica del Repositorio — EL PAÑOL 360

**Fecha de auditoría:** 29/11/2026 (`America/Lima`)  
**Commit base auditado:** `2c763bf` (rama `main`, prototipo académico inicial)  
**Rama de remediación:** `feat/engineering-handoff`

---

## 1. Resumen Ejecutivo

El repositorio recibido corresponde a la primera iteración visual y funcional (prototipo académico) de **EL PAÑOL 360**, una aplicación web React + TypeScript + Tailwind CSS v4 para **El Pañol Herramientas** que conecta el Backoffice empresarial (9 módulos) con un Portal B2B para clientes.

La interfaz visual, la paleta corporativa (`#14283F`, `#F97316`, `#C2410C`), las primitivas UI reutilizables y la navegación multipantalla están bien estructuradas y deben conservarse. Sin embargo, el proyecto opera actualmente como un prototipo **100% cliente sobre `localStorage`** sin base de datos transaccional, sin migraciones reales, sin autenticación, sin políticas RLS ejecutables, sin control de concurrencia ni auditoría, y con series mensuales de analítica hardcoded.

---

## 2. Hallazgos por Dimensión

### 2.1 Estructura del repositorio
- **Estado actual:** Solo existe frontend en `src/` (`components/`, `context/`, `domain/`, `pages/`, `services/`, `types/`, `lib/`, `assets/images/`).
- **Brechas:**
  - No existe directorio `supabase/` (`migrations/`, `seed.sql`, `config.toml`).
  - No existe capa `server/` para lógica transaccional local ejecutable, autenticación y endpoints autorizados.
  - No existe suite E2E (`e2e/`, `playwright.config.ts`) ni pruebas de concurrencia.
  - No existe documentación técnica (`docs/`).

### 2.2 Dependencias y scripts (`package.json`)
- **Hallazgos críticos detectados al ejecutar el baseline:**
  1. **`ERESOLVE` en `npm install`:** `package.json` declara `"esbuild": "^0.25.0"` en `devDependencies` mientras `"vite": "^8.3.0"` resuelve a `vite@8.4.0`, cuyo `peerOptional` exige `esbuild@"^0.27.0 || ^0.28.0"`. `npm install` falla sin `--legacy-peer-deps`.
  2. **Falla en `npm run build` (`vite build`):** El build de producción falla porque `recharts@3.11.3` importa `react-is` (`node_modules/recharts/es6/util/ReactUtils.js`), dependencia ausente en el proyecto; combinado con `@tailwindcss/vite` en `vite@8.4.0` provoca salida anómala (`BUILD_EXIT=-1073740791`).
  3. **Dependencias faltantes:** No están instalados `@supabase/supabase-js` ni `@playwright/test`.
  4. **Dependencias no utilizadas:** `@google/genai` y `motion` figuran en `dependencies` sin uso en `src/` (no representan riesgo inmediato, pero deben vigilarse).
  5. **Script `clean` no portable en Windows:** `"clean": "rm -rf dist server.js"` falla en `cmd.exe` / PowerShell estándar.
  6. **`bun.lock` coexistiendo con npm:** El entorno ejecuta Node.js `v24.12.0` + npm `11.6.2`; `bun` no está instalado.

### 2.3 Arquitectura de componentes
- **Fortalezas a preservar:**
  - Separación clara entre primitivas (`src/components/ui/*`), shell (`src/components/layout/BackofficeLayout.tsx`) y vistas (`src/pages/*.tsx`).
  - Cálculos puros desacoplados en `src/domain/calculations.ts`.
  - Uso consistente de `tabular-nums`, moneda `PEN`, fechas peruanas y diseño limpio sin saturación visual.
- **Debilidad puntual:** `B2BPortalPage.tsx` y `AppDataContext.tsx` acoplan la sesión del cliente B2B a una constante fija (`B2B_ACTIVE_CLIENT_ID = 'cli-01'`) y no muestran historial de movimientos ni ajustes autorizados en `InventoryPage.tsx`.

### 2.4 Gestión de estado (`src/context/AppDataContext.tsx`)
- Toda la mutación de estado ocurre en memoria de React (`useState`) y se persiste asincrónicamente como un único blob JSON en `window.localStorage` (`el_panol_360_demo_dataset_v2`).
- **Riesgos:**
  - Sin atomicidad ni bloqueo: dos pestañas o clics rápidos sobrescriben el JSON completo (*lost update*).
  - `advanceOrderStatus` cambia el estado del pedido en el cliente sin validar transiciones válidas, sin verificar stock disponible al confirmar, sin incrementar/liberar `reservedStock`, y sin descontar `physicalStock` al despachar.
  - `convertQuoteToOrder` puede ser invocado repetidamente si hay doble clic rápido sin bloqueo transaccional en backend.

### 2.5 Integración con Supabase
- Solo existe `src/services/supabaseSchema.ts` con la función informativa `getSupabaseReadinessStatus()` y un string estático `SUPABASE_SQL_BLUEPRINT`.
- `src/services/repository.ts` implementa únicamente `LocalDemoRepository` sobre `localStorage`. No existe `@supabase/supabase-js` ni `SupabaseRepository`.
- **Nota de entorno:** Se identificó el proyecto Supabase remoto `uckyxsvfpemelrrelkaz` (`dev3pack`), perteneciente a otra aplicación ajena a EL PAÑOL 360. No debe modificarse sin autorización explícita.

### 2.6 Migraciones existentes
- **Ninguna.** No existe carpeta `supabase/migrations/` ni historial versionado de esquema, constraints, triggers o funciones.

### 2.7 Autenticación
- **Inexistente.** El usuario entra directamente al Backoffice como `"Dirección Operativa / Rol Demo"` sin verificación de credenciales, sin tokens/sesiones y sin cierre de sesión.
- El Portal B2B asume siempre al cliente `cli-01` (`Constructora Andina del Sur S.A.C.`).

### 2.8 Políticas RLS
- En el string de referencia `SUPABASE_SQL_BLUEPRINT`:
  - Faltan políticas en `clients`, `products`, `quotes`, `quote_items`, `order_items`, `order_timeline_events`, `crm_opportunities`, `import_shipments`, `profiles`, `inventory_movements` y `audit_logs`.
  - La única política de ejemplo en `orders` usa `exists (select 1 from public.profiles ...)` sin especificar `TO authenticated`, sin políticas `INSERT`/`UPDATE`/`DELETE`, sin `WITH CHECK`, y sin protección para impedir que un usuario modifique su propio `role` o `client_id` en `profiles`.

### 2.9 Datos hardcoded o mocks
- `src/services/mockSeedData.ts` contiene `monthlyMetrics` hardcoded (Jun 26 – Nov 26) que alimentan `DashboardPage.tsx` y `ReportsPage.tsx`.
- **Consecuencia:** Crear nuevos pedidos, confirmarlos, entregarlos o cancelarlos **no actualiza** las ventas mensuales, el crecimiento ni los gráficos de evolución en Dashboard/BI.
- El seed de demostración se empaqueta directamente dentro del bundle cliente sin separación estricta por entorno (`production` vs `demo`).

### 2.10 Resultados de compilación y pruebas en el baseline (`2c763bf`)
Ejecutado antes de cualquier modificación de código:

| Verificación | Comando | Resultado Baseline | Detalle |
| --- | --- | --- | --- |
| Instalación npm | `npm install` | **FALLÓ (`ERESOLVE`)** | Conflicto `esbuild@^0.25.0` vs `vite@8.4.0`; requirió `--legacy-peer-deps`. |
| TypeScript | `npm run lint` (`tsc --noEmit`) | **PASÓ (exit 0)** | 0 errores de tipado en baseline. |
| Build producción | `npm run build` (`vite build`) | **FALLÓ (`exit -1073740791`)** | Rolldown falla al resolver `"react-is"` desde `recharts`. |
| Pruebas unitarias | `npx tsx --test src/domain/calculations.test.ts` | **PASÓ (5/5)** | Cobertura parcial (solo helpers puros básicos). |
| Pruebas E2E | — | **INEXISTENTE** | Sin Playwright configurado ni pruebas E2E. |

### 2.11 Formularios y validaciones
- Validación exclusivamente en cliente (`InventoryPage`, `ClientsPage`, `CrmPage`, `QuotesPage`, `ImportsPage`).
- Sin verificación en servidor para RUC duplicado, SKU duplicado, cantidades negativas/cero, descuentos fuera de rango o stock insuficiente.
- No existe formulario autorizado para ajustes de inventario con motivo y clave de idempotencia.

### 2.12 Riesgos de seguridad
1. **[CRÍTICO] Ausencia de autenticación y control de acceso (RBAC):** Cualquier visitante accede al backoffice completo, importaciones, CRM y datos de todos los clientes.
2. **[CRÍTICO] Sin aislamiento multi-tenant B2B (IDOR):** Un cliente B2B podría cambiar a otro `clientId` o consultar pedidos/cotizaciones de otras empresas.
3. **[ALTO] Lógica crítica en el cliente:** Cambios de estado de pedidos, conversión de cotizaciones y cálculo de totales se confían al navegador.
4. **[ALTO] Riesgo de corrupción de inventario:** Sin restricciones `CHECK (reserved_stock <= physical_stock)` ni bloqueo transaccional, confirmaciones concurrentes pueden sobre-vender o generar stock negativo.
5. **[MEDIO] Exposición de datos demo en producción:** No hay separación mediante variable de entorno para deshabilitar credenciales demo y reset de datos en producción.

### 2.13 Deuda técnica
- Ausencia de auditoría persistente (`audit_logs`) e historial de movimientos de inventario (`inventory_movements`).
- Falta de enlace formal entre solicitudes B2B -> Oportunidades CRM -> Cotizaciones -> Pedidos -> Movimientos de inventario.
- División por cero potencial en métricas cuando un periodo filtrado no tiene ventas previas, entregas o embarques.

---

## 3. Matriz de Prioridades y Plan de Implementación

| Prioridad | Área | Acción de Remediación | Fase |
| --- | --- | --- | --- |
| **P0** | Build / Dependencias | Resolver `esbuild` + instalar `react-is`, `@supabase/supabase-js` y `@playwright/test`; corregir script `clean`. | Phase 1–3 |
| **P0** | Base de datos e integridad | Crear migraciones versionadas SQL en `supabase/migrations/` con constraints (`CHECK`, `UNIQUE`, índice parcial `orders_quote_id_unique_idx`, triggers de transición de estado). | Phase 2 |
| **P0** | Seguridad & RLS | Implementar políticas RLS `TO authenticated` usando `app_metadata` + `profiles` protegidos, `WITH CHECK` y funciones `SECURITY DEFINER` aisladas en esquema `private`. | Phase 2 & 6 |
| **P0** | Motor transaccional | Implementar motor atómico en `server/` (`node:sqlite` + Express) y RPCs SQL equivalentes: reserva al confirmar, liberación al cancelar, descuento físico+reservado al despachar, idempotencia y concurrencia. | Phase 3 |
| **P1** | Auth + CRM/B2B | Login real con cookies `HttpOnly`, separación Backoffice vs `cliente_b2b`, enlace B2B RFQ -> CRM + Cotización + Pedido. | Phase 4 & 6 |
| **P1** | Analytics real | Eliminar `monthlyMetrics` hardcoded; calcular todos los KPIs y gráficos desde registros persistidos con filtros de periodo y manejo seguro de `0`/`null`. | Phase 5 |
| **P1** | Pruebas QA | Ampliar unit tests, añadir prueba de concurrencia real HTTP sobre mismo SKU y crear suite Playwright E2E completa (12+ flujos). | Phase 7 |
| **P2** | Entrega | Documentar arquitectura, fórmulas KPI, guía académica de demo, `.env.example` y `README.md`. | Phase 8 |
