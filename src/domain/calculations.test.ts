import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateImportLandedCost,
  calculateQuoteTotals,
  computeExecutiveKpis,
  getAvailableStock,
  getInventoryStatus,
  isOrderDeliveredOnTime,
  isValidOrderTransition,
  validateRucPeru,
} from './calculations';

test('available stock and status thresholds work accurately', () => {
  assert.equal(getAvailableStock({ physicalStock: 10, reservedStock: 4 }), 6);
  assert.equal(getAvailableStock({ physicalStock: 2, reservedStock: 5 }), 0);

  assert.equal(getInventoryStatus({ physicalStock: 5, reservedStock: 5, minStock: 4 }), 'Sin stock');
  assert.equal(getInventoryStatus({ physicalStock: 8, reservedStock: 4, minStock: 4 }), 'Crítico');
  assert.equal(getInventoryStatus({ physicalStock: 10, reservedStock: 4, minStock: 4 }), 'Bajo');
  assert.equal(getInventoryStatus({ physicalStock: 20, reservedStock: 4, minStock: 4 }), 'Óptimo');
});

test('quote totals compute line discounts, global discount, and 18% Peruvian IGV', () => {
  const totals = calculateQuoteTotals(
    [
      {
        productId: 'p1',
        sku: 'EP-100',
        productName: 'Rotomartillo',
        quantity: 2,
        unitPricePEN: 1000,
        discountPercent: 10,
      },
      {
        productId: 'p2',
        sku: 'EP-200',
        productName: 'Amoladora',
        quantity: 1,
        unitPricePEN: 500,
        discountPercent: 0,
      },
    ],
    5
  );

  // Gross: 2500, line discount: 200 -> 2300, global 5% -> 115 -> subtotal 2185
  // IGV 18% of 2185 = 393.30 -> total = 2578.30
  assert.equal(totals.grossSubtotalPEN, 2500);
  assert.equal(totals.lineDiscountsPEN, 200);
  assert.equal(totals.globalDiscountPEN, 115);
  assert.equal(totals.subtotalPEN, 2185);
  assert.equal(totals.taxPEN, 393.3);
  assert.equal(totals.totalPEN, 2578.3);
});

test('import landed cost calculator compares surcharge percentage against 10% target', () => {
  const nominal = calculateImportLandedCost({
    fobUSD: 50000,
    freightUSD: 2100,
    insuranceUSD: 400,
    customsUSD: 1500,
    otherLogisticsUSD: 500,
    exchangeRatePEN: 3.75,
  });

  // Logistics = 4500 => 9.0% surcharge (within 10% target)
  assert.equal(nominal.logisticsCostsUSD, 4500);
  assert.equal(nominal.totalLandedUSD, 54500);
  assert.equal(nominal.surchargePercent, 9);
  assert.equal(nominal.withinTarget, true);
  assert.equal(nominal.totalLandedPEN, 204375);

  const overBudget = calculateImportLandedCost({
    fobUSD: 40000,
    freightUSD: 2800,
    insuranceUSD: 500,
    customsUSD: 1600,
    otherLogisticsUSD: 700,
    exchangeRatePEN: 3.75,
  });

  // Logistics = 5600 => 14.0% surcharge (exceeds 10% target)
  assert.equal(overBudget.surchargePercent, 14);
  assert.equal(overBudget.withinTarget, false);
  assert.equal(overBudget.varianceFromTargetPercent, 4);
});

test('executive KPI aggregation computes growth, OTIF, critical stock, and weighted import surcharge', () => {
  const kpis = computeExecutiveKpis({
    monthlyMetrics: [
      {
        monthKey: '2026-10',
        monthLabel: 'Oct 26',
        salesPEN: 200000,
        targetSalesPEN: 210000,
        ordersCount: 22,
        onTimeRatePercent: 92,
        importSurchargePercent: 10.4,
      },
      {
        monthKey: '2026-11',
        monthLabel: 'Nov 26',
        salesPEN: 236000,
        targetSalesPEN: 230000,
        ordersCount: 28,
        onTimeRatePercent: 95,
        importSurchargePercent: 9.2,
      },
    ],
    orders: [
      {
        id: 'o1',
        code: 'PED-001',
        clientId: 'c1',
        createdAt: '2026-11-01',
        promisedDate: '2026-11-10',
        actualDeliveryDate: '2026-11-09',
        status: 'Entregado',
        warehouse: 'Lima Ate Central',
        shippingAddress: 'Lima',
        items: [],
        subtotalPEN: 1000,
        discountPEN: 0,
        taxPEN: 180,
        totalPEN: 1180,
        timeline: [],
      },
      {
        id: 'o2',
        code: 'PED-002',
        clientId: 'c1',
        createdAt: '2026-11-02',
        promisedDate: '2026-11-12',
        actualDeliveryDate: null,
        status: 'Preparación',
        warehouse: 'Lima Ate Central',
        shippingAddress: 'Lima',
        items: [],
        subtotalPEN: 1000,
        discountPEN: 0,
        taxPEN: 180,
        totalPEN: 1180,
        timeline: [],
      },
    ],
    products: [
      {
        id: 'p1',
        sku: 'EP-1',
        name: 'Taladro',
        brand: 'Bosch',
        category: 'Herramientas Eléctricas',
        unitPricePEN: 500,
        physicalStock: 3,
        reservedStock: 1,
        minStock: 5,
        warehouse: 'Lima Ate Central',
        unitOfMeasure: 'Unidad',
        leadTimeDays: 5,
        technicalSummary: 'Test',
        specs: {},
      },
    ],
    shipments: [
      {
        id: 's1',
        code: 'IMP-1',
        supplierName: 'Test',
        originCountry: 'Alemania',
        incoterm: 'FOB',
        destinationPort: 'Callao',
        exchangeRatePEN: 3.75,
        fobUSD: 100000,
        freightUSD: 4000,
        insuranceUSD: 800,
        customsUSD: 3500,
        otherLogisticsUSD: 700,
        status: 'En almacén',
        etaDate: '2026-11-15',
        arrivalDate: '2026-11-14',
        itemSummary: 'Herramientas',
      },
    ],
  });

  assert.equal(kpis.salesGrowthPercent, 18);
  assert.equal(kpis.meetsGrowthTarget, true);
  assert.equal(kpis.activeOrdersCount, 1);
  assert.equal(kpis.criticalStockCount, 1);
  assert.equal(kpis.onTimeDeliveryPercent, 100);
  assert.equal(kpis.meetsOnTimeTarget, true);
  assert.equal(kpis.averageImportSurchargePercent, 9);
  assert.equal(kpis.meetsImportTarget, true);
});

test('order punctuality and Peruvian RUC validation behave as expected', () => {
  assert.equal(
    isOrderDeliveredOnTime({ status: 'Entregado', promisedDate: '2026-11-10', actualDeliveryDate: '2026-11-10' }),
    true
  );
  assert.equal(
    isOrderDeliveredOnTime({ status: 'Entregado', promisedDate: '2026-11-10', actualDeliveryDate: '2026-11-12' }),
    false
  );
  assert.equal(
    isOrderDeliveredOnTime({ status: 'Despachado', promisedDate: '2026-11-10', actualDeliveryDate: null }),
    null
  );
  assert.equal(validateRucPeru('20548921034'), true);
  assert.equal(validateRucPeru('12345'), false);
});

test('order state machine permits valid transitions and blocks invalid jumps', () => {
  assert.equal(isValidOrderTransition('Pendiente', 'Confirmado'), true);
  assert.equal(isValidOrderTransition('Pendiente', 'Cancelado'), true);
  assert.equal(isValidOrderTransition('Pendiente', 'Despachado'), false);
  assert.equal(isValidOrderTransition('Confirmado', 'Preparación'), true);
  assert.equal(isValidOrderTransition('Preparación', 'Despachado'), true);
  assert.equal(isValidOrderTransition('Despachado', 'Entregado'), true);
  assert.equal(isValidOrderTransition('Despachado', 'Cancelado'), false);
  assert.equal(isValidOrderTransition('Entregado', 'Cancelado'), false);
  assert.equal(isValidOrderTransition('Cancelado', 'Pendiente'), false);
});
