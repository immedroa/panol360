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
  ('00000000-0000-4000-8000-000000000206', 'EP-IZA-5011', 'Tecles Eléctricos de Cadena 2 Toneladas Trifásico', 'Kito Industrial', 'Izaje y Carga', 5890.00, 3, 3, 3, 'Callao Logístico', 'Equipo', 5, null, false, 'Cadena grado 80 de 6m y freno electromagnético IP65.', true)
on conflict (id) do nothing;

insert into public.import_shipments (id, code, supplier_name, origin_country, incoterm, destination_port, exchange_rate_pen, fob_usd, freight_usd, insurance_usd, customs_usd, other_logistics_usd, status, eta_date, arrival_date, item_summary)
values
  ('00000000-0000-4000-8000-000000000601', 'IMP-2026-019', 'Stuttgart Tooling GmbH', 'Alemania', 'FOB', 'Puerto del Callao', 3.74, 68500, 2950, 620, 2150, 680, 'En almacén', '2026-11-12', '2026-11-11', 'Torquímetros digitales ISO 6789 y niveles láser 360° (85 und.)'),
  ('00000000-0000-4000-8000-000000000602', 'IMP-2026-020', 'Osaka Precision Machinery Co.', 'Japón', 'FOB', 'Puerto del Callao', 3.75, 52400, 4480, 580, 1940, 710, 'En aduana', '2026-11-28', null, 'Tecles eléctricos de cadena 2T y polipastos de izaje (24 equipos)')
on conflict (id) do nothing;
