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
