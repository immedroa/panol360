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
