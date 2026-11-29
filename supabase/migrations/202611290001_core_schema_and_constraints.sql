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
