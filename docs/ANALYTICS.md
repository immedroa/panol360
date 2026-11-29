# Analítica y KPIs Persistidos — EL PAÑOL 360

Todos los indicadores ejecutivos en **Dashboard** (`src/pages/DashboardPage.tsx`) y **Reportes** (`src/pages/ReportsPage.tsx`) se calculan en tiempo real mediante [`computePersistedAnalytics`](../src/domain/analytics.ts) exclusivamente sobre registros persistidos (`orders`, `products`, `quotes`, `import_shipments`), sin series ni métricas *hardcoded*.

---

## 1. Catálogo oficial de KPIs (`KPI_DEFINITIONS`)

| ID | Indicador | Fórmula exacta | Origen persistido | Meta referencial | Tratamiento sin datos / divisor cero |
| --- | --- | --- | --- | --- | --- |
| `period_sales` | Ventas del periodo (PEN) | `SUM(orders.total_pen)` donde `status <> 'Cancelado'` y `created_at ∈ [desde, hasta]` | `orders (total_pen, status, created_at)` | Referencia comercial | Retorna `0` cuando no hay pedidos válidos en el rango |
| `sales_growth` | Crecimiento de ventas (%) | `((Ventas_actual - Ventas_periodo_anterior) / NULLIF(Ventas_periodo_anterior, 0)) × 100` | `orders` (ventana actual vs. ventana equivalente previa) | **≥ 15.0 %** | Retorna `null` -> UI muestra **`Sin datos`** |
| `active_orders` | Pedidos activos | `COUNT(orders)` donde `status NOT IN ('Entregado', 'Cancelado')` | `orders (status)` | Flujo operativo vigente | Retorna `0` si todos están cerrados |
| `critical_stock` | Productos con stock crítico | `COUNT(products)` donde `(physical_stock - reserved_stock) <= min_stock` | `products (physical_stock, reserved_stock, min_stock)` | `0` SKUs críticos | Incluye estados `Crítico` y `Sin stock` |
| `otif` | Entregas puntuales (OTIF %) | `(Entregas con actual_delivery_date <= promised_date / NULLIF(Total entregas en periodo, 0)) × 100` | `orders (status = 'Entregado', promised_date, actual_delivery_date)` | **≥ 95.0 %** | Retorna `null` -> UI muestra **`Sin datos`** |
| `import_surcharge` | Sobrecosto de importación (%) | `(SUM(flete + seguro + aduana + otros USD) / NULLIF(SUM(fob_usd), 0)) × 100` | `import_shipments (fob_usd, freight_usd, insurance_usd, customs_usd, other_logistics_usd)` | **≤ 10.0 %** | Retorna `null` -> UI muestra **`Sin datos`** |
| `quote_conversion` | Conversión de cotizaciones (%) | `(Cotizaciones status = 'Aceptada' OR converted_order_id IS NOT NULL) / NULLIF(Total cotizaciones en periodo, 0) × 100` | `quotes (status, converted_order_id, created_at)` | Efectividad comercial | Retorna `null` -> UI muestra **`Sin datos`** |

---

## 2. Filtros de periodo (`AnalyticsPeriodPreset`)

`resolvePeriodRange` calcula las ventanas actual y comparativa usando fechas ISO en zona `America/Lima`:

- **`this_month` ("Este mes")**: desde el día 1 del mes en curso hasta `referenceDateISO`; compara contra el mes calendario inmediato anterior.
- **`3m` ("Últimos 3 meses")**: últimos 3 meses calendario completos incluyendo el actual; compara contra el trimestre previo.
- **`6m` ("Últimos 6 meses")**: últimos 6 meses calendario; compara contra los 6 meses previos.
- **`all` ("Histórico completo")**: sin acotación inferior/superior; el crecimiento compara el último mes con ventas registradas frente al mes inmediatamente anterior con ventas.
- **`custom`**: rango personalizado `[fromDate, toDate]` con ventana previa equivalente en días calendario.

---

## 3. Series derivadas para gráficos

- **Evolución mensual (`monthlySeries`)**: agrupa dinámicamente los meses (`YYYY-MM`) presentes en pedidos e importaciones filtrados, calculando `salesPEN`, `targetSalesPEN` (`+15 %` respecto al mes previo), `ordersCount`, `onTimeRatePercent` e `importSurchargePercent`.
- **Ventas por categoría (`salesByCategory`)**: suma el monto neto (`quantity * unitPricePEN * (1 - discountPercent / 100)`) y unidades por categoría de producto a partir de las líneas de `orders` no cancelados dentro del periodo seleccionado.

---

## 4. Reglas de inventario derivadas

Definidas en [`src/domain/calculations.ts`](../src/domain/calculations.ts):

- **Stock disponible**: `MAX(0, physicalStock - reservedStock)`
- **Estado de inventario (`getInventoryStatus`)**:
  - `available <= 0` → **`Sin stock`**
  - `available <= minStock` → **`Crítico`**
  - `available <= ceil(minStock * 1.5)` → **`Bajo`**
  - En otro caso → **`Óptimo`**
- **Costeo de importación (`calculateImportLandedCost`)**:
  - `logisticsCostsUSD = freightUSD + insuranceUSD + customsUSD + otherLogisticsUSD`
  - `landedUSD = fobUSD + logisticsCostsUSD`
  - `landedPEN = landedUSD * exchangeRatePEN`
  - `surchargePercent = (logisticsCostsUSD / fobUSD) * 100` (o `0` si `fobUSD <= 0`)
