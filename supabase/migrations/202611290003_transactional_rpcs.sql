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
