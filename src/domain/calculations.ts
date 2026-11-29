import type {
  ImportShipment,
  InventoryStatus,
  KpiTargets,
  MonthlyMetricPoint,
  Order,
  OrderStatus,
  Product,
  QuoteItem,
} from '../types/domain';

export const IGV_RATE_PERU = 0.18;

export const DEFAULT_KPI_TARGETS: KpiTargets = {
  salesGrowthPercent: 15,
  onTimeDeliveryPercent: 95,
  maxImportSurchargePercent: 10,
};

export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pendiente: ['Confirmado', 'Cancelado'],
  Confirmado: ['Preparación', 'Cancelado'],
  Preparación: ['Despachado', 'Cancelado'],
  Despachado: ['Entregado'],
  Entregado: [],
  Cancelado: [],
};

export function isValidOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return VALID_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function getAvailableStock(product: Pick<Product, 'physicalStock' | 'reservedStock'>): number {
  return Math.max(0, product.physicalStock - product.reservedStock);
}

export function getInventoryStatus(
  product: Pick<Product, 'physicalStock' | 'reservedStock' | 'minStock'>
): InventoryStatus {
  const available = getAvailableStock(product);
  if (available <= 0) return 'Sin stock';
  if (available <= product.minStock) return 'Crítico';
  if (available <= Math.ceil(product.minStock * 1.5)) return 'Bajo';
  return 'Óptimo';
}

export interface QuoteTotals {
  grossSubtotalPEN: number;
  lineDiscountsPEN: number;
  netBeforeGlobalDiscountPEN: number;
  globalDiscountPEN: number;
  subtotalPEN: number;
  taxPEN: number;
  totalPEN: number;
}

export function calculateQuoteTotals(
  items: QuoteItem[],
  globalDiscountPercent = 0,
  taxRate = IGV_RATE_PERU
): QuoteTotals {
  const clampedGlobal = Math.min(Math.max(globalDiscountPercent, 0), 50);

  let grossSubtotalPEN = 0;
  let lineDiscountsPEN = 0;

  for (const item of items) {
    const qty = Math.max(0, item.quantity);
    const unit = Math.max(0, item.unitPricePEN);
    const lineDiscPct = Math.min(Math.max(item.discountPercent, 0), 50);
    const gross = qty * unit;
    const disc = gross * (lineDiscPct / 100);
    grossSubtotalPEN += gross;
    lineDiscountsPEN += disc;
  }

  const netBeforeGlobalDiscountPEN = grossSubtotalPEN - lineDiscountsPEN;
  const globalDiscountPEN = netBeforeGlobalDiscountPEN * (clampedGlobal / 100);
  const subtotalPEN = netBeforeGlobalDiscountPEN - globalDiscountPEN;
  const taxPEN = subtotalPEN * taxRate;
  const totalPEN = subtotalPEN + taxPEN;

  return {
    grossSubtotalPEN: round2(grossSubtotalPEN),
    lineDiscountsPEN: round2(lineDiscountsPEN),
    netBeforeGlobalDiscountPEN: round2(netBeforeGlobalDiscountPEN),
    globalDiscountPEN: round2(globalDiscountPEN),
    subtotalPEN: round2(subtotalPEN),
    taxPEN: round2(taxPEN),
    totalPEN: round2(totalPEN),
  };
}

export interface ImportCostBreakdown {
  fobUSD: number;
  logisticsCostsUSD: number;
  totalLandedUSD: number;
  totalLandedPEN: number;
  surchargePercent: number;
  withinTarget: boolean;
  varianceFromTargetPercent: number;
}

export function calculateImportLandedCost(
  input: Pick<
    ImportShipment,
    'fobUSD' | 'freightUSD' | 'insuranceUSD' | 'customsUSD' | 'otherLogisticsUSD' | 'exchangeRatePEN'
  >,
  maxSurchargeTarget = DEFAULT_KPI_TARGETS.maxImportSurchargePercent
): ImportCostBreakdown {
  const fobUSD = Math.max(0, input.fobUSD);
  const logisticsCostsUSD =
    Math.max(0, input.freightUSD) +
    Math.max(0, input.insuranceUSD) +
    Math.max(0, input.customsUSD) +
    Math.max(0, input.otherLogisticsUSD);
  const totalLandedUSD = fobUSD + logisticsCostsUSD;
  const rate = Math.max(0.01, input.exchangeRatePEN);
  const totalLandedPEN = totalLandedUSD * rate;
  const surchargePercent = fobUSD > 0 ? (logisticsCostsUSD / fobUSD) * 100 : 0;
  const withinTarget = surchargePercent <= maxSurchargeTarget;
  const varianceFromTargetPercent = surchargePercent - maxSurchargeTarget;

  return {
    fobUSD: round2(fobUSD),
    logisticsCostsUSD: round2(logisticsCostsUSD),
    totalLandedUSD: round2(totalLandedUSD),
    totalLandedPEN: round2(totalLandedPEN),
    surchargePercent: round2(surchargePercent),
    withinTarget,
    varianceFromTargetPercent: round2(varianceFromTargetPercent),
  };
}

export function isOrderDeliveredOnTime(
  order: Pick<Order, 'status' | 'promisedDate' | 'actualDeliveryDate'>
): boolean | null {
  if (order.status !== 'Entregado' || !order.actualDeliveryDate) return null;
  return order.actualDeliveryDate <= order.promisedDate;
}

export interface ExecutiveKpis {
  monthlySalesPEN: number;
  previousMonthSalesPEN: number;
  salesGrowthPercent: number;
  activeOrdersCount: number;
  criticalStockCount: number;
  onTimeDeliveryPercent: number;
  averageImportSurchargePercent: number;
  meetsGrowthTarget: boolean;
  meetsOnTimeTarget: boolean;
  meetsImportTarget: boolean;
}

export function computeExecutiveKpis(params: {
  monthlyMetrics: MonthlyMetricPoint[];
  orders: Order[];
  products: Product[];
  shipments: ImportShipment[];
  targets?: KpiTargets;
}): ExecutiveKpis {
  const targets = params.targets ?? DEFAULT_KPI_TARGETS;
  const sortedMonths = params.monthlyMetrics;
  const currentMonth = sortedMonths[sortedMonths.length - 1];
  const prevMonth = sortedMonths[sortedMonths.length - 2];

  const monthlySalesPEN = currentMonth?.salesPEN ?? 0;
  const previousMonthSalesPEN = prevMonth?.salesPEN ?? 0;
  const salesGrowthPercent =
    previousMonthSalesPEN > 0
      ? ((monthlySalesPEN - previousMonthSalesPEN) / previousMonthSalesPEN) * 100
      : 0;

  const activeOrdersCount = params.orders.filter(
    (o) => o.status !== 'Entregado' && o.status !== 'Cancelado'
  ).length;

  const criticalStockCount = params.products.filter((p) => {
    const st = getInventoryStatus(p);
    return st === 'Crítico' || st === 'Sin stock';
  }).length;

  const deliveredOrders = params.orders.filter((o) => o.status === 'Entregado' && o.actualDeliveryDate);
  const onTimeOrders = deliveredOrders.filter((o) => isOrderDeliveredOnTime(o) === true);
  const onTimeDeliveryPercent =
    deliveredOrders.length > 0
      ? (onTimeOrders.length / deliveredOrders.length) * 100
      : currentMonth?.onTimeRatePercent ?? 0;

  const validShipments = params.shipments.filter((s) => s.fobUSD > 0);
  const totalFob = validShipments.reduce((acc, s) => acc + s.fobUSD, 0);
  const totalLogistics = validShipments.reduce(
    (acc, s) => acc + s.freightUSD + s.insuranceUSD + s.customsUSD + s.otherLogisticsUSD,
    0
  );
  const averageImportSurchargePercent = totalFob > 0 ? (totalLogistics / totalFob) * 100 : 0;

  return {
    monthlySalesPEN: round2(monthlySalesPEN),
    previousMonthSalesPEN: round2(previousMonthSalesPEN),
    salesGrowthPercent: round2(salesGrowthPercent),
    activeOrdersCount,
    criticalStockCount,
    onTimeDeliveryPercent: round2(onTimeDeliveryPercent),
    averageImportSurchargePercent: round2(averageImportSurchargePercent),
    meetsGrowthTarget: salesGrowthPercent >= targets.salesGrowthPercent,
    meetsOnTimeTarget: onTimeDeliveryPercent >= targets.onTimeDeliveryPercent,
    meetsImportTarget: averageImportSurchargePercent <= targets.maxImportSurchargePercent,
  };
}

export function validateRucPeru(ruc: string): boolean {
  return /^(10|15|17|20)\d{9}$/.test(ruc.trim());
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
