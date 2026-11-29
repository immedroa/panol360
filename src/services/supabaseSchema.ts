export interface SupabaseReadinessStatus {
  configured: boolean;
  providerMode: 'Repositorio Local Simulado' | 'Supabase PostgreSQL (Preparado)';
  urlConfigured: boolean;
  anonKeyConfigured: boolean;
  rlsRequiredTables: string[];
}

export function getSupabaseReadinessStatus(): SupabaseReadinessStatus {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const urlConfigured = Boolean(url && String(url).trim().length > 0);
  const anonKeyConfigured = Boolean(anonKey && String(anonKey).trim().length > 0);
  const configured = urlConfigured && anonKeyConfigured;

  return {
    configured,
    providerMode: configured
      ? 'Supabase PostgreSQL (Preparado)'
      : 'Repositorio Local Simulado',
    urlConfigured,
    anonKeyConfigured,
    rlsRequiredTables: [
      'products',
      'clients',
      'crm_opportunities',
      'quotes',
      'quote_items',
      'orders',
      'order_items',
      'order_timeline_events',
      'import_shipments',
      'profiles',
    ],
  };
}

export const SUPABASE_SQL_BLUEPRINT = `-- EL PAÑOL 360 — Esquema base PostgreSQL + RLS para Supabase (Prototipo Académico)
-- Zona horaria recomendada: America/Lima | Moneda base: PEN

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'comercial', 'logistica', 'cliente_b2b')),
  client_id uuid,
  full_name text not null,
  created_at timestamptz default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  ruc char(11) unique not null,
  business_name text not null,
  trade_name text not null,
  sector text not null,
  city text not null,
  credit_limit_pen numeric(14,2) not null default 0,
  status text not null default 'Activo',
  created_at timestamptz default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  name text not null,
  brand text not null,
  category text not null,
  unit_price_pen numeric(12,2) not null,
  physical_stock integer not null default 0,
  reserved_stock integer not null default 0,
  min_stock integer not null default 0,
  warehouse text not null,
  updated_at timestamptz default now()
);

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  client_id uuid not null references public.clients(id),
  status text not null check (status in ('Borrador','Enviada','Aceptada','Rechazada','Vencida')),
  global_discount_percent numeric(5,2) not null default 0,
  tax_rate numeric(4,2) not null default 0.18,
  valid_until date not null,
  source text not null default 'Backoffice',
  created_at timestamptz default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  client_id uuid not null references public.clients(id),
  quote_id uuid references public.quotes(id),
  status text not null check (status in ('Pendiente','Confirmado','Preparación','Despachado','Entregado','Cancelado')),
  promised_date date not null,
  actual_delivery_date date,
  total_pen numeric(14,2) not null,
  created_at timestamptz default now()
);

create table if not exists public.import_shipments (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  supplier_name text not null,
  origin_country text not null,
  fob_usd numeric(14,2) not null,
  freight_usd numeric(12,2) not null default 0,
  insurance_usd numeric(12,2) not null default 0,
  customs_usd numeric(12,2) not null default 0,
  other_logistics_usd numeric(12,2) not null default 0,
  exchange_rate_pen numeric(6,3) not null,
  status text not null,
  eta_date date not null
);

-- Row Level Security (RLS)
alter table public.clients enable row level security;
alter table public.products enable row level security;
alter table public.quotes enable row level security;
alter table public.orders enable row level security;
alter table public.import_shipments enable row level security;

-- Política ejemplo: los clientes B2B solo consultan sus propios pedidos y cotizaciones
create policy "clientes_b2b_ver_sus_pedidos" on public.orders
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
      and (p.role in ('admin', 'comercial', 'logistica') or p.client_id = orders.client_id)
    )
  );
`;
