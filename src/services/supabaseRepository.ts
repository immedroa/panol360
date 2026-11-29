import type {
  AppDataset,
  AuthUser,
  ClientCompany,
  CrmOpportunity,
  CrmStage,
  ImportShipment,
  InventoryMovement,
  Order,
  OrderStatus,
  Product,
  Quote,
  QuoteItem,
  QuoteStatus,
  UserRole,
  WarehouseName,
} from '../types/domain';
import type { AppRepository } from './repository';
import { getSupabaseClient } from './supabaseClient';

function assertClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase no está configurado en las variables VITE_SUPABASE_*.');
  }
  return client;
}

export class SupabaseRepository implements AppRepository {
  readonly providerName = 'Supabase PostgreSQL + Auth + RLS';
  readonly isSupabaseMode = true;

  async getCurrentUser(): Promise<AuthUser | null> {
    const sb = assertClient();
    const { data: userRes, error } = await sb.auth.getUser();
    if (error || !userRes.user) return null;

    const u = userRes.user;
    const { data: profile } = await sb
      .from('profiles')
      .select('role, client_id, full_name, email')
      .eq('id', u.id)
      .maybeSingle();

    const appMetaRole = (u.app_metadata as { role?: string } | undefined)?.role;
    const role = (profile?.role ?? appMetaRole ?? 'cliente_b2b') as UserRole;
    const clientId = (profile?.client_id ??
      (u.app_metadata as { client_id?: string } | undefined)?.client_id ??
      null) as string | null;

    return {
      id: u.id,
      email: profile?.email ?? u.email ?? '',
      fullName: profile?.full_name ?? u.email ?? 'Usuario',
      role,
      clientId,
    };
  }

  async login(email: string, password: string): Promise<AuthUser> {
    const sb = assertClient();
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error(error.message || 'Credenciales inválidas en Supabase Auth.');
    }
    const user = await this.getCurrentUser();
    if (!user) {
      throw new Error('No se pudo cargar el perfil del usuario autenticado.');
    }
    return user;
  }

  async logout(): Promise<void> {
    const sb = assertClient();
    await sb.auth.signOut();
  }

  async loadDataset(): Promise<AppDataset> {
    const sb = assertClient();
    const [prodRes, cliRes, oppRes, quoteRes, orderRes, shipRes, movRes, auditRes, notifRes] =
      await Promise.all([
        sb.from('products').select('*').order('created_at', { ascending: false }),
        sb.from('clients').select('*').order('created_at', { ascending: false }),
        sb.from('crm_opportunities').select('*').order('updated_at', { ascending: false }),
        sb.from('quotes').select('*, quote_items(*)').order('created_at', { ascending: false }),
        sb
          .from('orders')
          .select('*, order_items(*), order_timeline_events(*)')
          .order('created_at', { ascending: false }),
        sb.from('import_shipments').select('*').order('created_at', { ascending: false }),
        sb.from('inventory_movements').select('*').order('created_at', { ascending: false }).limit(120),
        sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(80),
        sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(30),
      ]);

    if (prodRes.error) throw new Error(prodRes.error.message);
    if (cliRes.error) throw new Error(cliRes.error.message);

    const products: Product[] = (prodRes.data ?? []).map((r) => ({
      id: r.id,
      sku: r.sku,
      name: r.name,
      brand: r.brand,
      category: r.category,
      unitPricePEN: Number(r.unit_price_pen),
      physicalStock: Number(r.physical_stock),
      reservedStock: Number(r.reserved_stock),
      minStock: Number(r.min_stock),
      warehouse: r.warehouse,
      unitOfMeasure: r.unit_of_measure,
      leadTimeDays: Number(r.lead_time_days),
      imageUrl: r.image_url ?? undefined,
      imageCropZoom: Boolean(r.image_crop_zoom),
      technicalSummary: r.technical_summary ?? '',
      specs: (r.specs ?? {}) as Record<string, string>,
      featuredB2B: Boolean(r.featured_b2b),
    }));

    const clients: ClientCompany[] = (cliRes.data ?? []).map((r) => ({
      id: r.id,
      ruc: r.ruc,
      businessName: r.business_name,
      tradeName: r.trade_name,
      sector: r.sector,
      city: r.city,
      address: r.address,
      contactName: r.contact_name,
      contactRole: r.contact_role,
      contactEmail: r.contact_email,
      contactPhone: r.contact_phone,
      creditLimitPEN: Number(r.credit_limit_pen),
      paymentTerms: r.payment_terms,
      status: r.status,
      createdAt: String(r.created_at).slice(0, 10),
    }));

    const opportunities: CrmOpportunity[] = (oppRes.data ?? []).map((r) => ({
      id: r.id,
      code: r.code,
      title: r.title,
      clientId: r.client_id,
      stage: r.stage,
      estimatedValuePEN: Number(r.estimated_value_pen),
      probability: Number(r.probability),
      ownerName: r.owner_name,
      expectedCloseDate: r.expected_close_date,
      source: r.source,
      notes: r.notes ?? '',
      quoteId: r.quote_id ?? undefined,
      orderId: r.order_id ?? undefined,
      updatedAt: String(r.updated_at).slice(0, 10),
    }));

    const ordersByQuote = new Map<string, string>();
    for (const o of orderRes.data ?? []) {
      if (o.quote_id) ordersByQuote.set(o.quote_id, o.id);
    }

    const quotes: Quote[] = (quoteRes.data ?? []).map((r) => ({
      id: r.id,
      code: r.code,
      clientId: r.client_id,
      opportunityId: r.opportunity_id ?? undefined,
      createdAt: r.created_at,
      validUntil: r.valid_until,
      status: r.status,
      items: ((r.quote_items ?? []) as Record<string, unknown>[]).map((qi) => ({
        productId: String(qi.product_id),
        sku: String(qi.sku),
        productName: String(qi.product_name),
        quantity: Number(qi.quantity),
        unitPricePEN: Number(qi.unit_price_pen),
        discountPercent: Number(qi.discount_percent),
      })),
      globalDiscountPercent: Number(r.global_discount_percent),
      taxRate: Number(r.tax_rate),
      notes: r.notes ?? '',
      source: r.source,
      convertedOrderId: ordersByQuote.get(r.id),
    }));

    const orders: Order[] = (orderRes.data ?? []).map((r) => ({
      id: r.id,
      code: r.code,
      clientId: r.client_id,
      quoteId: r.quote_id ?? undefined,
      quoteCode: r.quote_code ?? undefined,
      opportunityId: r.opportunity_id ?? undefined,
      createdAt: r.created_at,
      promisedDate: r.promised_date,
      actualDeliveryDate: r.actual_delivery_date ?? null,
      status: r.status,
      warehouse: r.warehouse,
      shippingAddress: r.shipping_address,
      items: ((r.order_items ?? []) as Record<string, unknown>[]).map((oi) => ({
        productId: String(oi.product_id),
        sku: String(oi.sku),
        productName: String(oi.product_name),
        quantity: Number(oi.quantity),
        unitPricePEN: Number(oi.unit_price_pen),
        discountPercent: Number(oi.discount_percent),
      })),
      subtotalPEN: Number(r.subtotal_pen),
      discountPEN: Number(r.discount_pen),
      taxPEN: Number(r.tax_pen),
      totalPEN: Number(r.total_pen),
      timeline: ((r.order_timeline_events ?? []) as Record<string, unknown>[]).map((ev) => ({
        id: String(ev.id),
        status: ev.status as OrderStatus,
        timestamp: String(ev.timestamp),
        actor: String(ev.actor),
        note: String(ev.note),
      })),
    }));

    const shipments: ImportShipment[] = (shipRes.data ?? []).map((r) => ({
      id: r.id,
      code: r.code,
      supplierName: r.supplier_name,
      originCountry: r.origin_country,
      incoterm: r.incoterm,
      destinationPort: r.destination_port,
      exchangeRatePEN: Number(r.exchange_rate_pen),
      fobUSD: Number(r.fob_usd),
      freightUSD: Number(r.freight_usd),
      insuranceUSD: Number(r.insurance_usd),
      customsUSD: Number(r.customs_usd),
      otherLogisticsUSD: Number(r.other_logistics_usd),
      status: r.status,
      etaDate: r.eta_date,
      arrivalDate: r.arrival_date ?? null,
      itemSummary: r.item_summary,
    }));

    const inventoryMovements: InventoryMovement[] = (movRes.data ?? []).map((r) => ({
      id: r.id,
      productId: r.product_id,
      orderId: r.order_id ?? undefined,
      movementType: r.movement_type,
      quantity: Number(r.quantity),
      physicalBefore: Number(r.physical_before),
      physicalAfter: Number(r.physical_after),
      reservedBefore: Number(r.reserved_before),
      reservedAfter: Number(r.reserved_after),
      reason: r.reason,
      actorName: r.actor_name,
      createdAt: r.created_at,
    }));

    const auditLogs = (auditRes.data ?? []).map((r) => ({
      id: r.id,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      actorRole: r.actor_role,
      actorEmail: r.actor_email ?? undefined,
      metadata: (r.metadata ?? {}) as Record<string, unknown>,
      createdAt: r.created_at,
    }));

    const notifications = (notifRes.data ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      message: r.message,
      timeAgo: 'Reciente',
      read: Boolean(r.read),
      targetRoute: r.target_route,
    }));

    return {
      products,
      clients,
      opportunities,
      quotes,
      orders,
      shipments,
      inventoryMovements,
      auditLogs,
      notifications,
    };
  }

  async createProduct(input: {
    sku: string;
    name: string;
    brand: string;
    category: Product['category'];
    unitPricePEN: number;
    minStock: number;
    warehouse: WarehouseName;
    technicalSummary?: string;
    initialPhysicalStock?: number;
  }): Promise<{ id: string; sku: string }> {
    const sb = assertClient();
    const { data, error } = await sb
      .from('products')
      .insert({
        sku: input.sku.trim().toUpperCase(),
        name: input.name.trim(),
        brand: input.brand.trim(),
        category: input.category,
        unit_price_pen: input.unitPricePEN,
        physical_stock: input.initialPhysicalStock ?? 0,
        reserved_stock: 0,
        min_stock: input.minStock,
        warehouse: input.warehouse,
        technical_summary: input.technicalSummary ?? '',
      })
      .select('id, sku')
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async adjustInventory(input: {
    productId: string;
    delta: number;
    reason: string;
    idempotencyKey: string;
  }) {
    const sb = assertClient();
    const { data, error } = await sb.rpc('adjust_inventory', {
      p_product_id: input.productId,
      p_delta: input.delta,
      p_reason: input.reason,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw new Error(error.message);
    return {
      productId: data.product_id,
      physicalStock: data.physical_stock,
      reservedStock: data.reserved_stock,
      availableStock: data.physical_stock - data.reserved_stock,
    };
  }

  async createClient(input: Omit<ClientCompany, 'id' | 'createdAt'>): Promise<{ id: string }> {
    const sb = assertClient();
    const { data, error } = await sb
      .from('clients')
      .insert({
        ruc: input.ruc,
        business_name: input.businessName,
        trade_name: input.tradeName,
        sector: input.sector,
        city: input.city,
        address: input.address,
        contact_name: input.contactName,
        contact_role: input.contactRole,
        contact_email: input.contactEmail,
        contact_phone: input.contactPhone,
        credit_limit_pen: input.creditLimitPEN,
        payment_terms: input.paymentTerms,
        status: input.status,
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async createOpportunity(
    input: Omit<CrmOpportunity, 'id' | 'code' | 'updatedAt'>
  ): Promise<{ id: string; code: string }> {
    const sb = assertClient();
    const code = `CRM-2026-${Math.floor(200 + Math.random() * 700)}`;
    const { data, error } = await sb
      .from('crm_opportunities')
      .insert({
        code,
        title: input.title,
        client_id: input.clientId,
        stage: input.stage,
        estimated_value_pen: input.estimatedValuePEN,
        probability: input.probability,
        owner_name: input.ownerName,
        expected_close_date: input.expectedCloseDate,
        source: input.source,
        notes: input.notes,
      })
      .select('id, code')
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async moveOpportunityStage(opportunityId: string, nextStage: CrmStage): Promise<void> {
    const sb = assertClient();
    const { error } = await sb
      .from('crm_opportunities')
      .update({ stage: nextStage })
      .eq('id', opportunityId);
    if (error) throw new Error(error.message);
  }

  async createQuote(input: {
    clientId: string;
    validUntil: string;
    items: QuoteItem[];
    globalDiscountPercent: number;
    notes: string;
    status: QuoteStatus;
  }): Promise<{ id: string; code: string }> {
    const sb = assertClient();
    const code = `COT-2026-${Math.floor(100 + Math.random() * 800)}`;
    const { data: quote, error } = await sb
      .from('quotes')
      .insert({
        code,
        client_id: input.clientId,
        valid_until: input.validUntil,
        status: input.status,
        global_discount_percent: input.globalDiscountPercent,
        notes: input.notes,
        source: 'Backoffice',
      })
      .select('id, code')
      .single();
    if (error) throw new Error(error.message);

    const { error: itemsErr } = await sb.from('quote_items').insert(
      input.items.map((i) => ({
        quote_id: quote.id,
        product_id: i.productId,
        sku: i.sku,
        product_name: i.productName,
        quantity: i.quantity,
        unit_price_pen: i.unitPricePEN,
        discount_percent: i.discountPercent,
      }))
    );
    if (itemsErr) throw new Error(itemsErr.message);
    return quote;
  }

  async updateQuoteStatus(quoteId: string, status: QuoteStatus): Promise<void> {
    const sb = assertClient();
    const { error } = await sb.from('quotes').update({ status }).eq('id', quoteId);
    if (error) throw new Error(error.message);
  }

  async convertQuoteToOrder(quoteId: string) {
    const sb = assertClient();
    const { data: orderId, error } = await sb.rpc('convert_quote_to_order', { p_quote_id: quoteId });
    if (error) throw new Error(error.message);
    return { orderId: String(orderId), orderCode: 'PEDIDO', idempotent: false };
  }

  async submitB2BQuoteRequest(input: {
    clientId?: string;
    items: { productId: string; quantity: number }[];
    notes: string;
  }) {
    const sb = assertClient();
    const { data, error } = await sb.rpc('submit_b2b_quote_request', {
      p_items: input.items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
      p_notes: input.notes,
    });
    if (error) throw new Error(error.message);
    return {
      quoteId: data.quote_id,
      quoteCode: data.quote_code,
      opportunityId: data.opportunity_id,
      opportunityCode: '',
    };
  }

  async confirmOrder(orderId: string, note?: string) {
    const sb = assertClient();
    const { error } = await sb.rpc('confirm_order_and_reserve', { p_order_id: orderId, p_note: note ?? null });
    if (error) throw new Error(error.message);
    return { orderId, status: 'Confirmado' as OrderStatus };
  }

  async prepareOrder(orderId: string, note?: string) {
    const sb = assertClient();
    const { error } = await sb.rpc('prepare_order', { p_order_id: orderId, p_note: note ?? null });
    if (error) throw new Error(error.message);
    return { orderId, status: 'Preparación' as OrderStatus };
  }

  async dispatchOrder(orderId: string, note?: string) {
    const sb = assertClient();
    const { error } = await sb.rpc('dispatch_order', { p_order_id: orderId, p_note: note ?? null });
    if (error) throw new Error(error.message);
    return { orderId, status: 'Despachado' as OrderStatus };
  }

  async deliverOrder(orderId: string, actualDeliveryDate?: string, note?: string) {
    const sb = assertClient();
    const { error } = await sb.rpc('deliver_order', {
      p_order_id: orderId,
      p_delivery_date: actualDeliveryDate ?? null,
      p_note: note ?? null,
    });
    if (error) throw new Error(error.message);
    return { orderId, status: 'Entregado' as OrderStatus };
  }

  async cancelOrder(orderId: string, note?: string) {
    const sb = assertClient();
    const { error } = await sb.rpc('cancel_order_and_release', { p_order_id: orderId, p_note: note ?? null });
    if (error) throw new Error(error.message);
    return { orderId, status: 'Cancelado' as OrderStatus };
  }

  async createShipment(input: Omit<ImportShipment, 'id' | 'code'>): Promise<{ id: string; code: string }> {
    const sb = assertClient();
    const code = `IMP-2026-${Math.floor(100 + Math.random() * 800)}`;
    const { data, error } = await sb
      .from('import_shipments')
      .insert({
        code,
        supplier_name: input.supplierName,
        origin_country: input.originCountry,
        incoterm: input.incoterm,
        destination_port: input.destinationPort,
        exchange_rate_pen: input.exchangeRatePEN,
        fob_usd: input.fobUSD,
        freight_usd: input.freightUSD,
        insurance_usd: input.insuranceUSD,
        customs_usd: input.customsUSD,
        other_logistics_usd: input.otherLogisticsUSD,
        status: input.status,
        eta_date: input.etaDate,
        arrival_date: input.arrivalDate,
        item_summary: input.itemSummary,
      })
      .select('id, code')
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async markAllNotificationsRead(): Promise<void> {
    const sb = assertClient();
    await sb.from('notifications').update({ read: true }).eq('read', false);
  }

  async resetDemoData(): Promise<void> {
    throw new Error('El reinicio rápido de datos solo está disponible en el modo de demostración local.');
  }
}
