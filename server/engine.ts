import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { calculateQuoteTotals, IGV_RATE_PERU, validateRucPeru } from '../src/domain/calculations';
import { getTodayLimaISO } from '../src/lib/utils';
import type {
  AppDataset,
  AppNotification,
  AuditLogEntry,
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
  WarehouseName,
} from '../src/types/domain';
import type { AuthenticatedUser } from './types';

export class DomainError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function nowISO(): string {
  return new Date().toISOString();
}

function addDaysISO(baseDateISO: string, days: number): string {
  const dt = new Date(`${baseDateISO}T12:00:00-05:00`);
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

function runImmediateTx<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error if transaction already aborted
    }
    throw err;
  }
}

function recordAudit(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Record<string, unknown>
): void {
  db.prepare(`
    INSERT INTO audit_logs (id, action, entity_type, entity_id, actor_id, actor_role, actor_email, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uid('aud'),
    action,
    entityType,
    entityId,
    actor.id,
    actor.role,
    actor.email,
    JSON.stringify(metadata),
    nowISO()
  );
}

export function getScopedDataset(db: DatabaseSync, actor: AuthenticatedUser): AppDataset {
  const productRows = db.prepare('SELECT * FROM products ORDER BY rowid DESC').all() as Record<string, unknown>[];
  const products: Product[] = productRows.map((r) => ({
    id: String(r.id),
    sku: String(r.sku),
    name: String(r.name),
    brand: String(r.brand),
    category: r.category as Product['category'],
    unitPricePEN: Number(r.unit_price_pen),
    physicalStock: Number(r.physical_stock),
    reservedStock: Number(r.reserved_stock),
    minStock: Number(r.min_stock),
    warehouse: r.warehouse as WarehouseName,
    unitOfMeasure: String(r.unit_of_measure),
    leadTimeDays: Number(r.lead_time_days),
    imageUrl: r.image_url ? String(r.image_url) : undefined,
    imageCropZoom: Boolean(r.image_crop_zoom),
    technicalSummary: String(r.technical_summary),
    specs: JSON.parse(String(r.specs_json || '{}')) as Record<string, string>,
    featuredB2B: Boolean(r.featured_b2b),
  }));

  const isB2B = actor.role === 'cliente_b2b';
  if (isB2B && !actor.clientId) {
    throw new DomainError(403, 'FORBIDDEN', 'Usuario B2B sin empresa vinculada.');
  }

  const clientRows = isB2B
    ? (db.prepare('SELECT * FROM clients WHERE id = ?').all(actor.clientId) as Record<string, unknown>[])
    : (db.prepare('SELECT * FROM clients ORDER BY rowid DESC').all() as Record<string, unknown>[]);

  const clients: ClientCompany[] = clientRows.map((r) => ({
    id: String(r.id),
    ruc: String(r.ruc),
    businessName: String(r.business_name),
    tradeName: String(r.trade_name),
    sector: r.sector as ClientCompany['sector'],
    city: String(r.city),
    address: String(r.address),
    contactName: String(r.contact_name),
    contactRole: String(r.contact_role),
    contactEmail: String(r.contact_email),
    contactPhone: String(r.contact_phone),
    creditLimitPEN: Number(r.credit_limit_pen),
    paymentTerms: String(r.payment_terms),
    status: r.status as ClientCompany['status'],
    createdAt: String(r.created_at),
  }));

  const opportunities: CrmOpportunity[] = isB2B
    ? []
    : (db.prepare('SELECT * FROM crm_opportunities ORDER BY rowid DESC').all() as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        code: String(r.code),
        title: String(r.title),
        clientId: String(r.client_id),
        stage: r.stage as CrmStage,
        estimatedValuePEN: Number(r.estimated_value_pen),
        probability: Number(r.probability),
        ownerName: String(r.owner_name),
        expectedCloseDate: String(r.expected_close_date),
        source: r.source as CrmOpportunity['source'],
        notes: String(r.notes),
        quoteId: r.quote_id ? String(r.quote_id) : undefined,
        orderId: r.order_id ? String(r.order_id) : undefined,
        updatedAt: String(r.updated_at),
      }));

  const quoteRows = isB2B
    ? (db.prepare('SELECT * FROM quotes WHERE client_id = ? ORDER BY created_at DESC, rowid DESC').all(actor.clientId) as Record<string, unknown>[])
    : (db.prepare('SELECT * FROM quotes ORDER BY created_at DESC, rowid DESC').all() as Record<string, unknown>[]);

  const quoteItemsAll = db.prepare('SELECT * FROM quote_items').all() as Record<string, unknown>[];
  const quoteItemsByQuote = new Map<string, QuoteItem[]>();
  for (const r of quoteItemsAll) {
    const qid = String(r.quote_id);
    const arr = quoteItemsByQuote.get(qid) ?? [];
    arr.push({
      productId: String(r.product_id),
      sku: String(r.sku),
      productName: String(r.product_name),
      quantity: Number(r.quantity),
      unitPricePEN: Number(r.unit_price_pen),
      discountPercent: Number(r.discount_percent),
    });
    quoteItemsByQuote.set(qid, arr);
  }

  const quotes: Quote[] = quoteRows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    clientId: String(r.client_id),
    opportunityId: r.opportunity_id ? String(r.opportunity_id) : undefined,
    createdAt: String(r.created_at),
    validUntil: String(r.valid_until),
    status: r.status as QuoteStatus,
    items: quoteItemsByQuote.get(String(r.id)) ?? [],
    globalDiscountPercent: Number(r.global_discount_percent),
    taxRate: Number(r.tax_rate),
    notes: String(r.notes),
    source: r.source as Quote['source'],
    convertedOrderId: r.converted_order_id ? String(r.converted_order_id) : undefined,
  }));

  const orderRows = isB2B
    ? (db.prepare('SELECT * FROM orders WHERE client_id = ? ORDER BY created_at DESC, rowid DESC').all(actor.clientId) as Record<string, unknown>[])
    : (db.prepare('SELECT * FROM orders ORDER BY created_at DESC, rowid DESC').all() as Record<string, unknown>[]);

  const orderItemsAll = db.prepare('SELECT * FROM order_items').all() as Record<string, unknown>[];
  const orderItemsByOrder = new Map<string, Order['items']>();
  for (const r of orderItemsAll) {
    const oid = String(r.order_id);
    const arr = orderItemsByOrder.get(oid) ?? [];
    arr.push({
      productId: String(r.product_id),
      sku: String(r.sku),
      productName: String(r.product_name),
      quantity: Number(r.quantity),
      unitPricePEN: Number(r.unit_price_pen),
      discountPercent: Number(r.discount_percent),
    });
    orderItemsByOrder.set(oid, arr);
  }

  const timelineAll = db.prepare('SELECT * FROM order_timeline_events ORDER BY timestamp ASC, rowid ASC').all() as Record<string, unknown>[];
  const timelineByOrder = new Map<string, Order['timeline']>();
  for (const r of timelineAll) {
    const oid = String(r.order_id);
    const arr = timelineByOrder.get(oid) ?? [];
    arr.push({
      id: String(r.id),
      status: r.status as OrderStatus,
      timestamp: String(r.timestamp),
      actor: String(r.actor),
      note: String(r.note),
    });
    timelineByOrder.set(oid, arr);
  }

  const orders: Order[] = orderRows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    clientId: String(r.client_id),
    quoteId: r.quote_id ? String(r.quote_id) : undefined,
    quoteCode: r.quote_code ? String(r.quote_code) : undefined,
    opportunityId: r.opportunity_id ? String(r.opportunity_id) : undefined,
    createdAt: String(r.created_at),
    promisedDate: String(r.promised_date),
    actualDeliveryDate: r.actual_delivery_date ? String(r.actual_delivery_date) : null,
    status: r.status as OrderStatus,
    warehouse: r.warehouse as WarehouseName,
    shippingAddress: String(r.shipping_address),
    items: orderItemsByOrder.get(String(r.id)) ?? [],
    subtotalPEN: Number(r.subtotal_pen),
    discountPEN: Number(r.discount_pen),
    taxPEN: Number(r.tax_pen),
    totalPEN: Number(r.total_pen),
    timeline: timelineByOrder.get(String(r.id)) ?? [],
  }));

  const shipments: ImportShipment[] = isB2B
    ? []
    : (db.prepare('SELECT * FROM import_shipments ORDER BY rowid DESC').all() as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        code: String(r.code),
        supplierName: String(r.supplier_name),
        originCountry: String(r.origin_country),
        incoterm: r.incoterm as ImportShipment['incoterm'],
        destinationPort: String(r.destination_port),
        exchangeRatePEN: Number(r.exchange_rate_pen),
        fobUSD: Number(r.fob_usd),
        freightUSD: Number(r.freight_usd),
        insuranceUSD: Number(r.insurance_usd),
        customsUSD: Number(r.customs_usd),
        otherLogisticsUSD: Number(r.other_logistics_usd),
        status: r.status as ImportShipment['status'],
        etaDate: String(r.eta_date),
        arrivalDate: r.arrival_date ? String(r.arrival_date) : null,
        itemSummary: String(r.item_summary),
      }));

  const inventoryMovements: InventoryMovement[] = isB2B
    ? []
    : (db.prepare('SELECT * FROM inventory_movements ORDER BY created_at DESC, rowid DESC LIMIT 120').all() as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        productId: String(r.product_id),
        orderId: r.order_id ? String(r.order_id) : undefined,
        movementType: r.movement_type as InventoryMovement['movementType'],
        quantity: Number(r.quantity),
        physicalBefore: Number(r.physical_before),
        physicalAfter: Number(r.physical_after),
        reservedBefore: Number(r.reserved_before),
        reservedAfter: Number(r.reserved_after),
        reason: String(r.reason),
        actorName: String(r.actor_name),
        createdAt: String(r.created_at),
      }));

  const auditLogs: AuditLogEntry[] =
    actor.role === 'admin'
      ? (db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC, rowid DESC LIMIT 80').all() as Record<string, unknown>[]).map((r) => ({
          id: String(r.id),
          action: String(r.action),
          entityType: String(r.entity_type),
          entityId: String(r.entity_id),
          actorRole: String(r.actor_role),
          actorEmail: r.actor_email ? String(r.actor_email) : undefined,
          metadata: JSON.parse(String(r.metadata_json || '{}')) as Record<string, unknown>,
          createdAt: String(r.created_at),
        }))
      : [];

  const notifRows = isB2B
    ? (db.prepare('SELECT * FROM notifications WHERE client_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 30').all(actor.clientId) as Record<string, unknown>[])
    : (db.prepare('SELECT * FROM notifications ORDER BY created_at DESC, rowid DESC LIMIT 30').all() as Record<string, unknown>[]);

  const notifications: AppNotification[] = notifRows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    message: String(r.message),
    timeAgo: String(r.time_ago),
    read: Boolean(r.read),
    targetRoute: r.target_route as AppNotification['targetRoute'],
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

export function createProduct(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  input: {
    sku: string;
    name: string;
    brand: string;
    category: Product['category'];
    unitPricePEN: number;
    minStock: number;
    warehouse: WarehouseName;
    technicalSummary?: string;
    initialPhysicalStock?: number;
  }
): { id: string; sku: string } {
  if (actor.role !== 'admin' && actor.role !== 'logistica') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Logística pueden crear productos.');
  }
  const cleanSku = String(input.sku ?? '').trim().toUpperCase();
  const cleanName = String(input.name ?? '').trim();
  const cleanBrand = String(input.brand ?? '').trim();
  const price = Number(input.unitPricePEN);
  const minStock = Math.round(Number(input.minStock ?? 0));
  const initialPhysical = Math.round(Number(input.initialPhysicalStock ?? 0));

  if (cleanSku.length < 3 || !cleanName || !cleanBrand) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'SKU (mín. 3 caracteres), nombre y marca son obligatorios.');
  }
  if (!Number.isFinite(price) || price <= 0) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'El precio unitario debe ser mayor a 0.');
  }
  if (!Number.isFinite(minStock) || minStock < 0 || !Number.isFinite(initialPhysical) || initialPhysical < 0) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Los valores de stock no pueden ser negativos.');
  }

  return runImmediateTx(db, () => {
    const existing = db.prepare('SELECT id FROM products WHERE sku = ?').get(cleanSku);
    if (existing) {
      throw new DomainError(409, 'DUPLICATE_SKU', `Ya existe un producto registrado con el SKU ${cleanSku}.`);
    }
    const id = uid('prod');
    db.prepare(`
      INSERT INTO products (
        id, sku, name, brand, category, unit_price_pen,
        physical_stock, reserved_stock, min_stock, warehouse,
        unit_of_measure, lead_time_days, image_url, image_crop_zoom,
        technical_summary, specs_json, featured_b2b
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'Unidad', 3, NULL, 0, ?, ?, 0)
    `).run(
      id,
      cleanSku,
      cleanName,
      cleanBrand,
      input.category,
      price,
      initialPhysical,
      minStock,
      input.warehouse,
      input.technicalSummary?.trim() || 'Registro maestro de catálogo industrial.',
      JSON.stringify({ Almacén: input.warehouse, Categoría: input.category })
    );

    if (initialPhysical > 0) {
      db.prepare(`
        INSERT INTO inventory_movements (
          id, product_id, order_id, movement_type, quantity,
          physical_before, physical_after, reserved_before, reserved_after,
          reason, actor_id, actor_name, idempotency_key, created_at
        ) VALUES (?, ?, NULL, 'AJUSTE_POSITIVO', ?, 0, ?, 0, 0, ?, ?, ?, ?, ?)
      `).run(uid('mov'), id, initialPhysical, initialPhysical, 'Stock inicial al crear producto', actor.id, actor.fullName, `init:${id}`, nowISO());
    }

    recordAudit(db, actor, 'CREATE_PRODUCT', 'product', id, { sku: cleanSku, initialPhysical });
    return { id, sku: cleanSku };
  });
}

export function adjustInventory(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  productId: string,
  delta: number,
  reason: string,
  idempotencyKey?: string
): { productId: string; physicalStock: number; reservedStock: number; availableStock: number; idempotent: boolean } {
  if (actor.role !== 'admin' && actor.role !== 'logistica') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Logística pueden ajustar el inventario.');
  }
  const intDelta = Math.trunc(Number(delta));
  if (!Number.isFinite(intDelta) || intDelta === 0 || Number(delta) !== intDelta) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'La variación debe ser un número entero distinto de 0.');
  }
  const cleanReason = String(reason ?? '').trim();
  if (cleanReason.length < 3) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Indica un motivo válido (mínimo 3 caracteres) para el ajuste.');
  }
  const cleanKey = idempotencyKey?.trim() || null;

  return runImmediateTx(db, () => {
    if (cleanKey) {
      const prevMov = db
        .prepare('SELECT product_id, physical_after, reserved_after FROM inventory_movements WHERE idempotency_key = ?')
        .get(cleanKey) as { product_id: string; physical_after: number; reserved_after: number } | undefined;
      if (prevMov) {
        return {
          productId: prevMov.product_id,
          physicalStock: prevMov.physical_after,
          reservedStock: prevMov.reserved_after,
          availableStock: prevMov.physical_after - prevMov.reserved_after,
          idempotent: true,
        };
      }
    }

    const prod = db
      .prepare('SELECT id, sku, physical_stock, reserved_stock FROM products WHERE id = ?')
      .get(productId) as { id: string; sku: string; physical_stock: number; reserved_stock: number } | undefined;

    if (!prod) {
      throw new DomainError(404, 'NOT_FOUND', 'Producto no encontrado.');
    }

    const nextPhysical = prod.physical_stock + intDelta;
    if (nextPhysical < 0) {
      throw new DomainError(
        409,
        'NEGATIVE_STOCK_FORBIDDEN',
        `Operación rechazada: el stock físico de ${prod.sku} no puede quedar negativo (actual: ${prod.physical_stock}, ajuste: ${intDelta}).`
      );
    }
    if (nextPhysical < prod.reserved_stock) {
      throw new DomainError(
        409,
        'RESERVED_STOCK_CONFLICT',
        `Operación rechazada: el stock físico resultante (${nextPhysical}) sería menor al reservado (${prod.reserved_stock}) para ${prod.sku}.`
      );
    }

    db.prepare('UPDATE products SET physical_stock = ? WHERE id = ?').run(nextPhysical, productId);
    const movType = intDelta > 0 ? 'AJUSTE_POSITIVO' : 'AJUSTE_NEGATIVO';

    db.prepare(`
      INSERT INTO inventory_movements (
        id, product_id, order_id, movement_type, quantity,
        physical_before, physical_after, reserved_before, reserved_after,
        reason, actor_id, actor_name, idempotency_key, created_at
      ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uid('mov'),
      productId,
      movType,
      Math.abs(intDelta),
      prod.physical_stock,
      nextPhysical,
      prod.reserved_stock,
      prod.reserved_stock,
      cleanReason,
      actor.id,
      actor.fullName,
      cleanKey,
      nowISO()
    );

    recordAudit(db, actor, 'ADJUST_INVENTORY', 'product', productId, {
      sku: prod.sku,
      delta: intDelta,
      physicalBefore: prod.physical_stock,
      physicalAfter: nextPhysical,
      reason: cleanReason,
    });

    return {
      productId,
      physicalStock: nextPhysical,
      reservedStock: prod.reserved_stock,
      availableStock: nextPhysical - prod.reserved_stock,
      idempotent: false,
    };
  });
}

export function createClient(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  input: Omit<ClientCompany, 'id' | 'createdAt'>
): { id: string } {
  if (actor.role !== 'admin' && actor.role !== 'comercial') {
    throw new DomainError(403, 'FORBIDDEN', 'No tienes permisos para registrar empresas clientes.');
  }
  const ruc = String(input.ruc ?? '').trim();
  if (!validateRucPeru(ruc)) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Ingresa un RUC peruano válido de 11 dígitos.');
  }
  if (!input.businessName?.trim() || !input.address?.trim()) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Razón social y dirección fiscal son obligatorias.');
  }

  return runImmediateTx(db, () => {
    if (db.prepare('SELECT id FROM clients WHERE ruc = ?').get(ruc)) {
      throw new DomainError(409, 'DUPLICATE_RUC', `Ya existe una empresa registrada con el RUC ${ruc}.`);
    }
    const id = uid('cli');
    db.prepare(`
      INSERT INTO clients (
        id, ruc, business_name, trade_name, sector, city, address,
        contact_name, contact_role, contact_email, contact_phone,
        credit_limit_pen, payment_terms, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      ruc,
      input.businessName.trim(),
      input.tradeName?.trim() || input.businessName.trim(),
      input.sector,
      input.city?.trim() || 'Lima',
      input.address.trim(),
      input.contactName?.trim() || 'Área de Compras (Demo)',
      input.contactRole?.trim() || 'Contacto Comercial B2B',
      input.contactEmail?.trim() || `compras@${ruc}.example`,
      input.contactPhone?.trim() || '(01) 555-0100',
      Math.max(0, Number(input.creditLimitPEN) || 0),
      input.paymentTerms || 'Crédito 30 días',
      input.status || 'Activo',
      getTodayLimaISO()
    );
    recordAudit(db, actor, 'CREATE_CLIENT', 'client', id, { ruc });
    return { id };
  });
}

export function createOpportunity(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  input: Omit<CrmOpportunity, 'id' | 'code' | 'updatedAt'>
): { id: string; code: string } {
  if (actor.role !== 'admin' && actor.role !== 'comercial') {
    throw new DomainError(403, 'FORBIDDEN', 'No tienes permisos para crear oportunidades CRM.');
  }
  if (!input.title?.trim() || !input.clientId) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Título y cliente son obligatorios.');
  }
  const value = Number(input.estimatedValuePEN);
  if (!Number.isFinite(value) || value <= 0) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'El valor estimado debe ser mayor a 0.');
  }

  return runImmediateTx(db, () => {
    if (!db.prepare('SELECT id FROM clients WHERE id = ?').get(input.clientId)) {
      throw new DomainError(404, 'NOT_FOUND', 'Cliente no encontrado.');
    }
    const cnt = (db.prepare('SELECT COUNT(*) AS cnt FROM crm_opportunities').get() as { cnt: number }).cnt;
    const id = uid('opp');
    const code = `CRM-2026-${109 + cnt}`;
    db.prepare(`
      INSERT INTO crm_opportunities (
        id, code, title, client_id, stage, estimated_value_pen, probability,
        owner_name, expected_close_date, source, notes, quote_id, order_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
    `).run(
      id,
      code,
      input.title.trim(),
      input.clientId,
      input.stage,
      value,
      input.probability,
      input.ownerName || actor.fullName,
      input.expectedCloseDate,
      input.source,
      input.notes?.trim() || '',
      getTodayLimaISO()
    );
    recordAudit(db, actor, 'CREATE_OPPORTUNITY', 'opportunity', id, { code });
    return { id, code };
  });
}

export function moveOpportunityStage(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  opportunityId: string,
  nextStage: CrmStage
): void {
  if (actor.role !== 'admin' && actor.role !== 'comercial') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Comercial pueden mover etapas CRM.');
  }
  const stageProb: Record<CrmStage, number> = {
    Nuevo: 20,
    Contactado: 35,
    Cotizado: 55,
    Negociación: 75,
    Ganado: 100,
    Perdido: 0,
  };
  if (!(nextStage in stageProb)) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Etapa CRM inválida.');
  }

  runImmediateTx(db, () => {
    const opp = db.prepare('SELECT id, stage FROM crm_opportunities WHERE id = ?').get(opportunityId) as
      | { id: string; stage: string }
      | undefined;
    if (!opp) {
      throw new DomainError(404, 'NOT_FOUND', 'Oportunidad CRM no encontrada.');
    }
    db.prepare('UPDATE crm_opportunities SET stage = ?, probability = ?, updated_at = ? WHERE id = ?').run(
      nextStage,
      stageProb[nextStage],
      getTodayLimaISO(),
      opportunityId
    );
    recordAudit(db, actor, 'MOVE_CRM_STAGE', 'opportunity', opportunityId, {
      from: opp.stage,
      to: nextStage,
    });
  });
}

export function createQuote(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  input: {
    clientId: string;
    validUntil: string;
    items: QuoteItem[];
    globalDiscountPercent: number;
    notes: string;
    status: QuoteStatus;
    opportunityId?: string;
  }
): { id: string; code: string } {
  if (actor.role !== 'admin' && actor.role !== 'comercial') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Comercial pueden emitir cotizaciones.');
  }
  if (!input.clientId || !Array.isArray(input.items) || input.items.length === 0) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Selecciona un cliente y al menos un producto.');
  }

  return runImmediateTx(db, () => {
    if (!db.prepare('SELECT id FROM clients WHERE id = ?').get(input.clientId)) {
      throw new DomainError(404, 'NOT_FOUND', 'Empresa cliente no encontrada.');
    }
    const cnt = (db.prepare('SELECT COUNT(*) AS cnt FROM quotes').get() as { cnt: number }).cnt;
    const id = uid('cot');
    const code = `COT-2026-${String(45 + cnt).padStart(3, '0')}`;
    const today = getTodayLimaISO();
    const globalDisc = Math.min(50, Math.max(0, Number(input.globalDiscountPercent) || 0));

    db.prepare(`
      INSERT INTO quotes (
        id, code, client_id, opportunity_id, created_at, valid_until, status,
        global_discount_percent, tax_rate, notes, source, converted_order_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Backoffice', NULL)
    `).run(id, code, input.clientId, input.opportunityId ?? null, today, input.validUntil || addDaysISO(today, 10), input.status, globalDisc, IGV_RATE_PERU, input.notes?.trim() || '');

    const insertItem = db.prepare(`
      INSERT INTO quote_items (id, quote_id, product_id, sku, product_name, quantity, unit_price_pen, discount_percent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of input.items) {
      const qty = Math.trunc(Number(item.quantity));
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Las cantidades deben ser mayores a 0.');
      }
      const prod = db.prepare('SELECT id, sku, name, unit_price_pen FROM products WHERE id = ?').get(item.productId) as
        | { id: string; sku: string; name: string; unit_price_pen: number }
        | undefined;
      if (!prod) {
        throw new DomainError(404, 'NOT_FOUND', `Producto ${item.productId} no encontrado.`);
      }
      const lineDisc = Math.min(50, Math.max(0, Number(item.discountPercent) || 0));
      insertItem.run(uid('qi'), id, prod.id, prod.sku, prod.name, qty, prod.unit_price_pen, lineDisc);
    }

    recordAudit(db, actor, 'CREATE_QUOTE', 'quote', id, { code, status: input.status });
    return { id, code };
  });
}

export function submitB2BQuoteRequest(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  input: {
    clientId?: string;
    items: { productId: string; quantity: number }[];
    notes?: string;
  }
): { quoteId: string; quoteCode: string; opportunityId: string; opportunityCode: string } {
  let targetClientId: string;
  if (actor.role === 'cliente_b2b') {
    if (!actor.clientId) {
      throw new DomainError(403, 'FORBIDDEN', 'Usuario B2B sin empresa asignada.');
    }
    if (input.clientId && input.clientId !== actor.clientId) {
      throw new DomainError(403, 'FORBIDDEN', 'No puedes emitir solicitudes a nombre de otra empresa.');
    }
    targetClientId = actor.clientId;
  } else if (actor.role === 'admin' || actor.role === 'comercial') {
    targetClientId = input.clientId || 'cli-01';
  } else {
    throw new DomainError(403, 'FORBIDDEN', 'Rol sin permiso para enviar solicitudes RFQ B2B.');
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Agrega al menos un producto a la solicitud.');
  }

  return runImmediateTx(db, () => {
    const client = db.prepare('SELECT id, trade_name FROM clients WHERE id = ?').get(targetClientId) as
      | { id: string; trade_name: string }
      | undefined;
    if (!client) {
      throw new DomainError(404, 'NOT_FOUND', 'Empresa cliente no encontrada.');
    }

    const qCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM quotes').get() as { cnt: number }).cnt;
    const oCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM crm_opportunities').get() as { cnt: number }).cnt;
    const quoteId = uid('cot');
    const quoteCode = `COT-2026-${String(45 + qCnt).padStart(3, '0')}`;
    const opportunityId = uid('opp');
    const opportunityCode = `CRM-2026-${109 + oCnt}`;
    const today = getTodayLimaISO();
    const validUntil = addDaysISO(today, 10);
    const notesText =
      input.notes?.trim() ||
      'Solicitud de cotización B2B enviada desde el portal de clientes (sin pago en línea).';

    // Consolidate duplicate product IDs safely
    const mergedMap = new Map<string, number>();
    for (const raw of input.items) {
      const qty = Math.trunc(Number(raw.quantity));
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Todas las cantidades deben ser enteros mayores a 0.');
      }
      mergedMap.set(raw.productId, (mergedMap.get(raw.productId) ?? 0) + qty);
    }

    const validatedLines: { prodId: string; sku: string; name: string; price: number; qty: number }[] = [];
    let estNet = 0;
    for (const [prodId, qty] of mergedMap.entries()) {
      const prod = db.prepare('SELECT id, sku, name, unit_price_pen FROM products WHERE id = ?').get(prodId) as
        | { id: string; sku: string; name: string; unit_price_pen: number }
        | undefined;
      if (!prod) {
        throw new DomainError(404, 'NOT_FOUND', `Producto ${prodId} no encontrado.`);
      }
      validatedLines.push({ prodId: prod.id, sku: prod.sku, name: prod.name, price: prod.unit_price_pen, qty });
      estNet += prod.unit_price_pen * qty;
    }

    const estWithIgv = Math.round(estNet * (1 + IGV_RATE_PERU) * 100) / 100;

    db.prepare(`
      INSERT INTO crm_opportunities (
        id, code, title, client_id, stage, estimated_value_pen, probability,
        owner_name, expected_close_date, source, notes, quote_id, order_id, updated_at
      ) VALUES (?, ?, ?, ?, 'Cotizado', ?, 55, 'Ejecutivo B2B Lima', ?, 'Portal B2B', ?, ?, NULL, ?)
    `).run(opportunityId, opportunityCode, `Solicitud Portal B2B · ${quoteCode}`, targetClientId, estWithIgv, validUntil, notesText, quoteId, today);

    db.prepare(`
      INSERT INTO quotes (
        id, code, client_id, opportunity_id, created_at, valid_until, status,
        global_discount_percent, tax_rate, notes, source, converted_order_id
      ) VALUES (?, ?, ?, ?, ?, ?, 'Enviada', 0, ?, ?, 'Portal B2B', NULL)
    `).run(quoteId, quoteCode, targetClientId, opportunityId, today, validUntil, IGV_RATE_PERU, notesText);

    const insertItem = db.prepare(`
      INSERT INTO quote_items (id, quote_id, product_id, sku, product_name, quantity, unit_price_pen, discount_percent)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `);
    for (const l of validatedLines) {
      insertItem.run(uid('qi'), quoteId, l.prodId, l.sku, l.name, l.qty, l.price);
    }

    db.prepare(`
      INSERT INTO notifications (id, title, message, time_ago, read, target_route, client_id, created_at)
      VALUES (?, ?, ?, 'Ahora', 0, 'cotizaciones', NULL, ?)
    `).run(
      uid('not'),
      `Nueva solicitud B2B ${quoteCode}`,
      `${client.trade_name} envió una solicitud (${validatedLines.length} ítem(s)) vinculada a ${opportunityCode}.`,
      nowISO()
    );

    recordAudit(db, actor, 'SUBMIT_B2B_RFQ', 'quote', quoteId, {
      quoteCode,
      opportunityCode,
      clientId: targetClientId,
      itemsCount: validatedLines.length,
    });

    return { quoteId, quoteCode, opportunityId, opportunityCode };
  });
}

export function updateQuoteStatus(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  quoteId: string,
  nextStatus: QuoteStatus
): void {
  if (actor.role !== 'admin' && actor.role !== 'comercial') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Comercial pueden cambiar el estado de cotizaciones.');
  }
  const validStatuses: QuoteStatus[] = ['Borrador', 'Enviada', 'Aceptada', 'Rechazada', 'Vencida'];
  if (!validStatuses.includes(nextStatus)) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Estado de cotización inválido.');
  }

  runImmediateTx(db, () => {
    const quote = db.prepare('SELECT id, code, status, opportunity_id, converted_order_id FROM quotes WHERE id = ?').get(quoteId) as
      | { id: string; code: string; status: QuoteStatus; opportunity_id: string | null; converted_order_id: string | null }
      | undefined;
    if (!quote) {
      throw new DomainError(404, 'NOT_FOUND', 'Cotización no encontrada.');
    }
    if (quote.converted_order_id && nextStatus !== 'Aceptada') {
      throw new DomainError(409, 'INVALID_TRANSITION', 'La cotización ya fue convertida en pedido y no puede revertirse.');
    }

    db.prepare('UPDATE quotes SET status = ? WHERE id = ?').run(nextStatus, quoteId);

    if (quote.opportunity_id) {
      if (nextStatus === 'Rechazada') {
        db.prepare("UPDATE crm_opportunities SET stage = 'Perdido', probability = 0, updated_at = ? WHERE id = ?").run(getTodayLimaISO(), quote.opportunity_id);
      } else if (nextStatus === 'Aceptada') {
        db.prepare("UPDATE crm_opportunities SET stage = 'Negociación', probability = 85, updated_at = ? WHERE id = ?").run(getTodayLimaISO(), quote.opportunity_id);
      }
    }

    recordAudit(db, actor, 'UPDATE_QUOTE_STATUS', 'quote', quoteId, {
      code: quote.code,
      from: quote.status,
      to: nextStatus,
    });
  });
}

export function convertQuoteToOrder(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  quoteId: string,
  opts?: { promisedDate?: string; warehouse?: WarehouseName }
): { orderId: string; orderCode: string; idempotent: boolean } {
  if (actor.role !== 'admin' && actor.role !== 'comercial') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Comercial pueden convertir cotizaciones en pedidos.');
  }

  return runImmediateTx(db, () => {
    const quote = db.prepare('SELECT * FROM quotes WHERE id = ?').get(quoteId) as Record<string, unknown> | undefined;
    if (!quote) {
      throw new DomainError(404, 'NOT_FOUND', 'Cotización no encontrada.');
    }

    const existingOrder = db.prepare('SELECT id, code FROM orders WHERE quote_id = ?').get(quoteId) as
      | { id: string; code: string }
      | undefined;
    if (existingOrder) {
      return { orderId: existingOrder.id, orderCode: existingOrder.code, idempotent: true };
    }

    if (quote.status !== 'Aceptada') {
      throw new DomainError(
        409,
        'INVALID_TRANSITION',
        `Solo se pueden convertir cotizaciones en estado Aceptada (estado actual: ${String(quote.status)}).`
      );
    }

    const client = db.prepare('SELECT id, address FROM clients WHERE id = ?').get(String(quote.client_id)) as
      | { id: string; address: string }
      | undefined;
    if (!client) {
      throw new DomainError(404, 'NOT_FOUND', 'Cliente de la cotización no encontrado.');
    }

    const qItemsRows = db.prepare('SELECT * FROM quote_items WHERE quote_id = ?').all(quoteId) as Record<string, unknown>[];
    if (qItemsRows.length === 0) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'La cotización no contiene productos.');
    }

    const items: QuoteItem[] = qItemsRows.map((r) => ({
      productId: String(r.product_id),
      sku: String(r.sku),
      productName: String(r.product_name),
      quantity: Number(r.quantity),
      unitPricePEN: Number(r.unit_price_pen),
      discountPercent: Number(r.discount_percent),
    }));

    const totals = calculateQuoteTotals(items, Number(quote.global_discount_percent), Number(quote.tax_rate));
    const today = getTodayLimaISO();
    const promisedDate = opts?.promisedDate || addDaysISO(today, 5);
    const warehouse: WarehouseName = opts?.warehouse || 'Lima Ate Central';
    const orderCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM orders').get() as { cnt: number }).cnt;
    const orderId = uid('ord');
    const orderCode = `PED-2026-${188 + orderCnt}`;

    db.prepare(`
      INSERT INTO orders (
        id, code, client_id, quote_id, quote_code, opportunity_id,
        created_at, promised_date, actual_delivery_date, status, warehouse,
        shipping_address, subtotal_pen, discount_pen, tax_pen, total_pen
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'Pendiente', ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      orderCode,
      String(quote.client_id),
      quoteId,
      String(quote.code),
      quote.opportunity_id ? String(quote.opportunity_id) : null,
      today,
      promisedDate,
      warehouse,
      client.address,
      totals.subtotalPEN,
      Math.round((totals.lineDiscountsPEN + totals.globalDiscountPEN) * 100) / 100,
      totals.taxPEN,
      totals.totalPEN
    );

    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (id, order_id, product_id, sku, product_name, quantity, unit_price_pen, discount_percent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const it of items) {
      insertOrderItem.run(uid('oi'), orderId, it.productId, it.sku, it.productName, it.quantity, it.unitPricePEN, it.discountPercent);
    }

    db.prepare(`
      INSERT INTO order_timeline_events (id, order_id, status, timestamp, actor, note)
      VALUES (?, ?, 'Pendiente', ?, ?, ?)
    `).run(uid('ev'), orderId, nowISO(), actor.fullName, `Pedido generado automáticamente desde cotización aprobada ${String(quote.code)}.`);

    db.prepare('UPDATE quotes SET converted_order_id = ? WHERE id = ?').run(orderId, quoteId);

    if (quote.opportunity_id) {
      db.prepare("UPDATE crm_opportunities SET stage = 'Ganado', probability = 100, order_id = ?, updated_at = ? WHERE id = ?").run(
        orderId,
        today,
        String(quote.opportunity_id)
      );
    }

    db.prepare(`
      INSERT INTO notifications (id, title, message, time_ago, read, target_route, client_id, created_at)
      VALUES (?, ?, ?, 'Ahora', 0, 'pedidos', ?, ?)
    `).run(uid('not'), `Pedido ${orderCode} creado desde ${String(quote.code)}`, 'Listo para confirmación y reserva de inventario.', String(quote.client_id), nowISO());

    recordAudit(db, actor, 'CONVERT_QUOTE_TO_ORDER', 'order', orderId, {
      quoteId,
      quoteCode: String(quote.code),
      orderCode,
      totalPEN: totals.totalPEN,
    });

    return { orderId, orderCode, idempotent: false };
  });
}

export function confirmOrderAndReserve(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  orderId: string,
  note?: string
): { orderId: string; status: OrderStatus; idempotent: boolean } {
  if (actor.role !== 'admin' && actor.role !== 'comercial' && actor.role !== 'logistica') {
    throw new DomainError(403, 'FORBIDDEN', 'No tienes permiso para confirmar pedidos.');
  }

  return runImmediateTx(db, () => {
    const order = db.prepare('SELECT id, code, status FROM orders WHERE id = ?').get(orderId) as
      | { id: string; code: string; status: OrderStatus }
      | undefined;
    if (!order) {
      throw new DomainError(404, 'NOT_FOUND', 'Pedido no encontrado.');
    }
    if (order.status === 'Confirmado') {
      return { orderId, status: 'Confirmado', idempotent: true };
    }
    if (order.status !== 'Pendiente') {
      throw new DomainError(
        409,
        'INVALID_TRANSITION',
        `Solo se puede confirmar un pedido en estado Pendiente (actual: ${order.status}).`
      );
    }

    const lines = db
      .prepare('SELECT product_id, sku, quantity FROM order_items WHERE order_id = ? ORDER BY product_id ASC')
      .all(orderId) as { product_id: string; sku: string; quantity: number }[];

    if (lines.length === 0) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'El pedido no tiene productos asociados.');
    }

    const productSnapshots: { productId: string; sku: string; qty: number; physical: number; reserved: number }[] = [];
    for (const line of lines) {
      const prod = db
        .prepare('SELECT id, sku, physical_stock, reserved_stock FROM products WHERE id = ?')
        .get(line.product_id) as { id: string; sku: string; physical_stock: number; reserved_stock: number } | undefined;
      if (!prod) {
        throw new DomainError(404, 'NOT_FOUND', `Producto ${line.sku} no encontrado.`);
      }
      const available = prod.physical_stock - prod.reserved_stock;
      if (available < line.quantity) {
        throw new DomainError(
          409,
          'INSUFFICIENT_STOCK',
          `Stock insuficiente para ${prod.sku}: disponible ${available} und., requerido ${line.quantity} und.`
        );
      }
      productSnapshots.push({
        productId: prod.id,
        sku: prod.sku,
        qty: line.quantity,
        physical: prod.physical_stock,
        reserved: prod.reserved_stock,
      });
    }

    const updProd = db.prepare('UPDATE products SET reserved_stock = reserved_stock + ? WHERE id = ?');
    const insMov = db.prepare(`
      INSERT INTO inventory_movements (
        id, product_id, order_id, movement_type, quantity,
        physical_before, physical_after, reserved_before, reserved_after,
        reason, actor_id, actor_name, idempotency_key, created_at
      ) VALUES (?, ?, ?, 'RESERVA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const snap of productSnapshots) {
      updProd.run(snap.qty, snap.productId);
      insMov.run(
        uid('mov'),
        snap.productId,
        orderId,
        snap.qty,
        snap.physical,
        snap.physical,
        snap.reserved,
        snap.reserved + snap.qty,
        `Reserva de stock al confirmar pedido ${order.code}`,
        actor.id,
        actor.fullName,
        `confirm:${orderId}:${snap.productId}`,
        nowISO()
      );
    }

    db.prepare("UPDATE orders SET status = 'Confirmado' WHERE id = ?").run(orderId);
    db.prepare(`
      INSERT INTO order_timeline_events (id, order_id, status, timestamp, actor, note)
      VALUES (?, ?, 'Confirmado', ?, ?, ?)
    `).run(
      uid('ev'),
      orderId,
      nowISO(),
      actor.fullName,
      note?.trim() || 'Pedido confirmado y unidades reservadas en almacén.'
    );

    recordAudit(db, actor, 'CONFIRM_ORDER_AND_RESERVE', 'order', orderId, {
      orderCode: order.code,
      itemsReserved: productSnapshots.map((s) => ({ sku: s.sku, qty: s.qty })),
    });

    return { orderId, status: 'Confirmado', idempotent: false };
  });
}

export function prepareOrder(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  orderId: string,
  note?: string
): { orderId: string; status: OrderStatus; idempotent: boolean } {
  if (actor.role !== 'admin' && actor.role !== 'logistica') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Logística pueden pasar pedidos a preparación.');
  }

  return runImmediateTx(db, () => {
    const order = db.prepare('SELECT id, code, status FROM orders WHERE id = ?').get(orderId) as
      | { id: string; code: string; status: OrderStatus }
      | undefined;
    if (!order) {
      throw new DomainError(404, 'NOT_FOUND', 'Pedido no encontrado.');
    }
    if (order.status === 'Preparación') {
      return { orderId, status: 'Preparación', idempotent: true };
    }
    if (order.status !== 'Confirmado') {
      throw new DomainError(
        409,
        'INVALID_TRANSITION',
        `Solo un pedido Confirmado puede pasar a Preparación (actual: ${order.status}).`
      );
    }

    db.prepare("UPDATE orders SET status = 'Preparación' WHERE id = ?").run(orderId);
    db.prepare(`
      INSERT INTO order_timeline_events (id, order_id, status, timestamp, actor, note)
      VALUES (?, ?, 'Preparación', ?, ?, ?)
    `).run(uid('ev'), orderId, nowISO(), actor.fullName, note?.trim() || 'Picking y embalaje industrial en curso.');

    recordAudit(db, actor, 'PREPARE_ORDER', 'order', orderId, { orderCode: order.code });
    return { orderId, status: 'Preparación', idempotent: false };
  });
}

export function dispatchOrder(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  orderId: string,
  note?: string
): { orderId: string; status: OrderStatus; idempotent: boolean } {
  if (actor.role !== 'admin' && actor.role !== 'logistica') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Logística pueden registrar despachos.');
  }

  return runImmediateTx(db, () => {
    const order = db.prepare('SELECT id, code, status FROM orders WHERE id = ?').get(orderId) as
      | { id: string; code: string; status: OrderStatus }
      | undefined;
    if (!order) {
      throw new DomainError(404, 'NOT_FOUND', 'Pedido no encontrado.');
    }
    if (order.status === 'Despachado') {
      return { orderId, status: 'Despachado', idempotent: true };
    }
    if (order.status !== 'Preparación') {
      throw new DomainError(
        409,
        'INVALID_TRANSITION',
        `Solo se puede despachar un pedido en Preparación (actual: ${order.status}).`
      );
    }

    const lines = db
      .prepare('SELECT product_id, sku, quantity FROM order_items WHERE order_id = ? ORDER BY product_id ASC')
      .all(orderId) as { product_id: string; sku: string; quantity: number }[];

    const snapshots: { productId: string; sku: string; qty: number; physical: number; reserved: number }[] = [];
    for (const line of lines) {
      const prod = db
        .prepare('SELECT id, sku, physical_stock, reserved_stock FROM products WHERE id = ?')
        .get(line.product_id) as { id: string; sku: string; physical_stock: number; reserved_stock: number } | undefined;
      if (!prod) {
        throw new DomainError(404, 'NOT_FOUND', `Producto ${line.sku} no encontrado.`);
      }
      if (prod.physical_stock < line.quantity || prod.reserved_stock < line.quantity) {
        throw new DomainError(
          409,
          'STOCK_CONSISTENCY_ERROR',
          `No hay suficiente stock físico/reservado para despachar ${prod.sku}.`
        );
      }
      snapshots.push({
        productId: prod.id,
        sku: prod.sku,
        qty: line.quantity,
        physical: prod.physical_stock,
        reserved: prod.reserved_stock,
      });
    }

    const updProd = db.prepare(
      'UPDATE products SET physical_stock = physical_stock - ?, reserved_stock = reserved_stock - ? WHERE id = ?'
    );
    const insMov = db.prepare(`
      INSERT INTO inventory_movements (
        id, product_id, order_id, movement_type, quantity,
        physical_before, physical_after, reserved_before, reserved_after,
        reason, actor_id, actor_name, idempotency_key, created_at
      ) VALUES (?, ?, ?, 'DESPACHO', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const s of snapshots) {
      updProd.run(s.qty, s.qty, s.productId);
      insMov.run(
        uid('mov'),
        s.productId,
        orderId,
        s.qty,
        s.physical,
        s.physical - s.qty,
        s.reserved,
        s.reserved - s.qty,
        `Despacho de pedido ${order.code} (salida física y liberación de reserva)`,
        actor.id,
        actor.fullName,
        `dispatch:${orderId}:${s.productId}`,
        nowISO()
      );
    }

    db.prepare("UPDATE orders SET status = 'Despachado' WHERE id = ?").run(orderId);
    db.prepare(`
      INSERT INTO order_timeline_events (id, order_id, status, timestamp, actor, note)
      VALUES (?, ?, 'Despachado', ?, ?, ?)
    `).run(uid('ev'), orderId, nowISO(), actor.fullName, note?.trim() || 'Pedido despachado con guía de remisión.');

    recordAudit(db, actor, 'DISPATCH_ORDER', 'order', orderId, {
      orderCode: order.code,
      dispatched: snapshots.map((s) => ({ sku: s.sku, qty: s.qty })),
    });

    return { orderId, status: 'Despachado', idempotent: false };
  });
}

export function deliverOrder(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  orderId: string,
  deliveryDate?: string,
  note?: string
): { orderId: string; status: OrderStatus; actualDeliveryDate: string; idempotent: boolean } {
  if (actor.role !== 'admin' && actor.role !== 'logistica') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Logística pueden confirmar entregas.');
  }

  return runImmediateTx(db, () => {
    const order = db.prepare('SELECT id, code, status, actual_delivery_date FROM orders WHERE id = ?').get(orderId) as
      | { id: string; code: string; status: OrderStatus; actual_delivery_date: string | null }
      | undefined;
    if (!order) {
      throw new DomainError(404, 'NOT_FOUND', 'Pedido no encontrado.');
    }
    if (order.status === 'Entregado') {
      return {
        orderId,
        status: 'Entregado',
        actualDeliveryDate: order.actual_delivery_date || getTodayLimaISO(),
        idempotent: true,
      };
    }
    if (order.status !== 'Despachado') {
      throw new DomainError(
        409,
        'INVALID_TRANSITION',
        `Solo se puede confirmar entrega de un pedido Despachado (actual: ${order.status}).`
      );
    }

    const actualDate = deliveryDate?.trim() || getTodayLimaISO();
    db.prepare("UPDATE orders SET status = 'Entregado', actual_delivery_date = ? WHERE id = ?").run(actualDate, orderId);
    db.prepare(`
      INSERT INTO order_timeline_events (id, order_id, status, timestamp, actor, note)
      VALUES (?, ?, 'Entregado', ?, ?, ?)
    `).run(uid('ev'), orderId, nowISO(), actor.fullName, note?.trim() || 'Entrega confirmada en destino (sin afectación adicional de stock).');

    recordAudit(db, actor, 'DELIVER_ORDER', 'order', orderId, {
      orderCode: order.code,
      actualDeliveryDate: actualDate,
    });

    return { orderId, status: 'Entregado', actualDeliveryDate: actualDate, idempotent: false };
  });
}

export function cancelOrderAndRelease(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  orderId: string,
  note?: string
): { orderId: string; status: OrderStatus; releasedReservation: boolean; idempotent: boolean } {
  if (actor.role !== 'admin' && actor.role !== 'comercial' && actor.role !== 'logistica') {
    throw new DomainError(403, 'FORBIDDEN', 'No tienes permiso para cancelar pedidos.');
  }

  return runImmediateTx(db, () => {
    const order = db.prepare('SELECT id, code, status FROM orders WHERE id = ?').get(orderId) as
      | { id: string; code: string; status: OrderStatus }
      | undefined;
    if (!order) {
      throw new DomainError(404, 'NOT_FOUND', 'Pedido no encontrado.');
    }
    if (order.status === 'Cancelado') {
      return { orderId, status: 'Cancelado', releasedReservation: false, idempotent: true };
    }
    if (order.status === 'Despachado' || order.status === 'Entregado') {
      throw new DomainError(
        409,
        'INVALID_TRANSITION',
        `No se puede cancelar un pedido en estado ${order.status}.`
      );
    }

    let releasedReservation = false;
    if (order.status === 'Confirmado' || order.status === 'Preparación') {
      const lines = db
        .prepare('SELECT product_id, sku, quantity FROM order_items WHERE order_id = ? ORDER BY product_id ASC')
        .all(orderId) as { product_id: string; sku: string; quantity: number }[];

      const updProd = db.prepare('UPDATE products SET reserved_stock = MAX(0, reserved_stock - ?) WHERE id = ?');
      const insMov = db.prepare(`
        INSERT INTO inventory_movements (
          id, product_id, order_id, movement_type, quantity,
          physical_before, physical_after, reserved_before, reserved_after,
          reason, actor_id, actor_name, idempotency_key, created_at
        ) VALUES (?, ?, ?, 'LIBERACION', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const line of lines) {
        const prod = db
          .prepare('SELECT id, physical_stock, reserved_stock FROM products WHERE id = ?')
          .get(line.product_id) as { id: string; physical_stock: number; reserved_stock: number };
        const nextReserved = Math.max(0, prod.reserved_stock - line.quantity);
        updProd.run(line.quantity, prod.id);
        insMov.run(
          uid('mov'),
          prod.id,
          orderId,
          line.quantity,
          prod.physical_stock,
          prod.physical_stock,
          prod.reserved_stock,
          nextReserved,
          `Liberación de reserva por cancelación de pedido ${order.code}`,
          actor.id,
          actor.fullName,
          `cancel:${orderId}:${prod.id}`,
          nowISO()
        );
      }
      releasedReservation = true;
    }

    db.prepare("UPDATE orders SET status = 'Cancelado' WHERE id = ?").run(orderId);
    db.prepare(`
      INSERT INTO order_timeline_events (id, order_id, status, timestamp, actor, note)
      VALUES (?, ?, 'Cancelado', ?, ?, ?)
    `).run(uid('ev'), orderId, nowISO(), actor.fullName, note?.trim() || 'Pedido cancelado.');

    recordAudit(db, actor, 'CANCEL_ORDER', 'order', orderId, {
      orderCode: order.code,
      previousStatus: order.status,
      releasedReservation,
    });

    return { orderId, status: 'Cancelado', releasedReservation, idempotent: false };
  });
}

export function createShipment(
  db: DatabaseSync,
  actor: AuthenticatedUser,
  input: Omit<ImportShipment, 'id' | 'code'>
): { id: string; code: string } {
  if (actor.role !== 'admin' && actor.role !== 'logistica') {
    throw new DomainError(403, 'FORBIDDEN', 'Solo Administración o Logística pueden registrar importaciones.');
  }
  if (!input.supplierName?.trim() || !input.itemSummary?.trim()) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Proveedor internacional y descripción de carga son obligatorios.');
  }
  const fob = Number(input.fobUSD);
  const fx = Number(input.exchangeRatePEN);
  if (!Number.isFinite(fob) || fob <= 0 || !Number.isFinite(fx) || fx <= 0) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'El valor FOB (USD) y el tipo de cambio deben ser mayores a 0.');
  }

  return runImmediateTx(db, () => {
    const cnt = (db.prepare('SELECT COUNT(*) AS cnt FROM import_shipments').get() as { cnt: number }).cnt;
    const id = uid('imp');
    const code = `IMP-2026-${String(24 + cnt).padStart(3, '0')}`;
    db.prepare(`
      INSERT INTO import_shipments (
        id, code, supplier_name, origin_country, incoterm, destination_port,
        exchange_rate_pen, fob_usd, freight_usd, insurance_usd, customs_usd,
        other_logistics_usd, status, eta_date, arrival_date, item_summary
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      input.supplierName.trim(),
      input.originCountry?.trim() || 'Internacional',
      input.incoterm,
      input.destinationPort || 'Puerto del Callao',
      fx,
      fob,
      Math.max(0, Number(input.freightUSD) || 0),
      Math.max(0, Number(input.insuranceUSD) || 0),
      Math.max(0, Number(input.customsUSD) || 0),
      Math.max(0, Number(input.otherLogisticsUSD) || 0),
      input.status || 'En tránsito',
      input.etaDate,
      input.arrivalDate ?? null,
      input.itemSummary.trim()
    );
    recordAudit(db, actor, 'CREATE_SHIPMENT', 'import_shipment', id, { code, fobUSD: fob });
    return { id, code };
  });
}

export function markAllNotificationsRead(db: DatabaseSync, actor: AuthenticatedUser): void {
  if (actor.role === 'cliente_b2b') {
    db.prepare('UPDATE notifications SET read = 1 WHERE client_id = ?').run(actor.clientId);
  } else {
    db.prepare('UPDATE notifications SET read = 1').run();
  }
}
