import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth';

export function isDemoModeEnabled(): boolean {
  if (process.env.APP_ENV === 'production') {
    return process.env.ENABLE_DEMO_SEED === 'true';
  }
  return process.env.ENABLE_DEMO_SEED !== 'false';
}

export function seedDemoDatabase(db: DatabaseSync, options?: { forceReset?: boolean }): boolean {
  if (!isDemoModeEnabled()) {
    return false;
  }

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM products').get() as { cnt: number };
  if (countRow.cnt > 0 && !options?.forceReset) {
    return false;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    if (options?.forceReset) {
      db.exec(`
        DELETE FROM audit_logs;
        DELETE FROM notifications;
        DELETE FROM inventory_movements;
        DELETE FROM order_timeline_events;
        DELETE FROM order_items;
        DELETE FROM orders;
        DELETE FROM quote_items;
        DELETE FROM quotes;
        DELETE FROM crm_opportunities;
        DELETE FROM import_shipments;
        DELETE FROM users;
        DELETE FROM products;
        DELETE FROM clients;
      `);
    }

    // 1. Clients
    const insertClient = db.prepare(`
      INSERT INTO clients (
        id, ruc, business_name, trade_name, sector, city, address,
        contact_name, contact_role, contact_email, contact_phone,
        credit_limit_pen, payment_terms, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const clients: [string, string, string, string, string, string, string, string, string, string, string, number, string, string, string][] = [
      ['cli-01', '20548921034', 'Constructora Andina del Sur S.A.C.', 'Constructora Andina Sur', 'Construcción', 'Lima', 'Av. Los Frutales 482, Ate, Lima', 'Área de Compras Técnicas (Demo)', 'Jefatura de Logística', 'compras.demo@andinadelsur.example', '(01) 555-0142', 180000, 'Crédito 30 días', 'Activo', '2025-03-14'],
      ['cli-02', '20601944218', 'Minera Cordillera Alta S.A.', 'Minera Cordillera Alta', 'Minería', 'Arequipa', 'Parque Industrial Río Seco Mz. D Lt. 12, Arequipa', 'Gerencia de Abastecimiento (Demo)', 'Superintendencia Mantenimiento', 'abastecimiento.demo@cordilleraalta.example', '(054) 555-0188', 320000, 'Crédito 45 días', 'Activo', '2024-11-08'],
      ['cli-03', '20512839401', 'Estructuras Metalmecánicas Pacífico S.A.C.', 'Metalmecánica Pacífico', 'Metalmecánica', 'Callao', 'Av. Néstor Gambetta Km 4.5, Callao', 'Coordinación de Planta (Demo)', 'Jefe de Taller Industrial', 'planta.demo@metpacifico.example', '(01) 555-0167', 140000, 'Crédito 30 días', 'Activo', '2025-01-20'],
      ['cli-04', '20608451923', 'Energía & Montajes del Norte S.A.C.', 'Energía Montajes Norte', 'Energía', 'Trujillo', 'Zona Industrial La Esperanza Lt. 8, Trujillo', 'Compras Proyectos (Demo)', 'Analista Senior de Compras', 'proyectos.demo@energianorte.example', '(044) 555-0123', 110000, 'Crédito 30 días', 'Activo', '2025-06-02'],
      ['cli-05', '20593481205', 'Agroindustrial Valle Verde S.A.', 'Agroindustrial Valle Verde', 'Agroindustria', 'Ica', 'Carretera Panamericana Sur Km 298, Ica', 'Mantenimiento Agrícola (Demo)', 'Supervisor de Maquinaria', 'mantenimiento.demo@valleverde.example', '(056) 555-0194', 85000, 'Contado / 15 días', 'Activo', '2025-08-19'],
      ['cli-06', '20611028374', 'Ingeniería & Perforación Altiplano S.R.L.', 'Perforación Altiplano', 'Minería', 'Arequipa', 'Av. Parra 318, Yanahuara, Arequipa', 'Operaciones Campo (Demo)', 'Coordinador Logístico', 'campo.demo@altiplanoing.example', '(054) 555-0155', 95000, 'Crédito 15 días', 'En revisión', '2026-02-11'],
      ['cli-07', '20539014822', 'Astilleros y Servicios Portuarios Grau S.A.C.', 'Servicios Portuarios Grau', 'Metalmecánica', 'Callao', 'Jr. Contralmirante Mora 612, Callao', 'Logística Naval (Demo)', 'Jefe de Suministros', 'suministros.demo@grauportuario.example', '(01) 555-0179', 160000, 'Crédito 30 días', 'Activo', '2025-04-27'],
      ['cli-08', '20604719856', 'Consorcio Vial Sierra Central S.A.C.', 'Consorcio Vial Central', 'Construcción', 'Huancayo', 'Av. Ferrocarril 1120, El Tambo, Huancayo', 'Procura Obra (Demo)', 'Encargado de Adquisiciones', 'procura.demo@vialcentral.example', '(064) 555-0112', 120000, 'Contado comercial', 'Inactivo', '2024-09-30'],
    ];
    for (const c of clients) insertClient.run(...c);

    // 2. Demo Users (salted scrypt hashes stored strictly server-side)
    const insertUser = db.prepare(`
      INSERT INTO users (id, email, password_hash, full_name, role, client_id, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertUser.run('usr-admin', 'admin@elpanol.demo', hashPassword('Admin360!'), 'Dirección Operativa (Admin)', 'admin', null, '2026-01-10T09:00:00-05:00');
    insertUser.run('usr-comercial', 'comercial@elpanol.demo', hashPassword('Comercial360!'), 'Jefatura Comercial B2B', 'comercial', null, '2026-01-10T09:00:00-05:00');
    insertUser.run('usr-logistica', 'logistica@elpanol.demo', hashPassword('Logistica360!'), 'Supervisión Logística y Almacén', 'logistica', null, '2026-01-10T09:00:00-05:00');
    insertUser.run('usr-b2b-01', 'compras@andinadelsur.demo', hashPassword('Cliente360!'), 'Constructora Andina Sur · Compras', 'cliente_b2b', 'cli-01', '2026-01-10T09:00:00-05:00');
    insertUser.run('usr-b2b-02', 'compras@cordilleraalta.demo', hashPassword('Cliente360!'), 'Minera Cordillera Alta · Abastecimiento', 'cliente_b2b', 'cli-02', '2026-01-10T09:00:00-05:00');

    // 3. Products
    const insertProduct = db.prepare(`
      INSERT INTO products (
        id, sku, name, brand, category, unit_price_pen,
        physical_stock, reserved_stock, min_stock, warehouse,
        unit_of_measure, lead_time_days, image_url, image_crop_zoom,
        technical_summary, specs_json, featured_b2b
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const products: [string, string, string, string, string, number, number, number, number, string, string, number, string | null, number, string, string, number][] = [
      ['prod-01', 'EP-HEL-1042', 'Rotomartillo Inalámbrico SDS-Plus 20V Brushless', 'Bosch Industrial', 'Herramientas Eléctricas', 1480, 24, 6, 8, 'Lima Ate Central', 'Unidad', 2, '/src/assets/images/tool_rotary_hammer_1795970380953.jpg', 1, 'Energía de impacto 2.6 J, motor sin escobillas de alto torque, control antivibración y doble batería 5.0 Ah.', JSON.stringify({ Voltaje: '20V Litio-Ion (5.0 Ah)', 'Energía de impacto': '2.6 Joules', Encastre: 'SDS-Plus industrial', Peso: '3.2 kg con batería' }), 1],
      ['prod-02', 'EP-HEL-1088', 'Amoladora Angular Industrial 7" 2400W Brushless', 'Makita Pro', 'Herramientas Eléctricas', 890, 9, 5, 6, 'Lima Ate Central', 'Unidad', 2, '/src/assets/images/tool_angle_grinder_1795970380955.jpg', 0, 'Carcasa de engranajes en aluminio fundido, arranque suave, freno electrónico y guarda de acero reforzado.', JSON.stringify({ Potencia: '2400 W / 220V 60Hz', 'Diámetro de disco': '180 mm (7")', Velocidad: '8,500 RPM', Protección: 'Freno rápido + anti-rearranque' }), 1],
      ['prod-03', 'EP-MED-2015', 'Torquímetro Digital Calibrado 1/2" (20–200 Nm)', 'Gedore Precision', 'Medición y Torque', 2150, 10, 2, 5, 'Callao Logístico', 'Unidad', 3, '/src/assets/images/tool_torque_wrench_1795970382047.jpg', 0, 'Precisión certificada ±1.5% bajo norma ISO 6789, alerta sonora/LED y registro de 50 mediciones en memoria.', JSON.stringify({ Rango: '20 – 200 Nm', Cuadrante: '1/2" Cromo Vanadio', Precisión: '±1.5% (ISO 6789)', Calibración: 'Certificado trazable incluido' }), 1],
      ['prod-04', 'EP-SOL-3010', 'Soldadora Inverter Industrial MIG/TIG/MMA 250A', 'ESAB Heavy', 'Soldadura Industrial', 4650, 14, 3, 4, 'Callao Logístico', 'Equipo', 3, '/src/assets/images/tool_welding_inverter_1795970382406.jpg', 0, 'Tecnología IGBT trifásica/monofásica con ciclo de trabajo 60% a 250A, incluye antorcha MIG 3m y pinza masa.', JSON.stringify({ Amperaje: '20 – 250 A regulable', 'Ciclo de trabajo': '60% a 250A (40 °C)', Procesos: 'MIG / MAG / Lift-TIG / MMA', Alimentación: '220V / 380V bi-voltaje' }), 1],
      ['prod-05', 'EP-AIR-4022', 'Compresor Industrial Doble Pistón 100L 3HP', 'Ingersoll Works', 'Aire Comprimido', 3290, 8, 2, 4, 'Arequipa Sur', 'Equipo', 4, '/src/assets/images/tool_air_compressor_1795970384874.jpg', 0, 'Cabezal en V de hierro fundido lubricado, tanque horizontal certificado ASME 100L y manómetros duales de bronce.', JSON.stringify({ Motor: '3.0 HP / 220V 60Hz', Tanque: '100 Litros horizontal', 'Presión máxima': '116 PSI (8 bar)', Caudal: '12.4 CFM efectivos' }), 1],
      ['prod-06', 'EP-IZA-5011', 'Tecles Eléctricos de Cadena 2 Toneladas Trifásico', 'Kito Industrial', 'Izaje y Carga', 5890, 3, 3, 3, 'Callao Logístico', 'Equipo', 5, null, 0, 'Cadena grado 80 templada de 6 metros, freno electromagnético de seguridad y botonera IP65 con parada de emergencia.', JSON.stringify({ Capacidad: '2,000 kg (2 Ton)', Izaje: '6 metros cadena G80', Alimentación: '380V Trifásico 60Hz', Protección: 'IP65 con limitador de carga' }), 1],
      ['prod-07', 'EP-COR-6004', 'Juego de Discos Diamantados Segmentados 9" (Pack x10)', 'Norton Pro', 'Corte y Abrasivos', 640, 42, 8, 12, 'Lima Ate Central', 'Pack x10', 1, null, 0, 'Banda diamantada soldada por láser para corte en seco y húmedo de concreto armado, granito y mampostería estructural.', JSON.stringify({ Diámetro: '230 mm (9")', 'Eje central': '22.23 mm', Aplicación: 'Concreto armado y piedra', Presentación: 'Caja industrial x10 unidades' }), 0],
      ['prod-08', 'EP-MED-2040', 'Nivel Láser Autonivelante 360° Haz Verde 3 Planos', 'Bosch Industrial', 'Medición y Torque', 1920, 11, 3, 5, 'Arequipa Sur', 'Unidad', 3, null, 0, 'Alcance de 30m (120m con receptor), diodo verde de alta visibilidad en obra, carcasa sellada IP54 con maletín.', JSON.stringify({ Alcance: '30 m / 120 m con receptor', Precisión: '±0.2 mm/m', Planos: '3 líneas 360°', Protección: 'IP54 contra polvo y salpicaduras' }), 0],
      ['prod-09', 'EP-HEL-1120', 'Llave de Impacto Neumática 1" Alto Torque 2400 Nm', 'Ingersoll Works', 'Aire Comprimido', 2780, 9, 4, 4, 'Arequipa Sur', 'Unidad', 3, null, 0, 'Diseñada para mantenimiento de flota minera pesada y camiones de acarreo, mecanismo twin-hammer reforzado.', JSON.stringify({ 'Torque máximo': '2,400 Nm en reversa', Cuadrante: '1" yunque extendido 6"', 'Consumo aire': '10.5 CFM a 90 PSI', Peso: '9.8 kg' }), 0],
      ['prod-10', 'EP-SOL-3044', 'Careta Electrónica de Soldar Fotosensible TrueColor DIN 5-13', 'ESAB Heavy', 'Soldadura Industrial', 520, 35, 5, 10, 'Lima Ate Central', 'Unidad', 1, null, 0, '4 sensores de arco independientes, tiempo de oscurecimiento 1/25,000 s, modo esmerilado y arnés ergonómico.', JSON.stringify({ 'Rango DIN': 'DIN 5–9 / 9–13', Sensores: '4 sensores ópticos', 'Área visión': '100 × 60 mm', Certificación: 'ANSI Z87.1 / EN 379' }), 0],
      ['prod-11', 'EP-IZA-5048', 'Eslinga Plana de Poliéster 4 Ton × 4m (Factor 7:1)', 'Kito Industrial', 'Izaje y Carga', 215, 58, 12, 20, 'Callao Logístico', 'Unidad', 1, null, 0, 'Tejido de poliéster de alta tenacidad con ojales reforzados y etiqueta protegida con trazabilidad de lote.', JSON.stringify({ 'Carga vertical': '4,000 kg', Longitud: '4 metros', 'Factor seguridad': '7:1 (EN 1492-1)', Ancho: '120 mm doble capa' }), 0],
      ['prod-12', 'EP-COR-6031', 'Cortadora Tronzadora de Metales 14" 2300W Industrial', 'Makita Pro', 'Corte y Abrasivos', 1190, 16, 4, 6, 'Lima Ate Central', 'Unidad', 2, null, 0, 'Prensa de ajuste rápido para perfiles estructurales hasta 115mm, base de acero estampado y deflector de chispas.', JSON.stringify({ Potencia: '2,300 W', Disco: '355 mm (14")', 'Velocidad libre': '3,800 RPM', 'Corte en 90°': 'Hasta 115 mm tubo redondo' }), 0],
    ];
    for (const p of products) insertProduct.run(...p);

    // 4. CRM Opportunities
    const insertOpp = db.prepare(`
      INSERT INTO crm_opportunities (
        id, code, title, client_id, stage, estimated_value_pen, probability,
        owner_name, expected_close_date, source, notes, quote_id, order_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const opps: [string, string, string, string, string, number, number, string, string, string, string, string | null, string | null, string][] = [
      ['opp-01', 'CRM-2026-101', 'Renovación de equipos de soldadura planta Callao', 'cli-03', 'Negociación', 31069.4, 75, 'Ejecutivo B2B Lima', '2026-12-10', 'Ejecutivo Comercial', 'Requiere demostración técnica y entrega parcial en 2 lotes.', 'cot-02', null, '2026-11-28'],
      ['opp-02', 'CRM-2026-102', 'Lote de torquímetros calibrados para parada de planta', 'cli-02', 'Cotizado', 26520.99, 60, 'Ejecutivo B2B Sur', '2026-12-08', 'Licitación Privada', 'Cotización COT-2026-041 enviada con certificados ISO 6789.', 'cot-01', null, '2026-11-27'],
      ['opp-03', 'CRM-2026-103', 'Equipamiento de cuadrillas obra infraestructura sur', 'cli-01', 'Ganado', 24242.63, 100, 'Ejecutivo B2B Lima', '2026-11-22', 'Portal B2B', 'Cotización aceptada y convertida en pedido operativo.', 'cot-03', 'ord-01', '2026-11-22'],
      ['opp-04', 'CRM-2026-104', 'Compresores y herramientas neumáticas taller Ica', 'cli-05', 'Contactado', 29400, 35, 'Ejecutivo B2B Lima', '2026-12-18', 'Portal B2B', 'Se coordinó relevamiento técnico para dimensionamiento de aire.', null, null, '2026-11-26'],
      ['opp-05', 'CRM-2026-105', 'Tecles de cadena y eslingas certificadas muelle 4', 'cli-07', 'Nuevo', 41600, 20, 'Ejecutivo B2B Callao', '2026-12-22', 'Referido Industrial', 'Solicitud inicial recibida; validar fecha de reposición en almacén Callao.', null, null, '2026-11-29'],
      ['opp-06', 'CRM-2026-106', 'Instrumentos láser y herramientas de montaje subestación', 'cli-04', 'Cotizado', 18802.59, 55, 'Ejecutivo B2B Norte', '2026-12-14', 'Licitación Privada', 'Pendiente aprobación presupuestal de gerencia de proyectos.', 'cot-04', null, '2026-11-25'],
      ['opp-07', 'CRM-2026-107', 'Kit mantenimiento pesado perforadoras Arequipa', 'cli-06', 'Negociación', 31200, 70, 'Ejecutivo B2B Sur', '2026-12-06', 'Ejecutivo Comercial', 'Evaluando ampliación de línea de crédito comercial a 30 días.', null, null, '2026-11-28'],
      ['opp-08', 'CRM-2026-108', 'Reposición anual discos abrasivos y corte estructural', 'cli-08', 'Perdido', 19800, 0, 'Ejecutivo B2B Lima', '2026-11-15', 'Ejecutivo Comercial', 'Cliente postergó proyecto vial hasta el Q1 2027.', 'cot-06', null, '2026-11-16'],
    ];
    for (const o of opps) insertOpp.run(...o);

    // 5. Quotes & Quote Items
    const insertQuote = db.prepare(`
      INSERT INTO quotes (
        id, code, client_id, opportunity_id, created_at, valid_until, status,
        global_discount_percent, tax_rate, notes, source, converted_order_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertQuoteItem = db.prepare(`
      INSERT INTO quote_items (id, quote_id, product_id, sku, product_name, quantity, unit_price_pen, discount_percent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const quotes: [string, string, string, string | null, string, string, string, number, number, string, string, string | null][] = [
      ['cot-01', 'COT-2026-041', 'cli-02', 'opp-02', '2026-11-24', '2026-12-04', 'Aceptada', 2, 0.18, 'Entrega en almacén Arequipa Sur con certificados de calibración.', 'Backoffice', null],
      ['cot-02', 'COT-2026-042', 'cli-03', 'opp-01', '2026-11-26', '2026-12-06', 'Enviada', 0, 0.18, 'Incluye inducción operativa en planta Callao.', 'Backoffice', null],
      ['cot-03', 'COT-2026-043', 'cli-01', 'opp-03', '2026-11-21', '2026-12-01', 'Aceptada', 3, 0.18, 'Solicitud originada en Portal B2B — despacho en obra Ate.', 'Portal B2B', 'ord-01'],
      ['cot-04', 'COT-2026-044', 'cli-04', 'opp-06', '2026-11-28', '2026-12-08', 'Borrador', 0, 0.18, 'Pendiente validar costo de flete Lima–Trujillo antes de emitir.', 'Backoffice', null],
      ['cot-05', 'COT-2026-038', 'cli-05', null, '2026-11-10', '2026-11-20', 'Vencida', 0, 0.18, 'Vigencia comercial expirada; requiere actualización de lista.', 'Portal B2B', null],
      ['cot-06', 'COT-2026-039', 'cli-08', 'opp-08', '2026-11-12', '2026-11-22', 'Rechazada', 0, 0.18, 'Obra reprogramada por el cliente para el siguiente trimestre.', 'Backoffice', null],
    ];
    for (const q of quotes) insertQuote.run(...q);

    const quoteItems: [string, string, string, string, string, number, number, number][] = [
      ['qi-01', 'cot-01', 'prod-03', 'EP-MED-2015', 'Torquímetro Digital Calibrado 1/2" (20–200 Nm)', 6, 2150, 5],
      ['qi-02', 'cot-01', 'prod-09', 'EP-HEL-1120', 'Llave de Impacto Neumática 1" Alto Torque 2400 Nm', 4, 2780, 4],
      ['qi-03', 'cot-02', 'prod-04', 'EP-SOL-3010', 'Soldadora Inverter Industrial MIG/TIG/MMA 250A', 5, 4650, 6],
      ['qi-04', 'cot-02', 'prod-10', 'EP-SOL-3044', 'Careta Electrónica de Soldar Fotosensible TrueColor DIN 5-13', 10, 520, 5],
      ['qi-05', 'cot-03', 'prod-01', 'EP-HEL-1042', 'Rotomartillo Inalámbrico SDS-Plus 20V Brushless', 10, 1480, 5],
      ['qi-06', 'cot-03', 'prod-02', 'EP-HEL-1088', 'Amoladora Angular Industrial 7" 2400W Brushless', 8, 890, 0],
      ['qi-07', 'cot-04', 'prod-08', 'EP-MED-2040', 'Nivel Láser Autonivelante 360° Haz Verde 3 Planos', 6, 1920, 3],
      ['qi-08', 'cot-04', 'prod-12', 'EP-COR-6031', 'Cortadora Tronzadora de Metales 14" 2300W Industrial', 4, 1190, 0],
      ['qi-09', 'cot-05', 'prod-05', 'EP-AIR-4022', 'Compresor Industrial Doble Pistón 100L 3HP', 3, 3290, 4],
      ['qi-10', 'cot-06', 'prod-07', 'EP-COR-6004', 'Juego de Discos Diamantados Segmentados 9" (Pack x10)', 20, 640, 8],
    ];
    for (const qi of quoteItems) insertQuoteItem.run(...qi);

    // 6. Orders (Jun 2026 - Nov 2026 persisted records powering Analytics & BI)
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        id, code, client_id, quote_id, quote_code, opportunity_id, created_at,
        promised_date, actual_delivery_date, status, warehouse, shipping_address,
        subtotal_pen, discount_pen, tax_pen, total_pen
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (id, order_id, product_id, sku, product_name, quantity, unit_price_pen, discount_percent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertTimeline = db.prepare(`
      INSERT INTO order_timeline_events (id, order_id, status, timestamp, actor, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const seedOrders: {
      row: [string, string, string, string | null, string | null, string | null, string, string, string | null, string, string, string, number, number, number, number];
      items: [string, string, string, number, number, number][];
      timeline: [string, string, string, string][];
    }[] = [
      {
        row: ['ord-01', 'PED-2026-184', 'cli-01', 'cot-03', 'COT-2026-043', 'opp-03', '2026-11-22', '2026-12-01', null, 'Despachado', 'Lima Ate Central', 'Av. Los Frutales 482, Ate, Lima', 20544.6, 1375.4, 3698.03, 24242.63],
        items: [
          ['prod-01', 'EP-HEL-1042', 'Rotomartillo Inalámbrico SDS-Plus 20V Brushless', 10, 1480, 5],
          ['prod-02', 'EP-HEL-1088', 'Amoladora Angular Industrial 7" 2400W Brushless', 8, 890, 0],
        ],
        timeline: [
          ['Pendiente', '2026-11-22T09:15:00-05:00', 'Portal B2B / Comercial', 'Pedido generado a partir de cotización aprobada COT-2026-043.'],
          ['Confirmado', '2026-11-22T11:40:00-05:00', 'Créditos y Cobranzas', 'Línea de crédito comercial validada (30 días).'],
          ['Preparación', '2026-11-24T08:30:00-05:00', 'Almacén Lima Ate Central', 'Picking completado y verificación de números de serie.'],
          ['Despachado', '2026-11-28T14:20:00-05:00', 'Distribución Lima', 'Unidad de reparto en ruta con guía de remisión interna GR-00481.'],
        ],
      },
      {
        row: ['ord-02', 'PED-2026-185', 'cli-03', null, null, null, '2026-11-25', '2026-12-03', null, 'Preparación', 'Callao Logístico', 'Av. Néstor Gambetta Km 4.5, Callao', 16372.5, 697.5, 2947.05, 19319.55],
        items: [
          ['prod-04', 'EP-SOL-3010', 'Soldadora Inverter Industrial MIG/TIG/MMA 250A', 3, 4650, 5],
          ['prod-10', 'EP-SOL-3044', 'Careta Electrónica de Soldar Fotosensible TrueColor DIN 5-13', 6, 520, 0],
        ],
        timeline: [
          ['Pendiente', '2026-11-25T10:05:00-05:00', 'Mesa Comercial', 'Orden de compra recibida del cliente.'],
          ['Confirmado', '2026-11-25T15:10:00-05:00', 'Operaciones Comerciales', 'Stock reservado en almacén Callao Logístico.'],
          ['Preparación', '2026-11-28T09:45:00-05:00', 'Almacén Callao Logístico', 'Embalaje industrial y prueba de encendido en curso.'],
        ],
      },
      {
        row: ['ord-03', 'PED-2026-186', 'cli-02', null, null, null, '2026-11-27', '2026-12-05', null, 'Confirmado', 'Arequipa Sur', 'Parque Industrial Río Seco Mz. D Lt. 12, Arequipa', 14503, 417, 2610.54, 17113.54],
        items: [
          ['prod-05', 'EP-AIR-4022', 'Compresor Industrial Doble Pistón 100L 3HP', 2, 3290, 0],
          ['prod-09', 'EP-HEL-1120', 'Llave de Impacto Neumática 1" Alto Torque 2400 Nm', 3, 2780, 5],
        ],
        timeline: [
          ['Pendiente', '2026-11-27T11:20:00-05:00', 'Ejecutivo B2B Sur', 'Pedido registrado con prioridad de mantenimiento minero.'],
          ['Confirmado', '2026-11-27T16:00:00-05:00', 'Control Logístico', 'Asignado a despacho programado desde sede Arequipa Sur.'],
        ],
      },
      {
        row: ['ord-04', 'PED-2026-187', 'cli-07', null, null, null, '2026-11-29', '2026-12-07', null, 'Pendiente', 'Callao Logístico', 'Jr. Contralmirante Mora 612, Callao', 2580, 0, 464.4, 3044.4],
        items: [
          ['prod-11', 'EP-IZA-5048', 'Eslinga Plana de Poliéster 4 Ton × 4m (Factor 7:1)', 12, 215, 0],
        ],
        timeline: [
          ['Pendiente', '2026-11-29T08:10:00-05:00', 'Mesa Comercial', 'En espera de validación documental y programación de despacho.'],
        ],
      },
      {
        row: ['ord-05', 'PED-2026-179', 'cli-01', null, null, null, '2026-11-05', '2026-11-11', '2026-11-10', 'Entregado', 'Lima Ate Central', 'Av. Los Frutales 482, Ate, Lima', 13880, 480, 2498.4, 16378.4],
        items: [
          ['prod-07', 'EP-COR-6004', 'Juego de Discos Diamantados Segmentados 9" (Pack x10)', 15, 640, 5],
          ['prod-12', 'EP-COR-6031', 'Cortadora Tronzadora de Metales 14" 2300W Industrial', 4, 1190, 0],
        ],
        timeline: [
          ['Pendiente', '2026-11-05T09:00:00-05:00', 'Portal B2B', 'Solicitud de reposición de abrasivos recibida.'],
          ['Confirmado', '2026-11-05T11:30:00-05:00', 'Comercial Lima', 'Pedido aprobado.'],
          ['Preparación', '2026-11-07T08:45:00-05:00', 'Almacén Lima Ate Central', 'Embalado y rotulado.'],
          ['Despachado', '2026-11-09T10:15:00-05:00', 'Distribución Lima', 'Enviado a obra Ate.'],
          ['Entregado', '2026-11-10T15:30:00-05:00', 'Recepción Cliente', 'Conformidad firmada sin observaciones.'],
        ],
      },
      {
        row: ['ord-06', 'PED-2026-180', 'cli-02', null, null, null, '2026-11-07', '2026-11-14', '2026-11-13', 'Entregado', 'Arequipa Sur', 'Parque Industrial Río Seco Mz. D Lt. 12, Arequipa', 18430, 0, 3317.4, 21747.4],
        items: [
          ['prod-03', 'EP-MED-2015', 'Torquímetro Digital Calibrado 1/2" (20–200 Nm)', 5, 2150, 0],
          ['prod-08', 'EP-MED-2040', 'Nivel Láser Autonivelante 360° Haz Verde 3 Planos', 4, 1920, 0],
        ],
        timeline: [
          ['Confirmado', '2026-11-07T14:00:00-05:00', 'Comercial Sur', 'Orden confirmada.'],
          ['Entregado', '2026-11-13T16:10:00-05:00', 'Logística Arequipa', 'Entregado en fecha con certificados de calibración.'],
        ],
      },
      {
        row: ['ord-07', 'PED-2026-181', 'cli-04', null, null, null, '2026-11-09', '2026-11-15', '2026-11-17', 'Entregado', 'Lima Ate Central', 'Zona Industrial La Esperanza Lt. 8, Trujillo', 11780, 0, 2120.4, 13900.4],
        items: [
          ['prod-06', 'EP-IZA-5011', 'Tecles Eléctricos de Cadena 2 Toneladas Trifásico', 2, 5890, 0],
        ],
        timeline: [
          ['Confirmado', '2026-11-09T12:00:00-05:00', 'Comercial Norte', 'Despacho interprovincial programado.'],
          ['Entregado', '2026-11-17T11:20:00-05:00', 'Transporte Interprovincial', 'Retraso de 2 días por congestión en ruta Panamericana Norte.'],
        ],
      },
      {
        row: ['ord-08', 'PED-2026-182', 'cli-05', null, null, null, '2026-11-12', '2026-11-19', '2026-11-18', 'Entregado', 'Lima Ate Central', 'Carretera Panamericana Sur Km 298, Ica', 6580, 0, 1184.4, 7764.4],
        items: [
          ['prod-05', 'EP-AIR-4022', 'Compresor Industrial Doble Pistón 100L 3HP', 2, 3290, 0],
        ],
        timeline: [
          ['Confirmado', '2026-11-12T10:00:00-05:00', 'Comercial Sur Chico', 'Orden confirmada.'],
          ['Entregado', '2026-11-18T14:00:00-05:00', 'Distribución Sur', 'Entrega puntual en fundo Ica.'],
        ],
      },
      {
        row: ['ord-09', 'PED-2026-183', 'cli-03', null, null, null, '2026-11-14', '2026-11-21', '2026-11-20', 'Entregado', 'Callao Logístico', 'Av. Néstor Gambetta Km 4.5, Callao', 9300, 0, 1674, 10974],
        items: [
          ['prod-04', 'EP-SOL-3010', 'Soldadora Inverter Industrial MIG/TIG/MMA 250A', 2, 4650, 0],
        ],
        timeline: [
          ['Confirmado', '2026-11-14T09:40:00-05:00', 'Comercial Callao', 'Pedido aprobado.'],
          ['Entregado', '2026-11-20T12:15:00-05:00', 'Distribución Callao', 'Recepción conforme en planta.'],
        ],
      },
      {
        row: ['ord-10', 'PED-2026-176', 'cli-08', null, null, null, '2026-11-02', '2026-11-09', null, 'Cancelado', 'Lima Ate Central', 'Av. Ferrocarril 1120, El Tambo, Huancayo', 4450, 0, 801, 5251],
        items: [
          ['prod-02', 'EP-HEL-1088', 'Amoladora Angular Industrial 7" 2400W Brushless', 5, 890, 0],
        ],
        timeline: [
          ['Pendiente', '2026-11-02T10:30:00-05:00', 'Mesa Comercial', 'Pedido ingresado.'],
          ['Cancelado', '2026-11-04T16:45:00-05:00', 'Mesa Comercial', 'Anulado a solicitud del cliente por postergación de frente de obra.'],
        ],
      },
      // Historical delivered orders Jun-Oct 2026 so analytics derive 100% from persisted rows
      {
        row: ['ord-h01', 'PED-2026-141', 'cli-02', null, null, null, '2026-06-12', '2026-06-20', '2026-06-19', 'Entregado', 'Arequipa Sur', 'Parque Industrial Río Seco Mz. D Lt. 12, Arequipa', 46500, 0, 8370, 54870],
        items: [['prod-04', 'EP-SOL-3010', 'Soldadora Inverter Industrial MIG/TIG/MMA 250A', 10, 4650, 0]],
        timeline: [['Entregado', '2026-06-19T14:00:00-05:00', 'Logística Arequipa', 'Entrega histórica verificada en plazo.']],
      },
      {
        row: ['ord-h02', 'PED-2026-152', 'cli-01', null, null, null, '2026-07-15', '2026-07-22', '2026-07-21', 'Entregado', 'Lima Ate Central', 'Av. Los Frutales 482, Ate, Lima', 52040, 0, 9367.2, 61407.2],
        items: [
          ['prod-01', 'EP-HEL-1042', 'Rotomartillo Inalámbrico SDS-Plus 20V Brushless', 20, 1480, 0],
          ['prod-08', 'EP-MED-2040', 'Nivel Láser Autonivelante 360° Haz Verde 3 Planos', 12, 1920, 0],
        ],
        timeline: [['Entregado', '2026-07-21T15:00:00-05:00', 'Distribución Lima', 'Entrega histórica verificada en plazo.']],
      },
      {
        row: ['ord-h03', 'PED-2026-160', 'cli-03', null, null, null, '2026-08-18', '2026-08-25', '2026-08-24', 'Entregado', 'Callao Logístico', 'Av. Néstor Gambetta Km 4.5, Callao', 59120, 0, 10641.6, 69761.6],
        items: [
          ['prod-06', 'EP-IZA-5011', 'Tecles Eléctricos de Cadena 2 Toneladas Trifásico', 6, 5890, 0],
          ['prod-12', 'EP-COR-6031', 'Cortadora Tronzadora de Metales 14" 2300W Industrial', 20, 1190, 0],
        ],
        timeline: [['Entregado', '2026-08-24T11:30:00-05:00', 'Distribución Callao', 'Entrega histórica verificada en plazo.']],
      },
      {
        row: ['ord-h04', 'PED-2026-167', 'cli-02', null, null, null, '2026-09-14', '2026-09-21', '2026-09-20', 'Entregado', 'Arequipa Sur', 'Parque Industrial Río Seco Mz. D Lt. 12, Arequipa', 72480, 0, 13046.4, 85526.4],
        items: [
          ['prod-03', 'EP-MED-2015', 'Torquímetro Digital Calibrado 1/2" (20–200 Nm)', 16, 2150, 0],
          ['prod-09', 'EP-HEL-1120', 'Llave de Impacto Neumática 1" Alto Torque 2400 Nm', 14, 2780, 0],
        ],
        timeline: [['Entregado', '2026-09-20T16:15:00-05:00', 'Logística Arequipa', 'Entrega histórica verificada en plazo.']],
      },
      {
        row: ['ord-h05', 'PED-2026-172', 'cli-07', null, null, null, '2026-10-11', '2026-10-18', '2026-10-17', 'Entregado', 'Callao Logístico', 'Jr. Contralmirante Mora 612, Callao', 86200, 0, 15516, 101716],
        items: [
          ['prod-04', 'EP-SOL-3010', 'Soldadora Inverter Industrial MIG/TIG/MMA 250A', 12, 4650, 0],
          ['prod-05', 'EP-AIR-4022', 'Compresor Industrial Doble Pistón 100L 3HP', 8, 3290, 0],
          ['prod-10', 'EP-SOL-3044', 'Careta Electrónica de Soldar Fotosensible TrueColor DIN 5-13', 8, 520, 0],
        ],
        timeline: [['Entregado', '2026-10-17T12:00:00-05:00', 'Distribución Callao', 'Entrega histórica verificada en plazo.']],
      },
    ];

    for (const o of seedOrders) {
      insertOrder.run(...o.row);
      const orderId = o.row[0];
      o.items.forEach((it, idx) => {
        insertOrderItem.run(`oi-${orderId}-${idx + 1}`, orderId, ...it);
      });
      o.timeline.forEach((ev, idx) => {
        insertTimeline.run(`ev-${orderId}-${idx + 1}`, orderId, ...ev);
      });
    }

    // 7. Import Shipments
    const insertShipment = db.prepare(`
      INSERT INTO import_shipments (
        id, code, supplier_name, origin_country, incoterm, destination_port,
        exchange_rate_pen, fob_usd, freight_usd, insurance_usd, customs_usd,
        other_logistics_usd, status, eta_date, arrival_date, item_summary
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const shipments: [string, string, string, string, string, string, number, number, number, number, number, number, string, string, string | null, string][] = [
      ['imp-01', 'IMP-2026-019', 'Stuttgart Tooling GmbH', 'Alemania', 'FOB', 'Puerto del Callao', 3.74, 68500, 2950, 620, 2150, 680, 'En almacén', '2026-11-12', '2026-11-11', 'Torquímetros digitales ISO 6789 y niveles láser 360° (85 und.)'],
      ['imp-02', 'IMP-2026-020', 'Osaka Precision Machinery Co.', 'Japón', 'FOB', 'Puerto del Callao', 3.75, 52400, 4480, 580, 1940, 710, 'En aduana', '2026-11-28', null, 'Tecles eléctricos de cadena 2T y polipastos de izaje (24 equipos)'],
      ['imp-03', 'IMP-2026-021', 'Nordic Welding Systems AB', 'Suecia', 'CIF', 'Puerto del Callao', 3.74, 74000, 2800, 740, 2450, 590, 'Nacionalizado', '2026-10-21', '2026-10-21', 'Equipos inverter MIG/TIG 250A y caretas TrueColor (45 equipos)'],
      ['imp-04', 'IMP-2026-022', 'Midwest Pneumatic Corp.', 'Estados Unidos', 'FOB', 'Puerto del Callao', 3.76, 44800, 1980, 450, 1420, 460, 'En tránsito', '2026-12-09', null, 'Compresores doble pistón 100L y llaves neumáticas 1" (30 equipos)'],
      ['imp-05', 'IMP-2026-023', 'Taichung Industrial Abrasives Ltd.', 'Taiwán', 'FOB', 'Puerto del Callao', 3.75, 31200, 1180, 280, 940, 290, 'En tránsito', '2026-12-14', null, 'Discos diamantados 9" y cortadoras tronzadoras 14" (220 cajas)'],
    ];
    for (const s of shipments) insertShipment.run(...s);

    // 8. Initial Notifications
    const insertNotification = db.prepare(`
      INSERT INTO notifications (id, title, message, time_ago, read, target_route, client_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertNotification.run('not-01', 'Stock crítico en Tecles Eléctricos 2T', 'EP-IZA-5011 registra 0 unidades disponibles (3 reservadas) en Callao Logístico.', 'Hace 18 min', 0, 'inventario', null, '2026-11-29T11:40:00-05:00');
    insertNotification.run('not-02', 'Embarque IMP-2026-020 supera meta de sobrecosto', 'Sobrecosto estimado de 14.7% sobre FOB frente a la meta máxima de 10%.', 'Hace 1 hora', 0, 'importaciones', null, '2026-11-29T11:00:00-05:00');
    insertNotification.run('not-03', 'Cotización COT-2026-041 lista para pedido', 'Minera Cordillera Alta aprobó la propuesta por S/ 26,520.99.', 'Hace 3 horas', 0, 'cotizaciones', null, '2026-11-29T09:00:00-05:00');
    insertNotification.run('not-04', 'Pedido PED-2026-184 en ruta de despacho', 'Guía GR-00481 despachada hacia Constructora Andina del Sur.', 'Ayer', 1, 'pedidos', 'cli-01', '2026-11-28T14:20:00-05:00');

    // 9. Initial audit log entry
    db.prepare(`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, actor_id, actor_role, actor_email, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('aud-seed-01', 'SEED_DEMO_DATASET', 'system', 'initial', 'usr-admin', 'admin', 'system@elpanol.demo', JSON.stringify({ mode: 'academic_demo' }), '2026-11-29T08:00:00-05:00');

    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
