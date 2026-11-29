import { getTodayLimaISO } from '../lib/utils';
import type {
  AppDataset,
  ImportShipment,
  KpiTargets,
  MonthlyMetricPoint,
  Order,
  Product,
  Quote,
} from '../types/domain';
import {
  calculateImportLandedCost,
  DEFAULT_KPI_TARGETS,
  getInventoryStatus,
  isOrderDeliveredOnTime,
} from './calculations';

export type AnalyticsPeriodPreset = 'this_month' | '3m' | '6m' | 'all' | 'custom';

export interface AnalyticsPeriodFilter {
  preset: AnalyticsPeriodPreset;
  fromDate?: string;
  toDate?: string;
  referenceDateISO?: string;
}

export interface CategorySalesPoint {
  category: string;
  amountPEN: number;
  units: number;
}

export interface KpiDefinitionMeta {
  id: string;
  name: string;
  formula: string;
  source: string;
  target: string;
}

export const KPI_DEFINITIONS: KpiDefinitionMeta[] = [
  {
    id: 'period_sales',
    name: 'Ventas del periodo (PEN)',
    formula: 'SUM(orders.total_pen) donde orders.status <> Cancelado y created_at ∈ [desde, hasta]',
    source: 'orders (total_pen, status, created_at)',
    target: 'Referencia comercial mensual',
  },
  {
    id: 'sales_growth',
    name: 'Crecimiento de ventas (%)',
    formula: '((Ventas_actual - Ventas_periodo_anterior) / NULLIF(Ventas_periodo_anterior, 0)) × 100',
    source: 'orders (comparativo ventana actual vs. ventana equivalente previa)',
    target: 'Meta ≥ 15.0%',
  },
  {
    id: 'active_orders',
    name: 'Pedidos activos',
    formula: "COUNT(orders) donde status IN ('Pendiente','Confirmado','Preparación','Despachado')",
    source: 'orders (status)',
    target: 'Flujo operativo vigente',
  },
  {
    id: 'critical_stock',
    name: 'Productos con stock crítico',
    formula: 'COUNT(products) donde (physical_stock - reserved_stock) <= min_stock',
    source: 'products (physical_stock, reserved_stock, min_stock)',
    target: '0 SKUs críticos',
  },
  {
    id: 'otif',
    name: 'Entregas puntuales (OTIF %)',
    formula: '(Entregas con actual_delivery_date <= promised_date / NULLIF(Total entregas en periodo, 0)) × 100',
    source: 'orders (status = Entregado, promised_date, actual_delivery_date)',
    target: 'Meta ≥ 95.0%',
  },
  {
    id: 'import_surcharge',
    name: 'Sobrecosto de importación (%)',
    formula: '(SUM(flete + seguro + aduana + otros USD) / NULLIF(SUM(fob_usd), 0)) × 100',
    source: 'import_shipments (fob_usd, freight_usd, insurance_usd, customs_usd, other_logistics_usd)',
    target: 'Meta ≤ 10.0%',
  },
  {
    id: 'quote_conversion',
    name: 'Conversión de cotizaciones (%)',
    formula: '(Cotizaciones convertidas a pedido o Aceptadas / NULLIF(Total cotizaciones en periodo, 0)) × 100',
    source: 'quotes (status, converted_order_id, created_at)',
    target: 'Efectividad comercial',
  },
];

export interface PersistedAnalyticsResult {
  range: { fromDate: string | null; toDate: string | null; label: string };
  periodSalesPEN: number;
  previousPeriodSalesPEN: number;
  salesGrowthPercent: number | null;
  activeOrdersCount: number;
  criticalStockCount: number;
  deliveredCount: number;
  onTimeCount: number;
  onTimeDeliveryPercent: number | null;
  shipmentsCount: number;
  averageImportSurchargePercent: number | null;
  quotesCount: number;
  quoteConversionRatePercent: number | null;
  ordersInPeriodCount: number;
  meetsGrowthTarget: boolean | null;
  meetsOnTimeTarget: boolean | null;
  meetsImportTarget: boolean | null;
  monthlySeries: MonthlyMetricPoint[];
  salesByCategory: CategorySalesPoint[];
}

const MONTH_ABBR_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'];

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const mIdx = Number(m) - 1;
  const abbr = MONTH_ABBR_ES[mIdx] ?? m;
  return `${abbr} ${y.slice(-2)}`;
}

function shiftMonthStart(isoDate: string, monthsDelta: number): string {
  const [y, m] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + monthsDelta, 1));
  return dt.toISOString().slice(0, 10);
}

function shiftDays(isoDate: string, daysDelta: number): string {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + daysDelta);
  return dt.toISOString().slice(0, 10);
}

export function resolvePeriodRange(filter: AnalyticsPeriodFilter): {
  fromDate: string | null;
  toDate: string | null;
  prevFromDate: string | null;
  prevToDate: string | null;
  label: string;
} {
  const ref = filter.referenceDateISO || getTodayLimaISO();
  const currentMonthStart = `${ref.slice(0, 7)}-01`;

  if (filter.preset === 'this_month') {
    const prevStart = shiftMonthStart(ref, -1);
    const prevEnd = shiftDays(currentMonthStart, -1);
    return {
      fromDate: currentMonthStart,
      toDate: ref,
      prevFromDate: prevStart,
      prevToDate: prevEnd,
      label: formatMonthLabel(ref.slice(0, 7)),
    };
  }

  if (filter.preset === '3m') {
    const fromDate = shiftMonthStart(ref, -2);
    const prevFromDate = shiftMonthStart(ref, -5);
    const prevToDate = shiftDays(fromDate, -1);
    return {
      fromDate,
      toDate: ref,
      prevFromDate,
      prevToDate,
      label: 'Últimos 3 meses',
    };
  }

  if (filter.preset === '6m') {
    const fromDate = shiftMonthStart(ref, -5);
    const prevFromDate = shiftMonthStart(ref, -11);
    const prevToDate = shiftDays(fromDate, -1);
    return {
      fromDate,
      toDate: ref,
      prevFromDate,
      prevToDate,
      label: 'Últimos 6 meses',
    };
  }

  if (filter.preset === 'custom' && filter.fromDate && filter.toDate) {
    const d1 = new Date(`${filter.fromDate}T00:00:00Z`).getTime();
    const d2 = new Date(`${filter.toDate}T00:00:00Z`).getTime();
    const spanDays = Math.max(1, Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1);
    const prevToDate = shiftDays(filter.fromDate, -1);
    const prevFromDate = shiftDays(prevToDate, -(spanDays - 1));
    return {
      fromDate: filter.fromDate,
      toDate: filter.toDate,
      prevFromDate,
      prevToDate,
      label: `${filter.fromDate} a ${filter.toDate}`,
    };
  }

  return {
    fromDate: null,
    toDate: null,
    prevFromDate: null,
    prevToDate: null,
    label: 'Histórico completo',
  };
}

function inDateRange(dateISO: string | null | undefined, from: string | null, to: string | null): boolean {
  if (!dateISO) return false;
  const d = dateISO.slice(0, 10);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computePersistedAnalytics(
  dataset: Pick<AppDataset, 'orders' | 'products' | 'quotes' | 'shipments'>,
  filter: AnalyticsPeriodFilter = { preset: 'this_month' },
  targets: KpiTargets = DEFAULT_KPI_TARGETS
): PersistedAnalyticsResult {
  const resolved = resolvePeriodRange(filter);

  const nonCancelledOrders: Order[] = dataset.orders.filter((o) => o.status !== 'Cancelado');
  const ordersInPeriod = nonCancelledOrders.filter((o) =>
    inDateRange(o.createdAt, resolved.fromDate, resolved.toDate)
  );

  const periodSalesPEN = round2(ordersInPeriod.reduce((acc, o) => acc + o.totalPEN, 0));

  let previousPeriodSalesPEN = 0;
  let salesGrowthPercent: number | null = null;

  if (resolved.prevFromDate && resolved.prevToDate) {
    const prevOrders = nonCancelledOrders.filter((o) =>
      inDateRange(o.createdAt, resolved.prevFromDate, resolved.prevToDate)
    );
    previousPeriodSalesPEN = round2(prevOrders.reduce((acc, o) => acc + o.totalPEN, 0));
    if (previousPeriodSalesPEN > 0) {
      salesGrowthPercent = round2(
        ((periodSalesPEN - previousPeriodSalesPEN) / previousPeriodSalesPEN) * 100
      );
    }
  } else {
    // Para histórico completo, compara último mes con datos vs. el mes inmediatamente anterior
    const monthTotals = new Map<string, number>();
    for (const o of nonCancelledOrders) {
      const mk = o.createdAt.slice(0, 7);
      monthTotals.set(mk, (monthTotals.get(mk) ?? 0) + o.totalPEN);
    }
    const sortedKeys = Array.from(monthTotals.keys()).sort();
    if (sortedKeys.length >= 2) {
      const last = monthTotals.get(sortedKeys[sortedKeys.length - 1]) ?? 0;
      const prev = monthTotals.get(sortedKeys[sortedKeys.length - 2]) ?? 0;
      previousPeriodSalesPEN = round2(prev);
      if (prev > 0) {
        salesGrowthPercent = round2(((last - prev) / prev) * 100);
      }
    }
  }

  const activeOrdersCount = dataset.orders.filter(
    (o) => o.status !== 'Entregado' && o.status !== 'Cancelado'
  ).length;

  const criticalStockCount = dataset.products.filter((p: Product) => {
    const st = getInventoryStatus(p);
    return st === 'Crítico' || st === 'Sin stock';
  }).length;

  const deliveredInPeriod = ordersInPeriod.filter(
    (o) => o.status === 'Entregado' && Boolean(o.actualDeliveryDate)
  );
  const onTimeCount = deliveredInPeriod.filter((o) => isOrderDeliveredOnTime(o) === true).length;
  const onTimeDeliveryPercent =
    deliveredInPeriod.length > 0
      ? round2((onTimeCount / deliveredInPeriod.length) * 100)
      : null;

  const shipmentsInPeriod: ImportShipment[] = dataset.shipments.filter((s) =>
    inDateRange(s.arrivalDate || s.etaDate, resolved.fromDate, resolved.toDate)
  );
  const totalFobUSD = shipmentsInPeriod.reduce((acc, s) => acc + Math.max(0, s.fobUSD), 0);
  const totalLogisticsUSD = shipmentsInPeriod.reduce(
    (acc, s) =>
      acc +
      Math.max(0, s.freightUSD) +
      Math.max(0, s.insuranceUSD) +
      Math.max(0, s.customsUSD) +
      Math.max(0, s.otherLogisticsUSD),
    0
  );
  const averageImportSurchargePercent =
    totalFobUSD > 0 ? round2((totalLogisticsUSD / totalFobUSD) * 100) : null;

  const quotesInPeriod: Quote[] = dataset.quotes.filter((q) =>
    inDateRange(q.createdAt, resolved.fromDate, resolved.toDate)
  );
  const convertedOrAccepted = quotesInPeriod.filter(
    (q) => q.status === 'Aceptada' || Boolean(q.convertedOrderId)
  ).length;
  const quoteConversionRatePercent =
    quotesInPeriod.length > 0 ? round2((convertedOrAccepted / quotesInPeriod.length) * 100) : null;

  // Dynamic monthly series from persisted orders & shipments
  const seriesKeys = new Set<string>();
  for (const o of ordersInPeriod) {
    seriesKeys.add(o.createdAt.slice(0, 7));
  }
  for (const s of shipmentsInPeriod) {
    const d = (s.arrivalDate || s.etaDate).slice(0, 7);
    if (d) seriesKeys.add(d);
  }
  const sortedMonths = Array.from(seriesKeys).sort();

  const monthlySeries: MonthlyMetricPoint[] = sortedMonths.map((mk, idx) => {
    const monthOrders = ordersInPeriod.filter((o) => o.createdAt.startsWith(mk));
    const salesPEN = round2(monthOrders.reduce((acc, o) => acc + o.totalPEN, 0));
    const deliveredMonth = monthOrders.filter((o) => o.status === 'Entregado' && o.actualDeliveryDate);
    const onTimeMonth = deliveredMonth.filter((o) => isOrderDeliveredOnTime(o) === true);
    const onTimeRatePercent =
      deliveredMonth.length > 0 ? round2((onTimeMonth.length / deliveredMonth.length) * 100) : null;

    const monthShipments = shipmentsInPeriod.filter((s) => (s.arrivalDate || s.etaDate).startsWith(mk));
    const mFob = monthShipments.reduce((acc, s) => acc + s.fobUSD, 0);
    const mLog = monthShipments.reduce((acc, s) => acc + calculateImportLandedCost(s).logisticsCostsUSD, 0);
    const importSurchargePercent = mFob > 0 ? round2((mLog / mFob) * 100) : null;

    const prevSales =
      idx > 0
        ? ordersInPeriod
            .filter((o) => o.createdAt.startsWith(sortedMonths[idx - 1]))
            .reduce((acc, o) => acc + o.totalPEN, 0)
        : salesPEN;

    const targetSalesPEN = round2(prevSales * (1 + targets.salesGrowthPercent / 100));

    return {
      monthKey: mk,
      monthLabel: formatMonthLabel(mk),
      salesPEN,
      targetSalesPEN,
      ordersCount: monthOrders.length,
      onTimeRatePercent,
      importSurchargePercent,
    };
  });

  // Sales by product category derived from persisted order items
  const productMap = new Map(dataset.products.map((p) => [p.id, p]));
  const catAccum = new Map<string, { amountPEN: number; units: number }>();
  for (const order of ordersInPeriod) {
    for (const item of order.items) {
      const prod = productMap.get(item.productId);
      const cat = prod?.category ?? 'Otros';
      const net = item.quantity * item.unitPricePEN * (1 - item.discountPercent / 100);
      const current = catAccum.get(cat) ?? { amountPEN: 0, units: 0 };
      catAccum.set(cat, {
        amountPEN: current.amountPEN + net,
        units: current.units + item.quantity,
      });
    }
  }
  const salesByCategory: CategorySalesPoint[] = Array.from(catAccum.entries())
    .map(([category, v]) => ({
      category,
      amountPEN: Math.round(v.amountPEN),
      units: v.units,
    }))
    .sort((a, b) => b.amountPEN - a.amountPEN);

  return {
    range: {
      fromDate: resolved.fromDate,
      toDate: resolved.toDate,
      label: resolved.label,
    },
    periodSalesPEN,
    previousPeriodSalesPEN,
    salesGrowthPercent,
    activeOrdersCount,
    criticalStockCount,
    deliveredCount: deliveredInPeriod.length,
    onTimeCount,
    onTimeDeliveryPercent,
    shipmentsCount: shipmentsInPeriod.length,
    averageImportSurchargePercent,
    quotesCount: quotesInPeriod.length,
    quoteConversionRatePercent,
    ordersInPeriodCount: ordersInPeriod.length,
    meetsGrowthTarget: salesGrowthPercent !== null ? salesGrowthPercent >= targets.salesGrowthPercent : null,
    meetsOnTimeTarget: onTimeDeliveryPercent !== null ? onTimeDeliveryPercent >= targets.onTimeDeliveryPercent : null,
    meetsImportTarget:
      averageImportSurchargePercent !== null
        ? averageImportSurchargePercent <= targets.maxImportSurchargePercent
        : null,
    monthlySeries,
    salesByCategory,
  };
}
