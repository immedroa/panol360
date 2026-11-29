-- ==============================================================================
-- EL PAÑOL 360 — Bootstrap completo todo-en-uno para Supabase Cloud (SQL Editor)
-- Incluye: Migraciones 0001 + 0002 + 0003 + Seed demo + 5 Usuarios Supabase Auth
-- ==============================================================================
-- EL PAÑOL 360 — Migración 0001: Esquema relacional principal, constraints, índices y triggers
-- Zona horaria operativa: America/Lima | Moneda: PEN

create extension if not exists pgcrypto;

-- 1. Empresas clientes B2B
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  ruc char(11) not null,
  business_name text not null,
  trade_name text not null,
  sector text not null,
  city text not null,
  address text not null,
  contact_name text not null,
  contact_role text not null,
  contact_email text not null,
  contact_phone text not null,
  credit_limit_pen numeric(14,2) not null default 0,
  payment_terms text not null default 'Crédito 30 días',
  status text not null default 'Activo',
  created_at timestamptz not null default now(),
  constraint clients_ruc_unique unique (ruc),
  constraint clients_ruc_peru_chk check (ruc ~ '^(10|15|17|20)\d{9}$'),
  constraint clients_credit_nonneg_chk check (credit_limit_pen >= 0),
  constraint clients_sector_chk check (sector in ('Minería','Construcción','Metalmecánica','Energía','Agroindustria')),
  constraint clients_status_chk check (status in ('Activo','En revisión','Inactivo'))
);

-- 2. Perfiles de usuario enlazados a auth.users
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null,
  client_id uuid references public.clients(id) on delete restrict,
  full_name text not null,
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_chk check (role in ('admin','comercial','logistica','cliente_b2b')),
  constraint profiles_b2b_client_chk check (role <> 'cliente_b2b' or client_id is not null)
);

-- 3. Catálogo e inventario de productos industriales
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null,
  name text not null,
  brand text not null,
  category text not null,
  unit_price_pen numeric(12,2) not null,
  physical_stock integer not null default 0,
  reserved_stock integer not null default 0,
  available_stock integer generated always as (physical_stock - reserved_stock) stored,
  min_stock integer not null default 0,
  warehouse text not null,
  unit_of_measure text not null default 'Unidad',
  lead_time_days integer not null default 2,
  image_url text,
  image_crop_zoom boolean not null default false,
  technical_summary text not null default '',
  specs jsonb not null default '{}'::jsonb,
  featured_b2b boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_sku_unique unique (sku),
  constraint products_sku_format_chk check (sku = upper(btrim(sku)) and length(btrim(sku)) >= 3),
  constraint products_price_pos_chk check (unit_price_pen > 0),
  constraint products_physical_nonneg_chk check (physical_stock >= 0),
  constraint products_reserved_nonneg_chk check (reserved_stock >= 0),
  constraint products_reserved_lte_physical_chk check (reserved_stock <= physical_stock),
  constraint products_min_stock_nonneg_chk check (min_stock >= 0),
  constraint products_lead_time_nonneg_chk check (lead_time_days >= 0),
  constraint products_warehouse_chk check (warehouse in ('Lima Ate Central','Callao Logístico','Arequipa Sur')),
  constraint products_category_chk check (category in (
    'Herramientas Eléctricas','Medición y Torque','Soldadura Industrial',
    'Aire Comprimido','Izaje y Carga','Corte y Abrasivos'
  ))
);

-- 4. Oportunidades CRM
create table if not exists public.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  title text not null,
  client_id uuid not null references public.clients(id) on delete restrict,
  stage text not null default 'Nuevo',
  estimated_value_pen numeric(14,2) not null default 0,
  probability integer not null default 20,
  owner_name text not null,
  expected_close_date date not null,
  source text not null default 'Ejecutivo Comercial',
  notes text not null default '',
  quote_id uuid,
  order_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint crm_opportunities_code_unique unique (code),
  constraint crm_opportunities_stage_chk check (stage in ('Nuevo','Contactado','Cotizado','Negociación','Ganado','Perdido')),
  constraint crm_opportunities_val_nonneg_chk check (estimated_value_pen >= 0),
  constraint crm_opportunities_prob_chk check (probability between 0 and 100),
  constraint crm_opportunities_source_chk check (source in ('Ejecutivo Comercial','Portal B2B','Licitación Privada','Referido Industrial'))
);

-- 5. Cotizaciones comerciales y solicitudes RFQ B2B
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  client_id uuid not null references public.clients(id) on delete restrict,
  opportunity_id uuid references public.crm_opportunities(id) on delete set null,
  created_at date not null default (now() at time zone 'America/Lima')::date,
  valid_until date not null,
  status text not null default 'Borrador',
  global_discount_percent numeric(5,2) not null default 0,
  tax_rate numeric(4,2) not null default 0.18,
  notes text not null default '',
  source text not null default 'Backoffice',
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint quotes_code_unique unique (code),
  constraint quotes_status_chk check (status in ('Borrador','Enviada','Aceptada','Rechazada','Vencida')),
  constraint quotes_global_disc_chk check (global_discount_percent between 0 and 50),
  constraint quotes_tax_rate_chk check (tax_rate between 0 and 0.5),
  constraint quotes_source_chk check (source in ('Backoffice','Portal B2B'))
);

create table if not exists public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  sku text not null,
  product_name text not null,
  quantity integer not null,
  unit_price_pen numeric(12,2) not null,
  discount_percent numeric(5,2) not null default 0,
  constraint quote_items_unique_product unique (quote_id, product_id),
  constraint quote_items_qty_pos_chk check (quantity > 0),
  constraint quote_items_price_nonneg_chk check (unit_price_pen >= 0),
  constraint quote_items_disc_chk check (discount_percent between 0 and 50)
);

-- 6. Pedidos y líneas
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  client_id uuid not null references public.clients(id) on delete restrict,
  quote_id uuid references public.quotes(id) on delete restrict,
  quote_code text,
  opportunity_id uuid references public.crm_opportunities(id) on delete set null,
  created_at date not null default (now() at time zone 'America/Lima')::date,
  promised_date date not null,
  actual_delivery_date date,
  status text not null default 'Pendiente',
  warehouse text not null default 'Lima Ate Central',
  shipping_address text not null,
  subtotal_pen numeric(14,2) not null default 0,
  discount_pen numeric(14,2) not null default 0,
  tax_pen numeric(14,2) not null default 0,
  total_pen numeric(14,2) not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint orders_code_unique unique (code),
  constraint orders_status_chk check (status in ('Pendiente','Confirmado','Preparación','Despachado','Entregado','Cancelado')),
  constraint orders_warehouse_chk check (warehouse in ('Lima Ate Central','Callao Logístico','Arequipa Sur')),
  constraint orders_amounts_nonneg_chk check (subtotal_pen >= 0 and discount_pen >= 0 and tax_pen >= 0 and total_pen >= 0)
);

-- Evita pedidos duplicados a partir de la misma cotización
create unique index if not exists orders_quote_id_unique_idx
  on public.orders (quote_id) where quote_id is not null;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  sku text not null,
  product_name text not null,
  quantity integer not null,
  unit_price_pen numeric(12,2) not null,
  discount_percent numeric(5,2) not null default 0,
  constraint order_items_unique_product unique (order_id, product_id),
  constraint order_items_qty_pos_chk check (quantity > 0),
  constraint order_items_price_nonneg_chk check (unit_price_pen >= 0),
  constraint order_items_disc_chk check (discount_percent between 0 and 50)
);

create table if not exists public.order_timeline_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  timestamp timestamptz not null default now(),
  actor text not null,
  note text not null,
  constraint order_timeline_status_chk check (status in ('Pendiente','Confirmado','Preparación','Despachado','Entregado','Cancelado'))
);

-- 7. Kardex / Movimientos de inventario auditados
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  order_id uuid references public.orders(id) on delete set null,
  movement_type text not null,
  quantity integer not null,
  physical_before integer not null,
  physical_after integer not null,
  reserved_before integer not null,
  reserved_after integer not null,
  reason text not null,
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  constraint inv_mov_type_chk check (movement_type in ('RESERVA','LIBERACION','DESPACHO','AJUSTE_POSITIVO','AJUSTE_NEGATIVO')),
  constraint inv_mov_qty_pos_chk check (quantity > 0),
  constraint inv_mov_balances_chk check (
    physical_before >= 0 and physical_after >= 0 and
    reserved_before >= 0 and reserved_after >= 0 and
    reserved_after <= physical_after
  )
);

-- 8. Embarques de importación
create table if not exists public.import_shipments (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  supplier_name text not null,
  origin_country text not null,
  incoterm text not null default 'FOB',
  destination_port text not null default 'Puerto del Callao',
  exchange_rate_pen numeric(8,4) not null,
  fob_usd numeric(14,2) not null,
  freight_usd numeric(12,2) not null default 0,
  insurance_usd numeric(12,2) not null default 0,
  customs_usd numeric(12,2) not null default 0,
  other_logistics_usd numeric(12,2) not null default 0,
  status text not null default 'En tránsito',
  eta_date date not null,
  arrival_date date,
  item_summary text not null,
  created_at timestamptz not null default now(),
  constraint import_shipments_code_unique unique (code),
  constraint import_shipments_incoterm_chk check (incoterm in ('FOB','CIF','EXW')),
  constraint import_shipments_status_chk check (status in ('En tránsito','En aduana','Nacionalizado','En almacén')),
  constraint import_shipments_amounts_chk check (
    exchange_rate_pen > 0 and fob_usd > 0 and
    freight_usd >= 0 and insurance_usd >= 0 and
    customs_usd >= 0 and other_logistics_usd >= 0
  )
);

-- 9. Auditoría y notificaciones
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  entity_type text not null,
  entity_id text not null,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text not null,
  actor_email text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  target_route text not null,
  read boolean not null default false,
  client_id uuid references public.clients(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Referencias cruzadas diferidas en crm_opportunities
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'crm_opp_quote_fkey') then
    alter table public.crm_opportunities
      add constraint crm_opp_quote_fkey foreign key (quote_id) references public.quotes(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'crm_opp_order_fkey') then
    alter table public.crm_opportunities
      add constraint crm_opp_order_fkey foreign key (order_id) references public.orders(id) on delete set null;
  end if;
end $$;

-- Índices sobre claves foráneas y columnas de filtro / RLS
create index if not exists profiles_client_id_idx on public.profiles (client_id);
create index if not exists crm_opportunities_client_id_idx on public.crm_opportunities (client_id);
create index if not exists crm_opportunities_stage_idx on public.crm_opportunities (stage);
create index if not exists quotes_client_id_idx on public.quotes (client_id);
create index if not exists quotes_opportunity_id_idx on public.quotes (opportunity_id);
create index if not exists quotes_status_idx on public.quotes (status);
create index if not exists quote_items_quote_id_idx on public.quote_items (quote_id);
create index if not exists quote_items_product_id_idx on public.quote_items (product_id);
create index if not exists orders_client_id_idx on public.orders (client_id);
create index if not exists orders_status_created_idx on public.orders (status, created_at desc);
create index if not exists orders_opportunity_id_idx on public.orders (opportunity_id);
create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists order_items_product_id_idx on public.order_items (product_id);
create index if not exists order_timeline_order_id_idx on public.order_timeline_events (order_id, timestamp);
create index if not exists inventory_movements_product_id_idx on public.inventory_movements (product_id, created_at desc);
create index if not exists inventory_movements_order_id_idx on public.inventory_movements (order_id);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, created_at desc);
create index if not exists notifications_client_id_idx on public.notifications (client_id, created_at desc);

-- Trigger: validación estricta de transiciones de estado en pedidos
create or replace function public.enforce_order_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  if old.status = 'Pendiente' and new.status in ('Confirmado', 'Cancelado') then
    return new;
  elsif old.status = 'Confirmado' and new.status in ('Preparación', 'Cancelado') then
    return new;
  elsif old.status = 'Preparación' and new.status in ('Despachado', 'Cancelado') then
    return new;
  elsif old.status = 'Despachado' and new.status = 'Entregado' then
    return new;
  end if;

  raise exception 'Transición de estado inválida en pedido %: % -> %', old.code, old.status, new.status
    using errcode = 'check_violation';
end;
$$;

drop trigger if exists trg_orders_status_transition on public.orders;
create trigger trg_orders_status_transition
  before update of status on public.orders
  for each row
  execute function public.enforce_order_status_transition();

-- Trigger: impide que usuarios autenticados alteren su propio rol o client_id en profiles
create or replace function public.protect_profile_security_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and current_user in ('authenticated', 'anon') then
    if new.role is distinct from old.role or new.client_id is distinct from old.client_id then
      raise exception 'No está permitido modificar role o client_id del perfil desde el cliente'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_protect_security on public.profiles;
create trigger trg_profiles_protect_security
  before update on public.profiles
  for each row
  execute function public.protect_profile_security_columns();


-- EL PAÑOL 360 — Migración 0002: Seguridad, esquema privado y políticas RLS
-- Regla clave: nunca usar user_metadata ni auth.role(); usar TO authenticated + app_metadata / profiles protegidos

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- Resuelve el rol confiable desde app_metadata del JWT o la tabla protegida profiles
create or replace function private.current_app_role()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_claim_role text;
  v_profile_role text;
begin
  if v_uid is null then
    return null;
  end if;

  v_claim_role := nullif(auth.jwt() -> 'app_metadata' ->> 'role', '');
  if v_claim_role in ('admin','comercial','logistica','cliente_b2b') then
    return v_claim_role;
  end if;

  select p.role into v_profile_role
  from public.profiles p
  where p.id = v_uid;

  return v_profile_role;
end;
$$;

create or replace function private.current_client_id()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_claim_client text;
  v_profile_client uuid;
begin
  if v_uid is null then
    return null;
  end if;

  v_claim_client := nullif(auth.jwt() -> 'app_metadata' ->> 'client_id', '');
  if v_claim_client is not null then
    return v_claim_client::uuid;
  end if;

  select p.client_id into v_profile_client
  from public.profiles p
  where p.id = v_uid;

  return v_profile_client;
end;
$$;

create or replace function private.has_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and (select private.current_app_role()) = any(allowed_roles);
$$;

revoke execute on function private.current_app_role() from public, anon;
grant execute on function private.current_app_role() to authenticated, service_role;
revoke execute on function private.current_client_id() from public, anon;
grant execute on function private.current_client_id() to authenticated, service_role;
revoke execute on function private.has_role(text[]) from public, anon;
grant execute on function private.has_role(text[]) to authenticated, service_role;

grant usage on schema public to authenticated;
grant select, insert, update on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Habilitar RLS en todas las tablas expuestas en public
alter table public.clients enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.crm_opportunities enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_timeline_events enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.import_shipments enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;

-- PROFILES
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.has_role(array['admin'])));

drop policy if exists profiles_update_own_non_privileged on public.profiles;
create policy profiles_update_own_non_privileged on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select private.has_role(array['admin'])))
  with check (id = (select auth.uid()) or (select private.has_role(array['admin'])));

-- CLIENTS
drop policy if exists clients_select_policy on public.clients;
create policy clients_select_policy on public.clients
  for select to authenticated
  using (
    (select private.has_role(array['admin','comercial','logistica']))
    or ((select private.current_app_role()) = 'cliente_b2b' and id = (select private.current_client_id()))
  );

drop policy if exists clients_insert_policy on public.clients;
create policy clients_insert_policy on public.clients
  for insert to authenticated
  with check ((select private.has_role(array['admin','comercial'])));

drop policy if exists clients_update_policy on public.clients;
create policy clients_update_policy on public.clients
  for update to authenticated
  using ((select private.has_role(array['admin','comercial'])))
  with check ((select private.has_role(array['admin','comercial'])));

-- PRODUCTS (Catálogo legible por autenticados; alta/edición solo admin/logistica; stock vía RPC)
drop policy if exists products_select_authenticated on public.products;
create policy products_select_authenticated on public.products
  for select to authenticated
  using (true);

drop policy if exists products_insert_backoffice on public.products;
create policy products_insert_backoffice on public.products
  for insert to authenticated
  with check ((select private.has_role(array['admin','logistica'])));

drop policy if exists products_update_backoffice on public.products;
create policy products_update_backoffice on public.products
  for update to authenticated
  using ((select private.has_role(array['admin','logistica'])))
  with check ((select private.has_role(array['admin','logistica'])));

-- CRM OPPORTUNITIES (Exclusivo backoffice)
drop policy if exists crm_select_backoffice on public.crm_opportunities;
create policy crm_select_backoffice on public.crm_opportunities
  for select to authenticated
  using ((select private.has_role(array['admin','comercial','logistica'])));

drop policy if exists crm_insert_backoffice on public.crm_opportunities;
create policy crm_insert_backoffice on public.crm_opportunities
  for insert to authenticated
  with check ((select private.has_role(array['admin','comercial'])));

drop policy if exists crm_update_backoffice on public.crm_opportunities;
create policy crm_update_backoffice on public.crm_opportunities
  for update to authenticated
  using ((select private.has_role(array['admin','comercial'])))
  with check ((select private.has_role(array['admin','comercial'])));

-- QUOTES & QUOTE ITEMS
drop policy if exists quotes_select_policy on public.quotes;
create policy quotes_select_policy on public.quotes
  for select to authenticated
  using (
    (select private.has_role(array['admin','comercial','logistica']))
    or ((select private.current_app_role()) = 'cliente_b2b' and client_id = (select private.current_client_id()))
  );

drop policy if exists quotes_insert_backoffice on public.quotes;
create policy quotes_insert_backoffice on public.quotes
  for insert to authenticated
  with check ((select private.has_role(array['admin','comercial'])));

drop policy if exists quotes_update_backoffice on public.quotes;
create policy quotes_update_backoffice on public.quotes
  for update to authenticated
  using ((select private.has_role(array['admin','comercial'])))
  with check ((select private.has_role(array['admin','comercial'])));

drop policy if exists quote_items_select_policy on public.quote_items;
create policy quote_items_select_policy on public.quote_items
  for select to authenticated
  using (
    exists (
      select 1 from public.quotes q
      where q.id = quote_items.quote_id
      and (
        (select private.has_role(array['admin','comercial','logistica']))
        or ((select private.current_app_role()) = 'cliente_b2b' and q.client_id = (select private.current_client_id()))
      )
    )
  );

drop policy if exists quote_items_write_backoffice on public.quote_items;
create policy quote_items_write_backoffice on public.quote_items
  for all to authenticated
  using ((select private.has_role(array['admin','comercial'])))
  with check ((select private.has_role(array['admin','comercial'])));

-- ORDERS, ORDER ITEMS & TIMELINE (Escritura crítica exclusivamente mediante RPCs)
drop policy if exists orders_select_policy on public.orders;
create policy orders_select_policy on public.orders
  for select to authenticated
  using (
    (select private.has_role(array['admin','comercial','logistica']))
    or ((select private.current_app_role()) = 'cliente_b2b' and client_id = (select private.current_client_id()))
  );

drop policy if exists order_items_select_policy on public.order_items;
create policy order_items_select_policy on public.order_items
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
      and (
        (select private.has_role(array['admin','comercial','logistica']))
        or ((select private.current_app_role()) = 'cliente_b2b' and o.client_id = (select private.current_client_id()))
      )
    )
  );

drop policy if exists order_timeline_select_policy on public.order_timeline_events;
create policy order_timeline_select_policy on public.order_timeline_events
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_timeline_events.order_id
      and (
        (select private.has_role(array['admin','comercial','logistica']))
        or ((select private.current_app_role()) = 'cliente_b2b' and o.client_id = (select private.current_client_id()))
      )
    )
  );

-- INVENTORY MOVEMENTS & AUDIT LOGS (Solo lectura backoffice; inserción vía RPCs)
drop policy if exists inventory_movements_select_backoffice on public.inventory_movements;
create policy inventory_movements_select_backoffice on public.inventory_movements
  for select to authenticated
  using ((select private.has_role(array['admin','comercial','logistica'])));

drop policy if exists audit_logs_select_admin on public.audit_logs;
create policy audit_logs_select_admin on public.audit_logs
  for select to authenticated
  using ((select private.has_role(array['admin'])));

-- IMPORT SHIPMENTS
drop policy if exists imports_select_backoffice on public.import_shipments;
create policy imports_select_backoffice on public.import_shipments
  for select to authenticated
  using ((select private.has_role(array['admin','comercial','logistica'])));

drop policy if exists imports_write_ops on public.import_shipments;
create policy imports_write_ops on public.import_shipments
  for insert to authenticated
  with check ((select private.has_role(array['admin','logistica'])));

drop policy if exists imports_update_ops on public.import_shipments;
create policy imports_update_ops on public.import_shipments
  for update to authenticated
  using ((select private.has_role(array['admin','logistica'])))
  with check ((select private.has_role(array['admin','logistica'])));

-- NOTIFICATIONS
drop policy if exists notifications_select_policy on public.notifications;
create policy notifications_select_policy on public.notifications
  for select to authenticated
  using (
    (select private.has_role(array['admin','comercial','logistica']))
    or ((select private.current_app_role()) = 'cliente_b2b' and client_id = (select private.current_client_id()))
  );

drop policy if exists notifications_update_backoffice on public.notifications;
create policy notifications_update_backoffice on public.notifications
  for update to authenticated
  using ((select private.has_role(array['admin','comercial','logistica'])))
  with check ((select private.has_role(array['admin','comercial','logistica'])));

-- Vista de analítica respetando RLS del usuario invocador
create or replace view public.v_monthly_order_sales
with (security_invoker = true) as
select
  to_char(o.created_at, 'YYYY-MM') as month_key,
  count(*)::integer as orders_count,
  coalesce(sum(o.total_pen), 0)::numeric(14,2) as sales_pen,
  count(*) filter (where o.status = 'Entregado' and o.actual_delivery_date is not null)::integer as delivered_count,
  count(*) filter (where o.status = 'Entregado' and o.actual_delivery_date is not null and o.actual_delivery_date <= o.promised_date)::integer as on_time_count
from public.orders o
where o.status <> 'Cancelado'
group by 1
order by 1;


-- EL PAÑOL 360 — Migración 0003: Motor transaccional atómico (RPCs)
-- Todas las funciones verifican auth.uid() y rol autorizado, bloquean filas en orden determinista
-- para evitar deadlocks, garantizan idempotencia y registran trazabilidad + auditoría.

-- 1. Convertir cotización aceptada en pedido (idempotente por orders_quote_id_unique_idx)
create or replace function public.convert_quote_to_order(
  p_quote_id uuid,
  p_promised_date date default null,
  p_warehouse text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.current_app_role();
  v_quote public.quotes%rowtype;
  v_client public.clients%rowtype;
  v_existing_order_id uuid;
  v_new_order_id uuid;
  v_order_code text;
  v_promised date;
  v_warehouse text;
  v_gross numeric(14,2) := 0;
  v_line_disc numeric(14,2) := 0;
  v_net_before_global numeric(14,2) := 0;
  v_global_disc numeric(14,2) := 0;
  v_subtotal numeric(14,2) := 0;
  v_tax numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
begin
  if v_uid is null or v_role not in ('admin', 'comercial') then
    raise exception 'Acceso no autorizado para convertir cotizaciones' using errcode = 'insufficient_privilege';
  end if;

  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found then
    raise exception 'Cotización no encontrada' using errcode = 'no_data_found';
  end if;

  -- Idempotencia: si ya fue convertida, devolver el pedido existente
  select id into v_existing_order_id from public.orders where quote_id = p_quote_id;
  if v_existing_order_id is not null then
    return v_existing_order_id;
  end if;

  if v_quote.status <> 'Aceptada' then
    raise exception 'Solo se pueden convertir cotizaciones en estado Aceptada (actual: %)', v_quote.status
      using errcode = 'check_violation';
  end if;

  select * into v_client from public.clients where id = v_quote.client_id;

  select
    coalesce(sum(qi.quantity * qi.unit_price_pen), 0),
    coalesce(sum(qi.quantity * qi.unit_price_pen * (qi.discount_percent / 100.0)), 0)
  into v_gross, v_line_disc
  from public.quote_items qi
  where qi.quote_id = p_quote_id;

  if v_gross <= 0 then
    raise exception 'La cotización no tiene ítems válidos para generar pedido' using errcode = 'check_violation';
  end if;

  v_net_before_global := round(v_gross - v_line_disc, 2);
  v_global_disc := round(v_net_before_global * (v_quote.global_discount_percent / 100.0), 2);
  v_subtotal := round(v_net_before_global - v_global_disc, 2);
  v_tax := round(v_subtotal * v_quote.tax_rate, 2);
  v_total := round(v_subtotal + v_tax, 2);

  v_promised := coalesce(p_promised_date, ((now() at time zone 'America/Lima')::date + 5));
  v_warehouse := coalesce(p_warehouse, 'Lima Ate Central');
  v_order_code := 'PED-2026-' || lpad(((select count(*) from public.orders) + 200)::text, 3, '0');

  insert into public.orders (
    code, client_id, quote_id, quote_code, opportunity_id,
    created_at, promised_date, status, warehouse, shipping_address,
    subtotal_pen, discount_pen, tax_pen, total_pen, created_by
  )
  values (
    v_order_code, v_quote.client_id, v_quote.id, v_quote.code, v_quote.opportunity_id,
    (now() at time zone 'America/Lima')::date, v_promised, 'Pendiente', v_warehouse, v_client.address,
    v_subtotal, round(v_line_disc + v_global_disc, 2), v_tax, v_total, v_uid
  )
  returning id into v_new_order_id;

  insert into public.order_items (order_id, product_id, sku, product_name, quantity, unit_price_pen, discount_percent)
  select v_new_order_id, qi.product_id, qi.sku, qi.product_name, qi.quantity, qi.unit_price_pen, qi.discount_percent
  from public.quote_items qi
  where qi.quote_id = p_quote_id;

  insert into public.order_timeline_events (order_id, status, actor, note)
  values (
    v_new_order_id,
    'Pendiente',
    'Motor Transaccional EL PAÑOL 360',
    'Pedido generado desde cotización aprobada ' || v_quote.code
  );

  if v_quote.opportunity_id is not null then
    update public.crm_opportunities
    set stage = 'Ganado', probability = 100, order_id = v_new_order_id, updated_at = now()
    where id = v_quote.opportunity_id;
  end if;

  insert into public.audit_logs (action, entity_type, entity_id, actor_id, actor_role, metadata)
  values (
    'CONVERT_QUOTE_TO_ORDER', 'order', v_new_order_id::text, v_uid, v_role,
    jsonb_build_object('quote_id', p_quote_id, 'quote_code', v_quote.code, 'order_code', v_order_code)
  );

  return v_new_order_id;
end;
$$;

-- 2. Confirmar pedido y reservar inventario de manera atómica
create or replace function public.confirm_order_and_reserve(
  p_order_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.current_app_role();
  v_order public.orders%rowtype;
  v_item record;
  v_available integer;
begin
  if v_uid is null or v_role not in ('admin', 'comercial', 'logistica') then
    raise exception 'Acceso no autorizado para confirmar pedidos' using errcode = 'insufficient_privilege';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado' using errcode = 'no_data_found';
  end if;

  -- Idempotencia
  if v_order.status = 'Confirmado' then
    return jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'idempotent', true);
  end if;

  if v_order.status <> 'Pendiente' then
    raise exception 'Solo se puede confirmar un pedido Pendiente (estado actual: %)', v_order.status
      using errcode = 'check_violation';
  end if;

  -- Bloquear todos los productos del pedido en orden determinista (evita deadlocks)
  for v_item in
    select oi.product_id, oi.sku, oi.quantity, p.physical_stock, p.reserved_stock
    from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = p_order_id
    order by oi.product_id
    for update of p
  loop
    v_available := v_item.physical_stock - v_item.reserved_stock;
    if v_available < v_item.quantity then
      raise exception 'Stock insuficiente para SKU %: disponible %, requerido %',
        v_item.sku, v_available, v_item.quantity
        using errcode = 'check_violation';
    end if;
  end loop;

  -- Reservar unidades y registrar movimientos
  for v_item in
    select oi.product_id, oi.quantity, p.physical_stock, p.reserved_stock
    from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = p_order_id
    order by oi.product_id
  loop
    update public.products
    set reserved_stock = reserved_stock + v_item.quantity,
        updated_at = now()
    where id = v_item.product_id;

    insert into public.inventory_movements (
      product_id, order_id, movement_type, quantity,
      physical_before, physical_after, reserved_before, reserved_after,
      reason, actor_id, actor_name, idempotency_key
    )
    values (
      v_item.product_id, p_order_id, 'RESERVA', v_item.quantity,
      v_item.physical_stock, v_item.physical_stock,
      v_item.reserved_stock, v_item.reserved_stock + v_item.quantity,
      'Reserva por confirmación de pedido ' || v_order.code,
      v_uid, v_role,
      'confirm:' || p_order_id::text || ':' || v_item.product_id::text
    )
    on conflict (idempotency_key) do nothing;
  end loop;

  update public.orders
  set status = 'Confirmado', updated_at = now()
  where id = p_order_id;

  insert into public.order_timeline_events (order_id, status, actor, note)
  values (
    p_order_id,
    'Confirmado',
    'Operaciones (' || v_role || ')',
    coalesce(nullif(btrim(p_note), ''), 'Pedido confirmado y stock reservado.')
  );

  insert into public.audit_logs (action, entity_type, entity_id, actor_id, actor_role, metadata)
  values (
    'CONFIRM_ORDER_AND_RESERVE', 'order', p_order_id::text, v_uid, v_role,
    jsonb_build_object('order_code', v_order.code)
  );

  return jsonb_build_object('order_id', p_order_id, 'status', 'Confirmado', 'idempotent', false);
end;
$$;

-- 3. Pasar pedido confirmado a preparación
create or replace function public.prepare_order(
  p_order_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.current_app_role();
  v_order public.orders%rowtype;
begin
  if v_uid is null or v_role not in ('admin', 'logistica') then
    raise exception 'Acceso no autorizado para preparar pedidos' using errcode = 'insufficient_privilege';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado' using errcode = 'no_data_found';
  end if;

  if v_order.status = 'Preparación' then
    return jsonb_build_object('order_id', p_order_id, 'status', 'Preparación', 'idempotent', true);
  end if;

  if v_order.status <> 'Confirmado' then
    raise exception 'Solo se puede preparar un pedido Confirmado (actual: %)', v_order.status
      using errcode = 'check_violation';
  end if;

  update public.orders set status = 'Preparación', updated_at = now() where id = p_order_id;

  insert into public.order_timeline_events (order_id, status, actor, note)
  values (
    p_order_id, 'Preparación', 'Almacén (' || v_role || ')',
    coalesce(nullif(btrim(p_note), ''), 'Picking y embalaje en almacén.')
  );

  insert into public.audit_logs (action, entity_type, entity_id, actor_id, actor_role, metadata)
  values ('PREPARE_ORDER', 'order', p_order_id::text, v_uid, v_role, jsonb_build_object('order_code', v_order.code));

  return jsonb_build_object('order_id', p_order_id, 'status', 'Preparación', 'idempotent', false);
end;
$$;

-- 4. Despachar pedido (descuenta stock físico y reservado de manera atómica)
create or replace function public.dispatch_order(
  p_order_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.current_app_role();
  v_order public.orders%rowtype;
  v_item record;
begin
  if v_uid is null or v_role not in ('admin', 'logistica') then
    raise exception 'Acceso no autorizado para despachar pedidos' using errcode = 'insufficient_privilege';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado' using errcode = 'no_data_found';
  end if;

  if v_order.status = 'Despachado' then
    return jsonb_build_object('order_id', p_order_id, 'status', 'Despachado', 'idempotent', true);
  end if;

  if v_order.status <> 'Preparación' then
    raise exception 'Solo se puede despachar un pedido en Preparación (actual: %)', v_order.status
      using errcode = 'check_violation';
  end if;

  for v_item in
    select oi.product_id, oi.sku, oi.quantity, p.physical_stock, p.reserved_stock
    from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = p_order_id
    order by oi.product_id
    for update of p
  loop
    if v_item.physical_stock < v_item.quantity or v_item.reserved_stock < v_item.quantity then
      raise exception 'Consistencia de stock inválida al despachar SKU %', v_item.sku
        using errcode = 'check_violation';
    end if;

    update public.products
    set physical_stock = physical_stock - v_item.quantity,
        reserved_stock = reserved_stock - v_item.quantity,
        updated_at = now()
    where id = v_item.product_id;

    insert into public.inventory_movements (
      product_id, order_id, movement_type, quantity,
      physical_before, physical_after, reserved_before, reserved_after,
      reason, actor_id, actor_name, idempotency_key
    )
    values (
      v_item.product_id, p_order_id, 'DESPACHO', v_item.quantity,
      v_item.physical_stock, v_item.physical_stock - v_item.quantity,
      v_item.reserved_stock, v_item.reserved_stock - v_item.quantity,
      'Salida física por despacho de pedido ' || v_order.code,
      v_uid, v_role,
      'dispatch:' || p_order_id::text || ':' || v_item.product_id::text
    )
    on conflict (idempotency_key) do nothing;
  end loop;

  update public.orders set status = 'Despachado', updated_at = now() where id = p_order_id;

  insert into public.order_timeline_events (order_id, status, actor, note)
  values (
    p_order_id, 'Despachado', 'Distribución (' || v_role || ')',
    coalesce(nullif(btrim(p_note), ''), 'Pedido despachado y descontado de almacén.')
  );

  insert into public.audit_logs (action, entity_type, entity_id, actor_id, actor_role, metadata)
  values ('DISPATCH_ORDER', 'order', p_order_id::text, v_uid, v_role, jsonb_build_object('order_code', v_order.code));

  return jsonb_build_object('order_id', p_order_id, 'status', 'Despachado', 'idempotent', false);
end;
$$;

-- 5. Confirmar entrega (NO vuelve a descontar inventario)
create or replace function public.deliver_order(
  p_order_id uuid,
  p_delivery_date date default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.current_app_role();
  v_order public.orders%rowtype;
  v_delivery date;
begin
  if v_uid is null or v_role not in ('admin', 'logistica') then
    raise exception 'Acceso no autorizado para confirmar entregas' using errcode = 'insufficient_privilege';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado' using errcode = 'no_data_found';
  end if;

  if v_order.status = 'Entregado' then
    return jsonb_build_object('order_id', p_order_id, 'status', 'Entregado', 'idempotent', true);
  end if;

  if v_order.status <> 'Despachado' then
    raise exception 'Solo se puede entregar un pedido Despachado (actual: %)', v_order.status
      using errcode = 'check_violation';
  end if;

  v_delivery := coalesce(p_delivery_date, (now() at time zone 'America/Lima')::date);

  update public.orders
  set status = 'Entregado',
      actual_delivery_date = v_delivery,
      updated_at = now()
  where id = p_order_id;

  insert into public.order_timeline_events (order_id, status, actor, note)
  values (
    p_order_id, 'Entregado', 'Recepción Cliente (' || v_role || ')',
    coalesce(nullif(btrim(p_note), ''), 'Entrega confirmada en destino.')
  );

  insert into public.audit_logs (action, entity_type, entity_id, actor_id, actor_role, metadata)
  values (
    'DELIVER_ORDER', 'order', p_order_id::text, v_uid, v_role,
    jsonb_build_object('order_code', v_order.code, 'actual_delivery_date', v_delivery)
  );

  return jsonb_build_object('order_id', p_order_id, 'status', 'Entregado', 'idempotent', false);
end;
$$;

-- 6. Cancelar pedido y liberar reservas (si estaba Confirmado o en Preparación)
create or replace function public.cancel_order_and_release(
  p_order_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.current_app_role();
  v_order public.orders%rowtype;
  v_item record;
begin
  if v_uid is null or v_role not in ('admin', 'comercial', 'logistica') then
    raise exception 'Acceso no autorizado para cancelar pedidos' using errcode = 'insufficient_privilege';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado' using errcode = 'no_data_found';
  end if;

  if v_order.status = 'Cancelado' then
    return jsonb_build_object('order_id', p_order_id, 'status', 'Cancelado', 'idempotent', true);
  end if;

  if v_order.status in ('Despachado', 'Entregado') then
    raise exception 'No se puede cancelar un pedido ya despachado o entregado (estado: %)', v_order.status
      using errcode = 'check_violation';
  end if;

  if v_order.status in ('Confirmado', 'Preparación') then
    for v_item in
      select oi.product_id, oi.quantity, p.physical_stock, p.reserved_stock
      from public.order_items oi
      join public.products p on p.id = oi.product_id
      where oi.order_id = p_order_id
      order by oi.product_id
      for update of p
    loop
      update public.products
      set reserved_stock = greatest(0, reserved_stock - v_item.quantity),
          updated_at = now()
      where id = v_item.product_id;

      insert into public.inventory_movements (
        product_id, order_id, movement_type, quantity,
        physical_before, physical_after, reserved_before, reserved_after,
        reason, actor_id, actor_name, idempotency_key
      )
      values (
        v_item.product_id, p_order_id, 'LIBERACION', v_item.quantity,
        v_item.physical_stock, v_item.physical_stock,
        v_item.reserved_stock, greatest(0, v_item.reserved_stock - v_item.quantity),
        'Liberación de reserva por cancelación de pedido ' || v_order.code,
        v_uid, v_role,
        'cancel:' || p_order_id::text || ':' || v_item.product_id::text
      )
      on conflict (idempotency_key) do nothing;
    end loop;
  end if;

  update public.orders set status = 'Cancelado', updated_at = now() where id = p_order_id;

  insert into public.order_timeline_events (order_id, status, actor, note)
  values (
    p_order_id, 'Cancelado', 'Operaciones (' || v_role || ')',
    coalesce(nullif(btrim(p_note), ''), 'Pedido cancelado.')
  );

  insert into public.audit_logs (action, entity_type, entity_id, actor_id, actor_role, metadata)
  values ('CANCEL_ORDER', 'order', p_order_id::text, v_uid, v_role, jsonb_build_object('order_code', v_order.code));

  return jsonb_build_object('order_id', p_order_id, 'status', 'Cancelado', 'idempotent', false);
end;
$$;

-- 7. Ajuste autorizado e idempotente de inventario
create or replace function public.adjust_inventory(
  p_product_id uuid,
  p_delta integer,
  p_reason text,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.current_app_role();
  v_product public.products%rowtype;
  v_existing public.inventory_movements%rowtype;
  v_new_physical integer;
  v_type text;
begin
  if v_uid is null or v_role not in ('admin', 'logistica') then
    raise exception 'Acceso no autorizado para ajustar inventario' using errcode = 'insufficient_privilege';
  end if;

  if p_delta is null or p_delta = 0 then
    raise exception 'La variación de inventario no puede ser cero' using errcode = 'check_violation';
  end if;

  if nullif(btrim(p_reason), '') is null then
    raise exception 'Debe indicar un motivo para el ajuste de inventario' using errcode = 'check_violation';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing from public.inventory_movements where idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'product_id', v_existing.product_id,
        'physical_stock', v_existing.physical_after,
        'reserved_stock', v_existing.reserved_after,
        'idempotent', true
      );
    end if;
  end if;

  select * into v_product from public.products where id = p_product_id for update;
  if not found then
    raise exception 'Producto no encontrado' using errcode = 'no_data_found';
  end if;

  v_new_physical := v_product.physical_stock + p_delta;
  if v_new_physical < 0 then
    raise exception 'El stock físico no puede quedar negativo' using errcode = 'check_violation';
  end if;
  if v_new_physical < v_product.reserved_stock then
    raise exception 'El stock físico (%) no puede ser menor al stock reservado (%)',
      v_new_physical, v_product.reserved_stock
      using errcode = 'check_violation';
  end if;

  v_type := case when p_delta > 0 then 'AJUSTE_POSITIVO' else 'AJUSTE_NEGATIVO' end;

  update public.products
  set physical_stock = v_new_physical, updated_at = now()
  where id = p_product_id;

  insert into public.inventory_movements (
    product_id, movement_type, quantity,
    physical_before, physical_after, reserved_before, reserved_after,
    reason, actor_id, actor_name, idempotency_key
  )
  values (
    p_product_id, v_type, abs(p_delta),
    v_product.physical_stock, v_new_physical,
    v_product.reserved_stock, v_product.reserved_stock,
    btrim(p_reason), v_uid, v_role, p_idempotency_key
  );

  insert into public.audit_logs (action, entity_type, entity_id, actor_id, actor_role, metadata)
  values (
    'ADJUST_INVENTORY', 'product', p_product_id::text, v_uid, v_role,
    jsonb_build_object('sku', v_product.sku, 'delta', p_delta, 'reason', btrim(p_reason))
  );

  return jsonb_build_object(
    'product_id', p_product_id,
    'physical_stock', v_new_physical,
    'reserved_stock', v_product.reserved_stock,
    'idempotent', false
  );
end;
$$;

-- 8. Solicitud de cotización B2B vinculada al cliente autenticado + CRM
create or replace function public.submit_b2b_quote_request(
  p_items jsonb,
  p_notes text default null,
  p_valid_days integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.current_app_role();
  v_client_id uuid := private.current_client_id();
  v_quote_id uuid;
  v_opp_id uuid;
  v_quote_code text;
  v_opp_code text;
  v_elem jsonb;
  v_prod public.products%rowtype;
  v_qty integer;
  v_est_value numeric(14,2) := 0;
begin
  if v_uid is null or v_role <> 'cliente_b2b' or v_client_id is null then
    raise exception 'Solo usuarios B2B vinculados a una empresa pueden enviar solicitudes RFQ'
      using errcode = 'insufficient_privilege';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Debe incluir al menos un producto en la solicitud' using errcode = 'check_violation';
  end if;

  v_opp_code := 'CRM-2026-' || lpad(((select count(*) from public.crm_opportunities) + 120)::text, 3, '0');
  v_quote_code := 'COT-2026-' || lpad(((select count(*) from public.quotes) + 60)::text, 3, '0');

  insert into public.crm_opportunities (
    code, title, client_id, stage, estimated_value_pen, probability,
    owner_name, expected_close_date, source, notes
  )
  values (
    v_opp_code, 'Solicitud B2B ' || v_quote_code, v_client_id, 'Cotizado', 0, 55,
    'Ejecutivo B2B Asignado', ((now() at time zone 'America/Lima')::date + 10), 'Portal B2B',
    coalesce(nullif(btrim(p_notes), ''), 'Solicitud enviada desde Portal B2B.')
  )
  returning id into v_opp_id;

  insert into public.quotes (
    code, client_id, opportunity_id, valid_until, status,
    global_discount_percent, tax_rate, notes, source, created_by
  )
  values (
    v_quote_code, v_client_id, v_opp_id,
    ((now() at time zone 'America/Lima')::date + greatest(1, p_valid_days)),
    'Enviada', 0, 0.18,
    coalesce(nullif(btrim(p_notes), ''), 'Solicitud de cotización B2B (sin pago en línea).'),
    'Portal B2B', v_uid
  )
  returning id into v_quote_id;

  for v_elem in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_elem ->> 'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida en solicitud B2B' using errcode = 'check_violation';
    end if;

    select * into v_prod from public.products where id = (v_elem ->> 'product_id')::uuid;
    if not found then
      raise exception 'Producto no encontrado en catálogo' using errcode = 'no_data_found';
    end if;

    insert into public.quote_items (quote_id, product_id, sku, product_name, quantity, unit_price_pen, discount_percent)
    values (v_quote_id, v_prod.id, v_prod.sku, v_prod.name, v_qty, v_prod.unit_price_pen, 0)
    on conflict (quote_id, product_id) do update
      set quantity = public.quote_items.quantity + excluded.quantity;

    v_est_value := v_est_value + (v_qty * v_prod.unit_price_pen);
  end loop;

  update public.crm_opportunities
  set estimated_value_pen = round(v_est_value * 1.18, 2), quote_id = v_quote_id
  where id = v_opp_id;

  insert into public.notifications (title, message, target_route, client_id)
  values (
    'Nueva solicitud B2B ' || v_quote_code,
    'Requerimiento ingresado desde el Portal B2B y enlazado a CRM ' || v_opp_code,
    'cotizaciones',
    null
  );

  insert into public.audit_logs (action, entity_type, entity_id, actor_id, actor_role, metadata)
  values (
    'SUBMIT_B2B_QUOTE', 'quote', v_quote_id::text, v_uid, v_role,
    jsonb_build_object('quote_code', v_quote_code, 'opportunity_code', v_opp_code, 'client_id', v_client_id)
  );

  return jsonb_build_object('quote_id', v_quote_id, 'quote_code', v_quote_code, 'opportunity_id', v_opp_id);
end;
$$;

-- Permisos estrictos de ejecución
revoke all on function public.convert_quote_to_order(uuid, date, text) from public, anon;
grant execute on function public.convert_quote_to_order(uuid, date, text) to authenticated;

revoke all on function public.confirm_order_and_reserve(uuid, text) from public, anon;
grant execute on function public.confirm_order_and_reserve(uuid, text) to authenticated;

revoke all on function public.prepare_order(uuid, text) from public, anon;
grant execute on function public.prepare_order(uuid, text) to authenticated;

revoke all on function public.dispatch_order(uuid, text) from public, anon;
grant execute on function public.dispatch_order(uuid, text) to authenticated;

revoke all on function public.deliver_order(uuid, date, text) from public, anon;
grant execute on function public.deliver_order(uuid, date, text) to authenticated;

revoke all on function public.cancel_order_and_release(uuid, text) from public, anon;
grant execute on function public.cancel_order_and_release(uuid, text) to authenticated;

revoke all on function public.adjust_inventory(uuid, integer, text, text) from public, anon;
grant execute on function public.adjust_inventory(uuid, integer, text, text) to authenticated;

revoke all on function public.submit_b2b_quote_request(jsonb, text, integer) from public, anon;
grant execute on function public.submit_b2b_quote_request(jsonb, text, integer) to authenticated;


-- EL PAÑOL 360 — Seed reproducible de demostración (solo datos ficticios)
-- Ejecutar únicamente en entornos de desarrollo o demostración académica.
-- Idempotente mediante ON CONFLICT DO NOTHING.

insert into public.clients (id, ruc, business_name, trade_name, sector, city, address, contact_name, contact_role, contact_email, contact_phone, credit_limit_pen, payment_terms, status)
values
  ('00000000-0000-4000-8000-000000000101', '20548921034', 'Constructora Andina del Sur S.A.C.', 'Constructora Andina Sur', 'Construcción', 'Lima', 'Av. Los Frutales 482, Ate, Lima', 'Área de Compras Técnicas (Demo)', 'Jefatura de Logística', 'compras.demo@andinadelsur.example', '(01) 555-0142', 180000, 'Crédito 30 días', 'Activo'),
  ('00000000-0000-4000-8000-000000000102', '20601944218', 'Minera Cordillera Alta S.A.', 'Minera Cordillera Alta', 'Minería', 'Arequipa', 'Parque Industrial Río Seco Mz. D Lt. 12, Arequipa', 'Gerencia de Abastecimiento (Demo)', 'Superintendencia Mantenimiento', 'abastecimiento.demo@cordilleraalta.example', '(054) 555-0188', 320000, 'Crédito 45 días', 'Activo'),
  ('00000000-0000-4000-8000-000000000103', '20512839401', 'Estructuras Metalmecánicas Pacífico S.A.C.', 'Metalmecánica Pacífico', 'Metalmecánica', 'Callao', 'Av. Néstor Gambetta Km 4.5, Callao', 'Coordinación de Planta (Demo)', 'Jefe de Taller Industrial', 'planta.demo@metpacifico.example', '(01) 555-0167', 140000, 'Crédito 30 días', 'Activo'),
  ('00000000-0000-4000-8000-000000000104', '20608451923', 'Energía & Montajes del Norte S.A.C.', 'Energía Montajes Norte', 'Energía', 'Trujillo', 'Zona Industrial La Esperanza Lt. 8, Trujillo', 'Compras Proyectos (Demo)', 'Analista Senior de Compras', 'proyectos.demo@energianorte.example', '(044) 555-0123', 110000, 'Crédito 30 días', 'Activo')
on conflict (id) do nothing;

insert into public.products (id, sku, name, brand, category, unit_price_pen, physical_stock, reserved_stock, min_stock, warehouse, unit_of_measure, lead_time_days, image_url, image_crop_zoom, technical_summary, featured_b2b)
values
  ('00000000-0000-4000-8000-000000000201', 'EP-HEL-1042', 'Rotomartillo Inalámbrico SDS-Plus 20V Brushless', 'Bosch Industrial', 'Herramientas Eléctricas', 1480.00, 24, 6, 8, 'Lima Ate Central', 'Unidad', 2, '/src/assets/images/tool_rotary_hammer_1795970380953.jpg', true, 'Energía de impacto 2.6 J, motor sin escobillas de alto torque y doble batería 5.0 Ah.', true),
  ('00000000-0000-4000-8000-000000000202', 'EP-HEL-1088', 'Amoladora Angular Industrial 7" 2400W Brushless', 'Makita Pro', 'Herramientas Eléctricas', 890.00, 9, 5, 6, 'Lima Ate Central', 'Unidad', 2, '/src/assets/images/tool_angle_grinder_1795970380955.jpg', false, 'Carcasa de engranajes en aluminio fundido, arranque suave y freno electrónico.', true),
  ('00000000-0000-4000-8000-000000000203', 'EP-MED-2015', 'Torquímetro Digital Calibrado 1/2" (20–200 Nm)', 'Gedore Precision', 'Medición y Torque', 2150.00, 6, 2, 5, 'Callao Logístico', 'Unidad', 3, '/src/assets/images/tool_torque_wrench_1795970382047.jpg', false, 'Precisión certificada ±1.5% bajo norma ISO 6789 con certificado trazable.', true),
  ('00000000-0000-4000-8000-000000000204', 'EP-SOL-3010', 'Soldadora Inverter Industrial MIG/TIG/MMA 250A', 'ESAB Heavy', 'Soldadura Industrial', 4650.00, 14, 3, 4, 'Callao Logístico', 'Equipo', 3, '/src/assets/images/tool_welding_inverter_1795970382406.jpg', false, 'Tecnología IGBT con ciclo de trabajo 60% a 250A e incluye antorcha MIG.', true),
  ('00000000-0000-4000-8000-000000000205', 'EP-AIR-4022', 'Compresor Industrial Doble Pistón 100L 3HP', 'Ingersoll Works', 'Aire Comprimido', 3290.00, 8, 2, 4, 'Arequipa Sur', 'Equipo', 4, '/src/assets/images/tool_air_compressor_1795970384874.jpg', false, 'Cabezal en V lubricado y tanque horizontal certificado ASME 100L.', true),
  ('00000000-0000-4000-8000-000000000206', 'EP-IZA-5011', 'Tecles Eléctricos de Cadena 2 Toneladas Trifásico', 'Kito Industrial', 'Izaje y Carga', 5890.00, 3, 3, 3, 'Callao Logístico', 'Equipo', 5, null, false, 'Cadena grado 80 de 6m y freno electromagnético IP65.', true),
  ('00000000-0000-4000-8000-000000000207', 'EP-COR-6015', 'Tronzadora Industrial de Metal 14" 2200W', 'DeWalt Heavy', 'Corte y Abrasivos', 1120.00, 16, 2, 5, 'Lima Ate Central', 'Unidad', 2, null, false, 'Base de acero estampado de alta rigidez y prensa rápida 45°.', true),
  ('00000000-0000-4000-8000-000000000208', 'EP-IZA-5048', 'Eslingas Planas Certificadas 5 Toneladas x 6m (Pack x2)', 'Crosby Rigging', 'Izaje y Carga', 640.00, 18, 6, 8, 'Arequipa Sur', 'Pack', 3, null, false, 'Poliéster de alta tenacidad factor seguridad 7:1 según ASME B30.9.', true)
on conflict (id) do nothing;

insert into public.crm_opportunities (id, code, title, client_id, stage, estimated_value_pen, probability, owner_name, expected_close_date, source, notes)
values
  ('00000000-0000-4000-8000-000000000301', 'OP-2026-031', 'Equipamiento de frentes de obra Ate y Surco', '00000000-0000-4000-8000-000000000101', 'Cotizado', 34928.00, 65, 'Área Comercial (Demo)', '2026-12-10', 'Portal B2B', 'Incluye rotomartillos SDS-Plus y amoladoras 7".'),
  ('00000000-0000-4000-8000-000000000302', 'OP-2026-032', 'Renovación taller mantenimiento concentradora Arequipa', '00000000-0000-4000-8000-000000000102', 'Negociación', 48500.00, 80, 'Área Comercial (Demo)', '2026-12-08', 'Licitación Privada', 'Revisión final de crédito 45 días.'),
  ('00000000-0000-4000-8000-000000000303', 'OP-2026-033', 'Lote de soldadoras inverter para maestranza Callao', '00000000-0000-4000-8000-000000000103', 'Ganado', 16461.00, 100, 'Área Comercial (Demo)', '2026-11-22', 'Ejecutivo Comercial', 'Convertida en pedido operativo.'),
  ('00000000-0000-4000-8000-000000000304', 'OP-2026-034', 'Torque calibrado para subestación eléctrica Norte', '00000000-0000-4000-8000-000000000104', 'Contactado', 19800.00, 40, 'Área Comercial (Demo)', '2026-12-18', 'Referido Industrial', 'Pendiente confirmar cantidad de certificados ISO.')
on conflict (id) do nothing;

insert into public.quotes (id, code, client_id, opportunity_id, created_at, valid_until, status, global_discount_percent, tax_rate, notes, source)
values
  ('00000000-0000-4000-8000-000000000401', 'COT-2026-091', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000301', '2026-11-18', '2026-12-15', 'Enviada', 5.00, 0.18, 'Propuesta comercial con entrega en Ate.', 'Portal B2B'),
  ('00000000-0000-4000-8000-000000000402', 'COT-2026-092', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000302', '2026-11-20', '2026-12-18', 'Aceptada', 0.00, 0.18, 'Lista para convertir en pedido de izaje.', 'Backoffice'),
  ('00000000-0000-4000-8000-000000000403', 'COT-2026-093', '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000303', '2026-11-10', '2026-12-05', 'Aceptada', 0.00, 0.18, 'Aprobada por jefatura de taller Callao.', 'Backoffice')
on conflict (id) do nothing;

insert into public.quote_items (quote_id, product_id, sku, product_name, quantity, unit_price_pen, discount_percent)
values
  ('00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000201', 'EP-HEL-1042', 'Rotomartillo Inalámbrico SDS-Plus 20V Brushless', 10, 1480.00, 0),
  ('00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000202', 'EP-HEL-1088', 'Amoladora Angular Industrial 7" 2400W Brushless', 12, 890.00, 0),
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000208', 'EP-IZA-5048', 'Eslingas Planas Certificadas 5 Toneladas x 6m (Pack x2)', 6, 640.00, 0),
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000205', 'EP-AIR-4022', 'Compresor Industrial Doble Pistón 100L 3HP', 2, 3290.00, 0),
  ('00000000-0000-4000-8000-000000000403', '00000000-0000-4000-8000-000000000204', 'EP-SOL-3010', 'Soldadora Inverter Industrial MIG/TIG/MMA 250A', 3, 4650.00, 0)
on conflict (quote_id, product_id) do nothing;

insert into public.orders (id, code, client_id, quote_id, quote_code, opportunity_id, created_at, promised_date, actual_delivery_date, status, warehouse, shipping_address, subtotal_pen, discount_pen, tax_pen, total_pen)
values
  ('00000000-0000-4000-8000-000000000501', 'PED-2026-195', '00000000-0000-4000-8000-000000000101', null, null, null, '2026-09-14', '2026-09-18', '2026-09-17', 'Entregado', 'Lima Ate Central', 'Av. Los Frutales 482, Ate, Lima', 14800.00, 0.00, 2664.00, 17464.00),
  ('00000000-0000-4000-8000-000000000502', 'PED-2026-198', '00000000-0000-4000-8000-000000000102', null, null, null, '2026-10-09', '2026-10-14', '2026-10-13', 'Entregado', 'Arequipa Sur', 'Parque Industrial Río Seco Mz. D Lt. 12, Arequipa', 23560.00, 0.00, 4240.80, 27800.80),
  ('00000000-0000-4000-8000-000000000503', 'PED-2026-199', '00000000-0000-4000-8000-000000000104', null, null, null, '2026-10-22', '2026-10-27', '2026-10-28', 'Entregado', 'Callao Logístico', 'Zona Industrial La Esperanza Lt. 8, Trujillo', 12900.00, 0.00, 2322.00, 15222.00),
  ('00000000-0000-4000-8000-000000000504', 'PED-2026-201', '00000000-0000-4000-8000-000000000101', null, null, null, '2026-11-08', '2026-11-12', '2026-11-11', 'Entregado', 'Lima Ate Central', 'Av. Los Frutales 482, Ate, Lima', 22480.00, 0.00, 4046.40, 26526.40),
  ('00000000-0000-4000-8000-000000000505', 'PED-2026-202', '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000403', 'COT-2026-093', '00000000-0000-4000-8000-000000000303', '2026-11-22', '2026-11-30', null, 'Confirmado', 'Callao Logístico', 'Av. Néstor Gambetta Km 4.5, Callao', 13950.00, 0.00, 2511.00, 16461.00),
  ('00000000-0000-4000-8000-000000000506', 'PED-2026-203', '00000000-0000-4000-8000-000000000102', null, null, null, '2026-11-24', '2026-12-03', null, 'Preparación', 'Arequipa Sur', 'Parque Industrial Río Seco Mz. D Lt. 12, Arequipa', 17670.00, 0.00, 3180.60, 20850.60)
on conflict (id) do nothing;

insert into public.order_items (order_id, product_id, sku, product_name, quantity, unit_price_pen, discount_percent)
values
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000201', 'EP-HEL-1042', 'Rotomartillo Inalámbrico SDS-Plus 20V Brushless', 10, 1480.00, 0),
  ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000206', 'EP-IZA-5011', 'Tecles Eléctricos de Cadena 2 Toneladas Trifásico', 4, 5890.00, 0),
  ('00000000-0000-4000-8000-000000000503', '00000000-0000-4000-8000-000000000203', 'EP-MED-2015', 'Torquímetro Digital Calibrado 1/2" (20–200 Nm)', 6, 2150.00, 0),
  ('00000000-0000-4000-8000-000000000504', '00000000-0000-4000-8000-000000000201', 'EP-HEL-1042', 'Rotomartillo Inalámbrico SDS-Plus 20V Brushless', 12, 1480.00, 0),
  ('00000000-0000-4000-8000-000000000504', '00000000-0000-4000-8000-000000000202', 'EP-HEL-1088', 'Amoladora Angular Industrial 7" 2400W Brushless', 5, 890.00, 0),
  ('00000000-0000-4000-8000-000000000505', '00000000-0000-4000-8000-000000000204', 'EP-SOL-3010', 'Soldadora Inverter Industrial MIG/TIG/MMA 250A', 3, 4650.00, 0),
  ('00000000-0000-4000-8000-000000000506', '00000000-0000-4000-8000-000000000206', 'EP-IZA-5011', 'Tecles Eléctricos de Cadena 2 Toneladas Trifásico', 3, 5890.00, 0)
on conflict (order_id, product_id) do nothing;

insert into public.order_timeline_events (id, order_id, status, timestamp, actor, note)
values
  ('00000000-0000-4000-8000-000000000701', '00000000-0000-4000-8000-000000000504', 'Entregado', '2026-11-11T16:15:00-05:00', 'Logística', 'Conformidad firmada en obra Ate.'),
  ('00000000-0000-4000-8000-000000000702', '00000000-0000-4000-8000-000000000505', 'Confirmado', '2026-11-22T10:30:00-05:00', 'Comercial', 'Stock reservado en Callao Logístico.'),
  ('00000000-0000-4000-8000-000000000703', '00000000-0000-4000-8000-000000000506', 'Preparación', '2026-11-25T09:10:00-05:00', 'Logística', 'Picking y embalaje en Arequipa Sur.')
on conflict (id) do nothing;

insert into public.import_shipments (id, code, supplier_name, origin_country, incoterm, destination_port, exchange_rate_pen, fob_usd, freight_usd, insurance_usd, customs_usd, other_logistics_usd, status, eta_date, arrival_date, item_summary)
values
  ('00000000-0000-4000-8000-000000000601', 'IMP-2026-019', 'Stuttgart Tooling GmbH', 'Alemania', 'FOB', 'Puerto del Callao', 3.74, 68500, 2950, 620, 2150, 680, 'En almacén', '2026-11-12', '2026-11-11', 'Torquímetros digitales ISO 6789 y niveles láser 360° (85 und.)'),
  ('00000000-0000-4000-8000-000000000602', 'IMP-2026-020', 'Osaka Precision Machinery Co.', 'Japón', 'FOB', 'Puerto del Callao', 3.75, 52400, 4480, 580, 1940, 710, 'En aduana', '2026-11-28', null, 'Tecles eléctricos de cadena 2T y polipastos de izaje (24 equipos)')
on conflict (id) do nothing;

insert into public.notifications (id, title, message, target_route, client_id)
values
  ('00000000-0000-4000-8000-000000000801', 'Stock crítico en EP-IZA-5011', 'Tecles Eléctricos 2T sin unidades disponibles (3 físico / 3 reservado).', 'inventario', null),
  ('00000000-0000-4000-8000-000000000802', 'Nueva cotización COT-2026-091', 'Propuesta recibida desde Portal B2B para Constructora Andina Sur.', 'cotizaciones', '00000000-0000-4000-8000-000000000101')
on conflict (id) do nothing;


-- ==============================================================================
-- 5. Usuarios de demostración en Supabase Auth + public.profiles (idempotente)
-- ==============================================================================
do $$
declare
  v_users jsonb := $json$[
    {
      "id": "10000000-0000-4000-8000-000000000001",
      "email": "admin@elpanol.demo",
      "password": "Admin360!",
      "full_name": "Carlos Mendoza (Admin)",
      "role": "admin",
      "client_id": null
    },
    {
      "id": "10000000-0000-4000-8000-000000000002",
      "email": "comercial@elpanol.demo",
      "password": "Comercial360!",
      "full_name": "Lucía Paredes (Comercial)",
      "role": "comercial",
      "client_id": null
    },
    {
      "id": "10000000-0000-4000-8000-000000000003",
      "email": "logistica@elpanol.demo",
      "password": "Logistica360!",
      "full_name": "Jorge Quispe (Logística)",
      "role": "logistica",
      "client_id": null
    },
    {
      "id": "10000000-0000-4000-8000-000000000004",
      "email": "compras@andinadelsur.demo",
      "password": "Cliente360!",
      "full_name": "Constructora Andina del Sur (Portal B2B)",
      "role": "cliente_b2b",
      "client_id": "00000000-0000-4000-8000-000000000101"
    },
    {
      "id": "10000000-0000-4000-8000-000000000005",
      "email": "compras@cordilleraalta.demo",
      "password": "Cliente360!",
      "full_name": "Minera Cordillera Alta (Portal B2B)",
      "role": "cliente_b2b",
      "client_id": "00000000-0000-4000-8000-000000000102"
    }
  ]$json$::jsonb;
  v_item jsonb;
  v_uid uuid;
  v_email text;
  v_pwd text;
  v_name text;
  v_role text;
  v_client_id uuid;
  v_app_meta jsonb;
begin
  set local search_path = public, extensions, auth;

  for v_item in select * from jsonb_array_elements(v_users) loop
    v_email := lower(v_item ->> 'email');
    v_pwd := v_item ->> 'password';
    v_name := v_item ->> 'full_name';
    v_role := v_item ->> 'role';
    v_client_id := nullif(v_item ->> 'client_id', '')::uuid;

    select id into v_uid from auth.users where lower(email) = v_email limit 1;

    v_app_meta := jsonb_build_object(
      'provider', 'email',
      'providers', array['email'],
      'role', v_role
    );
    if v_client_id is not null then
      v_app_meta := v_app_meta || jsonb_build_object('client_id', v_client_id::text);
    end if;

    if v_uid is null then
      v_uid := (v_item ->> 'id')::uuid;

      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) values (
        '00000000-0000-0000-0000-000000000000',
        v_uid,
        'authenticated',
        'authenticated',
        v_email,
        crypt(v_pwd, gen_salt('bf')),
        now(),
        v_app_meta,
        jsonb_build_object('full_name', v_name),
        now(),
        now(),
        '', '', '', ''
      );

      insert into auth.identities (
        id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
      ) values (
        gen_random_uuid(),
        v_uid,
        v_uid::text,
        jsonb_build_object(
          'sub', v_uid::text,
          'email', v_email,
          'email_verified', true,
          'phone_verified', false
        ),
        'email',
        now(),
        now(),
        now()
      )
      on conflict do nothing;
    end if;

    insert into public.profiles (id, role, client_id, full_name, email)
    values (v_uid, v_role, v_client_id, v_name, v_email)
    on conflict (id) do update
      set role = excluded.role,
          client_id = excluded.client_id,
          full_name = excluded.full_name,
          email = excluded.email;
  end loop;
end $$;