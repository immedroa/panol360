# Guía de Despliegue en Línea — EL PAÑOL 360

El repositorio incluye toda la configuración lista para desplegar **EL PAÑOL 360** en línea bajo dos arquitecturas según tu preferencia:

---

## Opción 1 (Recomendada para demo académica rápida): Contenedor Full-Stack (Render / Railway / VPS)

Sirve el frontend compilado (`dist/`), la API Express (`/api/*`) y la base SQLite WAL persistente desde un único contenedor Docker ([Dockerfile](../Dockerfile)).

### Archivos incluidos
- [`Dockerfile`](../Dockerfile) y [`.dockerignore`](../.dockerignore): imagen `node:24-slim` con compilación `npm run build`, `HEALTHCHECK` en `/api/health` y arranque `npm run start`.
- [`render.yaml`](../render.yaml): blueprint listo para **Render** con disco persistente montado en `/var/data` (`SQLITE_DB_PATH=/var/data/el-panol-360.db`) y `SESSION_SECRET` autogenerado.

### Pasos en Render (desde GitHub)
1. Sube este repositorio a GitHub (`main`).
2. En el panel de Render elige **New → Blueprint** (o **Web Service → Docker** conectado al repo).
3. Configura las variables de entorno:
   - `PORT=3000`
   - `SERVE_STATIC=true`
   - `SQLITE_DB_PATH=/var/data/el-panol-360.db` (con volumen/disco persistente para conservar datos entre reinicios)
   - `SESSION_SECRET=<secreto-aleatorio-de-al-menos-32-caracteres>`
   - **Para demo académica con usuarios de prueba visibles**: `APP_ENV=staging`, `VITE_APP_ENV=staging`, `ENABLE_DEMO_SEED=true`.
   - **Para entorno productivo sin cuentas demo**: `APP_ENV=production`, `VITE_APP_ENV=production`, `ENABLE_DEMO_SEED=false`.
4. Verifica el despliegue entrando a `https://<tu-app>.onrender.com/api/health`.

> [!NOTE]
> `server/app.ts` configura `trust proxy = 1` y `server/auth.ts` emite/limpia cookies `HttpOnly; SameSite=Lax` (con atributo `Secure` automático cuando `APP_ENV=production` y `COOKIE_SECURE !== 'false'`).

---

## Opción 2 (Arquitectura Serverless / Cloud): Vercel + Supabase Cloud

Separa el frontend estático (React + Vite) del backend PostgreSQL gestionado con Supabase Auth, RLS y funciones RPC transaccionales.

### Archivos incluidos
- [`vercel.json`](../vercel.json): configura `npm run build`, `dist/` y *rewrites* SPA (`/(.*) -> /index.html`).
- [`supabase/migrations/`](../supabase/migrations/):
  1. `202611290001_core_schema_and_constraints.sql`
  2. `202611290002_rls_and_security.sql`
  3. `202611290003_transactional_rpcs.sql`
- [`supabase/seed.sql`](../supabase/seed.sql): catálogo, clientes y pedidos históricos iniciales.

### Pasos
1. Crea un proyecto nuevo en **Supabase** y en **SQL Editor → New Query** ejecuta [`supabase/bootstrap_all_in_one.sql`](../supabase/bootstrap_all_in_one.sql) (incluye en un solo bloque las 3 migraciones, los datos demo y los 5 usuarios en `auth.users` / `profiles`), o aplica por separado las 3 migraciones + [`supabase/seed.sql`](../supabase/seed.sql).
2. En **Vercel → Settings → Environment Variables**, define las variables públicas del cliente y pulsa **Redeploy**:
   - `VITE_DATA_PROVIDER=supabase`
   - `VITE_APP_ENV=production` (o `staging` si deseas conservar demo)
   - `VITE_SUPABASE_URL=https://<tu-proyecto>.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY=<tu-clave-publica-anon-o-publishable>`

> [!CAUTION]
> Nunca configures `SUPABASE_SERVICE_ROLE_KEY` ni credenciales administrativas en Vercel ni en variables con prefijo `VITE_`.
