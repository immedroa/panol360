import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(dbPath?: string): DatabaseSync {
  const resolved = dbPath ?? process.env.SQLITE_DB_PATH ?? path.resolve(process.cwd(), 'data', 'el-panol-360.db');
  if (resolved !== ':memory:') {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }

  const db = new DatabaseSync(resolved);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
  `);

  applySchema(db);
  return db;
}

export function applySchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      ruc TEXT NOT NULL UNIQUE CHECK (length(ruc) = 11),
      business_name TEXT NOT NULL,
      trade_name TEXT NOT NULL,
      sector TEXT NOT NULL CHECK (sector IN ('Minería','Construcción','Metalmecánica','Energía','Agroindustria')),
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      contact_role TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      credit_limit_pen REAL NOT NULL DEFAULT 0 CHECK (credit_limit_pen >= 0),
      payment_terms TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Activo','En revisión','Inactivo')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','comercial','logistica','cliente_b2b')),
      client_id TEXT REFERENCES clients(id) ON DELETE RESTRICT,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL,
      CHECK (role <> 'cliente_b2b' OR client_id IS NOT NULL)
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL UNIQUE CHECK (sku = upper(trim(sku)) AND length(trim(sku)) >= 3),
      name TEXT NOT NULL,
      brand TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN (
        'Herramientas Eléctricas','Medición y Torque','Soldadura Industrial',
        'Aire Comprimido','Izaje y Carga','Corte y Abrasivos'
      )),
      unit_price_pen REAL NOT NULL CHECK (unit_price_pen > 0),
      physical_stock INTEGER NOT NULL DEFAULT 0 CHECK (physical_stock >= 0),
      reserved_stock INTEGER NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0),
      min_stock INTEGER NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
      warehouse TEXT NOT NULL CHECK (warehouse IN ('Lima Ate Central','Callao Logístico','Arequipa Sur')),
      unit_of_measure TEXT NOT NULL DEFAULT 'Unidad',
      lead_time_days INTEGER NOT NULL DEFAULT 2 CHECK (lead_time_days >= 0),
      image_url TEXT,
      image_crop_zoom INTEGER NOT NULL DEFAULT 0 CHECK (image_crop_zoom IN (0, 1)),
      technical_summary TEXT NOT NULL DEFAULT '',
      specs_json TEXT NOT NULL DEFAULT '{}',
      featured_b2b INTEGER NOT NULL DEFAULT 0 CHECK (featured_b2b IN (0, 1)),
      CHECK (reserved_stock <= physical_stock)
    );

    CREATE TABLE IF NOT EXISTS crm_opportunities (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
      stage TEXT NOT NULL CHECK (stage IN ('Nuevo','Contactado','Cotizado','Negociación','Ganado','Perdido')),
      estimated_value_pen REAL NOT NULL DEFAULT 0 CHECK (estimated_value_pen >= 0),
      probability INTEGER NOT NULL DEFAULT 20 CHECK (probability BETWEEN 0 AND 100),
      owner_name TEXT NOT NULL,
      expected_close_date TEXT NOT NULL,
      source TEXT NOT NULL CHECK (source IN ('Ejecutivo Comercial','Portal B2B','Licitación Privada','Referido Industrial')),
      notes TEXT NOT NULL DEFAULT '',
      quote_id TEXT,
      order_id TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
      opportunity_id TEXT REFERENCES crm_opportunities(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      valid_until TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Borrador','Enviada','Aceptada','Rechazada','Vencida')),
      global_discount_percent REAL NOT NULL DEFAULT 0 CHECK (global_discount_percent BETWEEN 0 AND 50),
      tax_rate REAL NOT NULL DEFAULT 0.18 CHECK (tax_rate BETWEEN 0 AND 0.5),
      notes TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL CHECK (source IN ('Backoffice','Portal B2B')),
      converted_order_id TEXT
    );

    CREATE TABLE IF NOT EXISTS quote_items (
      id TEXT PRIMARY KEY,
      quote_id TEXT NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price_pen REAL NOT NULL CHECK (unit_price_pen >= 0),
      discount_percent REAL NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 50),
      UNIQUE (quote_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
      quote_id TEXT REFERENCES quotes(id) ON DELETE RESTRICT,
      quote_code TEXT,
      opportunity_id TEXT REFERENCES crm_opportunities(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      promised_date TEXT NOT NULL,
      actual_delivery_date TEXT,
      status TEXT NOT NULL CHECK (status IN ('Pendiente','Confirmado','Preparación','Despachado','Entregado','Cancelado')),
      warehouse TEXT NOT NULL CHECK (warehouse IN ('Lima Ate Central','Callao Logístico','Arequipa Sur')),
      shipping_address TEXT NOT NULL,
      subtotal_pen REAL NOT NULL CHECK (subtotal_pen >= 0),
      discount_pen REAL NOT NULL CHECK (discount_pen >= 0),
      tax_pen REAL NOT NULL CHECK (tax_pen >= 0),
      total_pen REAL NOT NULL CHECK (total_pen >= 0)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS orders_quote_id_unique_idx
      ON orders (quote_id) WHERE quote_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price_pen REAL NOT NULL CHECK (unit_price_pen >= 0),
      discount_percent REAL NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 50),
      UNIQUE (order_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS order_timeline_events (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('Pendiente','Confirmado','Preparación','Despachado','Entregado','Cancelado')),
      timestamp TEXT NOT NULL,
      actor TEXT NOT NULL,
      note TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('RESERVA','LIBERACION','DESPACHO','AJUSTE_POSITIVO','AJUSTE_NEGATIVO')),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      physical_before INTEGER NOT NULL CHECK (physical_before >= 0),
      physical_after INTEGER NOT NULL CHECK (physical_after >= 0),
      reserved_before INTEGER NOT NULL CHECK (reserved_before >= 0),
      reserved_after INTEGER NOT NULL CHECK (reserved_after >= 0),
      reason TEXT NOT NULL,
      actor_id TEXT,
      actor_name TEXT NOT NULL,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      CHECK (reserved_after <= physical_after)
    );

    CREATE TABLE IF NOT EXISTS import_shipments (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      supplier_name TEXT NOT NULL,
      origin_country TEXT NOT NULL,
      incoterm TEXT NOT NULL CHECK (incoterm IN ('FOB','CIF','EXW')),
      destination_port TEXT NOT NULL,
      exchange_rate_pen REAL NOT NULL CHECK (exchange_rate_pen > 0),
      fob_usd REAL NOT NULL CHECK (fob_usd > 0),
      freight_usd REAL NOT NULL DEFAULT 0 CHECK (freight_usd >= 0),
      insurance_usd REAL NOT NULL DEFAULT 0 CHECK (insurance_usd >= 0),
      customs_usd REAL NOT NULL DEFAULT 0 CHECK (customs_usd >= 0),
      other_logistics_usd REAL NOT NULL DEFAULT 0 CHECK (other_logistics_usd >= 0),
      status TEXT NOT NULL CHECK (status IN ('En tránsito','En aduana','Nacionalizado','En almacén')),
      eta_date TEXT NOT NULL,
      arrival_date TEXT,
      item_summary TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      actor_id TEXT,
      actor_role TEXT NOT NULL,
      actor_email TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      time_ago TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0 CHECK (read IN (0, 1)),
      target_route TEXT NOT NULL,
      client_id TEXT REFERENCES clients(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_client_id ON orders (client_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status, created_at);
    CREATE INDEX IF NOT EXISTS idx_quotes_client_id ON quotes (client_id);
    CREATE INDEX IF NOT EXISTS idx_crm_client_id ON crm_opportunities (client_id);
    CREATE INDEX IF NOT EXISTS idx_inv_mov_product ON inventory_movements (product_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_inv_mov_order ON inventory_movements (order_id);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs (entity_type, entity_id, created_at);
  `);
}
