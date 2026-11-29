# Arquitectura Técnica — EL PAÑOL 360

Este documento describe la arquitectura final tras completar las Fases 1–7 de ingeniería para convertir el prototipo **EL PAÑOL 360** en una plataforma transaccional, segura y demostrable.

---

## 1. Arquitectura por capas

```
┌───────────────────────────────────────────────────────────────────────────┐
│                         Frontend (React 19 + TS)                          │
│  src/pages/*  ·  src/components/*  ·  src/context/AppDataContext.tsx      │
├───────────────────────────────────────────────────────────────────────────┤
│                    Lógica de Dominio Pura (Isomórfica)                    │
│  src/domain/calculations.ts  ·  src/domain/analytics.ts                   │
├───────────────────────────────────────────────────────────────────────────┤
│               Abstracción Dual de Repositorio (AppRepository)             │
│  src/services/repository.ts  ·  src/services/repositoryFactory.ts         │
├──────────────────────────────┬────────────────────────────────────────────┤
│    Adaptador API Local       │           Adaptador Supabase               │
│  src/services/apiRepository  │     src/services/supabaseRepository.ts     │
├──────────────────────────────┼────────────────────────────────────────────┤
│   Express + node:sqlite      │    PostgreSQL + RLS + RPCs Transaccionales │
│ server/app.ts · engine.ts    │ supabase/migrations/20261129000{1..3}.sql  │
└──────────────────────────────┴────────────────────────────────────────────┘
```

- **Regla de aislamiento UI/Negocio**: Ninguna pantalla modifica inventarios, estados de pedidos ni cifras de KPI directamente; todas las mutaciones críticas invocan operaciones atómicas en servidor o RPCs PostgreSQL y recargan el estado persistido.

---

## 2. Modelo relacional e integridad de datos

Definido de forma simétrica en PostgreSQL (`supabase/migrations/202611290001_core_schema_and_constraints.sql`) y SQLite (`server/db.ts`):

- **Tablas principales**:
  - `clients`: Empresas B2B con `ruc` único de exactamente 11 dígitos, sector, línea de crédito (`>= 0`) y condición de pago.
  - `profiles` (PostgreSQL) / `users` (SQLite): Identidad operativa con `role IN ('admin','comercial','logistica','cliente_b2b')` y `client_id` obligatorio cuando `role = 'cliente_b2b'`.
  - `products`: Catálogo industrial con `sku` único normalizado en mayúsculas, `unit_price_pen`, `physical_stock >= 0`, `reserved_stock >= 0`, **`CHECK (reserved_stock <= physical_stock)`** y `min_stock >= 0`.
  - `crm_opportunities`: Pipeline comercial de 6 etapas (`Nuevo`, `Contactado`, `Cotizado`, `Negociación`, `Ganado`, `Perdido`) vinculado opcionalmente a `client_id`.
  - `quotes` y `quote_items`: Cabecera y líneas con cálculo de descuentos de línea, descuento global e IGV peruano (18 %). Incluye `source` (`Backoffice` | `Portal B2B`) y `converted_order_id`.
  - `orders`, `order_items` y `order_timeline_events`: Pedidos con `quote_id` único parcial (`orders_quote_id_unique_idx` donde `quote_id IS NOT NULL`) para evitar pedidos duplicados por cotización.
  - `inventory_movements`: Kardex inmutable de movimientos (`Reserva`, `Liberación`, `Despacho`, `Ajuste positivo`, `Ajuste negativo`) con enlace opcional a `order_id`, usuario y motivo.
  - `import_shipments`: Embarques internacionales con costos FOB, flete, seguro, aduanas y logística en USD y cálculo de *landed cost* en PEN.
  - `notifications` y `audit_logs`: Trazabilidad operativa y bitácora de auditoría por acción, entidad, actor y metadata JSON.

### Índices y triggers clave

- Índices en todas las claves foráneas (`client_id`, `opportunity_id`, `quote_id`, `product_id`, `order_id`, `status + created_at`).
- En PostgreSQL:
  - `trg_orders_status_transition` (`enforce_order_status_transition`): bloquea a nivel de motor SQL cualquier transición no permitida en `orders.status`.
  - `trg_profiles_protect_security` (`protect_profile_security_columns`): impide que un usuario autenticado modifique su propio `role`, `client_id` o `is_active`.

---

## 3. Motor transaccional e idempotencia

Implementado en `server/engine.ts` (SQLite `BEGIN IMMEDIATE` + `busy_timeout = 5000`) y en `supabase/migrations/202611290003_transactional_rpcs.sql` (`PL/pgSQL` con bloqueo de filas en orden determinístico `ORDER BY product_id FOR UPDATE`):

| Operación / RPC | Comportamiento transaccional | Efecto en inventario | Idempotencia |
| --- | --- | --- | --- |
| `convertQuoteToOrder` / `convert_quote_to_order` | Convierte cotización `Aceptada` en pedido `Pendiente`, actualiza CRM a `Ganado` y enlaza `converted_order_id`. | Sin cambio (aún no reserva). | Si la cotización ya posee pedido vinculado, retorna el existente sin duplicar. |
| `confirmOrderAndReserve` / `confirm_order_and_reserve` | Valida transición `Pendiente -> Confirmado`, verifica `physical_stock - reserved_stock >= quantity` para todos los ítems ordenados por `product_id`. | Incrementa `reserved_stock` y registra movimiento `Reserva`. | Si el pedido ya está `Confirmado` (o posterior sin cancelación), retorna el estado actual sin volver a reservar. |
| `prepareOrder` / `prepare_order` | Valida transición `Confirmado -> Preparación`. | Sin cambio. | Retorna el pedido si ya está en `Preparación`. |
| `dispatchOrder` / `dispatch_order` | Valida `Preparación -> Despachado`. Verifica `reserved_stock >= qty` y `physical_stock >= qty`. | **Reduce `physical_stock` y `reserved_stock`** y registra movimiento `Despacho`. | Si ya está `Despachado` o `Entregado`, no descuenta nuevamente. |
| `deliverOrder` / `deliver_order` | Valida `Despachado -> Entregado` y registra `actual_delivery_date`. | **No vuelve a descontar inventario.** | Retorna el pedido si ya figura `Entregado`. |
| `cancelOrderAndRelease` / `cancel_order_and_release` | Permite cancelar desde `Pendiente`, `Confirmado` o `Preparación`. | Si estaba `Confirmado` o `Preparación`, **decrementa `reserved_stock`** y registra `Liberación`. | Si ya está `Cancelado`, no libera dos veces; bloquea cancelar `Despachado` o `Entregado`. |
| `adjustInventory` / `adjust_inventory` | Aplica ajuste manual auditado con validación de stock no negativo y `physical_stock >= reserved_stock`. | Ajusta `physical_stock` y registra `Ajuste positivo` / `Ajuste negativo`. | Bloquea delta `0` o negativo por debajo de `reserved_stock`. |
| `submitB2BQuoteRequest` / `submit_b2b_quote_request` | Crea RFQ desde Portal B2B, genera o vincula oportunidad CRM en `Cotizado`, cotización en `Enviada` y notificación en Backoffice. | Sin cambio. | Aislado al `client_id` del usuario B2B autenticado. |

### Máquina de estados de pedidos

```
Pendiente ──► Confirmado ──► Preparación ──► Despachado ──► Entregado
    │             │               │
    └─────────────┴───────────────┴──► Cancelado (libera reserva si había)
```

---

## 4. Seguridad, autenticación y aislamiento multi-tenant

- **No se confía en metadata editable del usuario**:
  - En SQLite/Express: el middleware `createAuthMiddleware` valida la firma HMAC-SHA256 de la cookie `HttpOnly` (`elp360_session`) y consulta el rol y `client_id` vigentes desde la tabla `users` en la base de datos.
  - En Supabase (`202611290002_rls_and_security.sql`): las funciones `private.current_app_role()`, `private.current_client_id()` y `private.has_role()` leen exclusivamente `auth.jwt() -> 'app_metadata'` y/o `public.profiles` (nunca `user_metadata`), con políticas RLS habilitadas para `TO authenticated` y cláusulas `WITH CHECK`.
- **Aislamiento B2B (`cliente_b2b`)**:
  - En Frontend (`App.tsx`): las rutas del backoffice muestran `"Acceso no autorizado"` para `cliente_b2b`.
  - En Servidor (`getScopedDataset` y endpoints `/api/*`): un usuario `cliente_b2b` únicamente recibe y puede operar sobre sus propios `orders`, `quotes`, `notifications` y ficha de `client`; cualquier intento de consultar otro `clientId` o mutar inventario/órdenes ajenas responde `403 Forbidden`.
- **Separación Demo / Producción**:
  - `server/seed.ts` no siembra cuentas ni datos demo cuando `APP_ENV=production` (salvo `ENABLE_DEMO_SEED=true` explícito).
  - `LoginScreen.tsx` oculta las credenciales rápidas demo cuando `VITE_APP_ENV=production`.
  - Ninguna clave privada ni `service_role` se expone en el bundle cliente (`src/`).
