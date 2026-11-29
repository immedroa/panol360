# EL PAÑOL 360 — Plataforma ERP / CRM y Portal B2B Industrial

**EL PAÑOL 360** es la plataforma empresarial integrada para **El Pañol Herramientas** (moneda `PEN`, zona horaria `America/Lima`, formatos peruanos de fecha y validación de RUC SUNAT de 11 dígitos), diseñada para conectar la experiencia **Backoffice empresarial** con el **Portal B2B para clientes** sobre una base transaccional auditable.

---

## Arquitectura dual de datos

La aplicación soporta dos modos de ejecución con el mismo contrato de dominio (`src/services/repository.ts`):

1. **Modo API Transaccional Local (`VITE_DATA_PROVIDER="api"`, por defecto)**
   - **Backend**: Express + TypeScript (`server/`) con **SQLite en modo WAL** (`node:sqlite`), claves foráneas, `CHECK` constraints, índices únicos parciales y transacciones `BEGIN IMMEDIATE`.
   - **Autenticación y sesiones**: Hash de contraseña `scrypt` con sal aleatoria + token HMAC-SHA256 en cookie `HttpOnly; SameSite=Lax` (12 h) y verificación RBAC en cada endpoint.
2. **Modo Supabase PostgreSQL (`VITE_DATA_PROVIDER="supabase"`)**
   - **Esquema versionado**: Migraciones SQL en [`supabase/migrations/`](supabase/migrations/) con esquema relacional completo, políticas Row Level Security (RLS) multi-tenant en `private.*`, triggers de máquina de estados y 8 funciones RPC transaccionales (`FOR UPDATE` en orden determinístico por `product_id`).

---

## Requisitos y puesta en marcha rápida

- **Node.js**: v22+ (probado con Node v24.12.0; usa el módulo nativo `node:sqlite`).
- **Instalación de dependencias**:
  ```bash
  npm install
  ```
- **Configuración de variables de entorno**:
  ```bash
  cp .env.example .env
  ```
- **Levantar entorno de desarrollo (API + Vite HMR en paralelo)**:
  ```bash
  npm run dev
  ```
  - Frontend Vite: `http://localhost:3000` (con proxy `/api` hacia `:3001`)
  - API Express: `http://localhost:3001`

---

## Scripts disponibles

| Script | Descripción |
| --- | --- |
| `npm run dev` | Inicia simultáneamente `server/index.ts` (puerto `3001`) y Vite dev server (puerto `3000`). |
| `npm run dev:server` | Ejecuta únicamente el backend Express + SQLite. |
| `npm run dev:client` | Ejecuta únicamente el cliente Vite. |
| `npm run build` | Compila el bundle de producción en `dist/` mediante [`scripts/build.mjs`](scripts/build.mjs). |
| `npm run start` | Sirve `dist/` y `/api/*` en un solo proceso Express (`SERVE_STATIC=true`). |
| `npm run lint` | Ejecución estricta de tipos TypeScript (`tsc --noEmit`). |
| `npm run test:unit` | Ejecuta 13 pruebas unitarias, analíticas y de concurrencia HTTP con `tsx --test`. |
| `npm run test:e2e` | Ejecuta la suite completa de 6 escenarios End-to-End en Chromium con Playwright. |

---

## Cuentas de demostración (solo entorno no productivo)

> [!IMPORTANT]
> Cuando `APP_ENV=production` y `VITE_APP_ENV=production`, la siembra demo (`server/seed.ts`) se desactiva automáticamente (`ENABLE_DEMO_SEED !== 'true'`) y la interfaz oculta los accesos rápidos de demostración en `LoginScreen`.

| Correo | Contraseña | Rol | Alcance |
| --- | --- | --- | --- |
| `admin@elpanol.demo` | `Admin360!` | `admin` | Backoffice completo + bitácora de auditoría en Configuración. |
| `comercial@elpanol.demo` | `Comercial360!` | `comercial` | Clientes, CRM Kanban, Cotizaciones, Solicitudes B2B, Dashboard. |
| `logistica@elpanol.demo` | `Logistica360!` | `logistica` | Inventario, reservas, despachos, entregas e importaciones. |
| `compras@andinadelsur.demo` | `Cliente360!` | `cliente_b2b` | Portal B2B aislado exclusivamente a **Constructora Andina del Sur S.A.C.** (`cli-01`). |
| `compras@cordilleraalta.demo` | `Cliente360!` | `cliente_b2b` | Portal B2B aislado exclusivamente a **Minera Cordillera Alta S.A.** (`cli-02`). |

---

## Migraciones Supabase

Para desplegar sobre un proyecto Supabase propio e independiente:

1. Configura `VITE_DATA_PROVIDER="supabase"`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en tu `.env`.
2. Aplica las migraciones en orden estricto mediante Supabase CLI:
   - [`202611290001_core_schema_and_constraints.sql`](supabase/migrations/202611290001_core_schema_and_constraints.sql)
   - [`202611290002_rls_and_security.sql`](supabase/migrations/202611290002_rls_and_security.sql)
   - [`202611290003_transactional_rpcs.sql`](supabase/migrations/202611290003_transactional_rpcs.sql)
3. Opcionalmente, en entorno de desarrollo/academia, ejecuta [`supabase/seed.sql`](supabase/seed.sql).

> [!CAUTION]
> **Nunca** incluyas `service_role` ni secretos privados en variables con prefijo `VITE_` ni en el código fuente del navegador.

---

## Documentación técnica y entrega

- [docs/AUDIT.md](docs/AUDIT.md) — Auditoría inicial del repositorio y hallazgos arquitectónicos (Fase 1).
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Arquitectura, modelo relacional, máquina de estados, idempotencia y seguridad RLS/RBAC.
- [docs/ANALYTICS.md](docs/ANALYTICS.md) — Diccionario completo de KPIs, fórmulas persistidas, fuentes, filtros de periodo y metas.
- [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md) — Guion paso a paso para sustentación académica, checklist de capacidades y resultados de pruebas.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Guía de despliegue en línea (Docker / Render Full-Stack y Vercel + Supabase Cloud).
