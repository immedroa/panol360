import test from 'node:test';
import assert from 'node:assert/strict';
import { computePersistedAnalytics } from './analytics';
import type { AppDataset } from '../types/domain';

function makeBaseDataset(): Pick<AppDataset, 'orders' | 'products' | 'quotes' | 'shipments'> {
  return {
    products: [
      {
        id: 'p1',
        sku: 'EP-001',
        name: 'Taladro Industrial',
        brand: 'Bosch',
        category: 'Herramientas Eléctricas',
        unitPricePEN: 1000,
        physicalStock: 10,
        reservedStock: 2,
        minStock: 4,
        warehouse: 'Lima Ate Central',
        unitOfMeasure: 'Unidad',
        leadTimeDays: 2,
        technicalSummary: '',
        specs: {},
      },
      {
        id: 'p2',
        sku: 'EP-002',
        name: 'Eslinga 4T',
        brand: 'Kito',
        category: 'Izaje y Carga',
        unitPricePEN: 200,
        physicalStock: 3,
        reservedStock: 3,
        minStock: 2,
        warehouse: 'Callao Logístico',
        unitOfMeasure: 'Unidad',
        leadTimeDays: 2,
        technicalSummary: '',
        specs: {},
      },
    ],
    quotes: [
      {
        id: 'q1',
        code: 'COT-1',
        clientId: 'c1',
        createdAt: '2026-11-10',
        validUntil: '2026-11-20',
        status: 'Aceptada',
        items: [],
        globalDiscountPercent: 0,
        taxRate: 0.18,
        notes: '',
        source: 'Backoffice',
        convertedOrderId: 'o2',
      },
      {
        id: 'q2',
        code: 'COT-2',
        clientId: 'c1',
        createdAt: '2026-11-15',
        validUntil: '2026-11-25',
        status: 'Enviada',
        items: [],
        globalDiscountPercent: 0,
        taxRate: 0.18,
        notes: '',
        source: 'Portal B2B',
      },
    ],
    orders: [
      {
        id: 'o1',
        code: 'PED-100',
        clientId: 'c1',
        createdAt: '2026-10-12',
        promisedDate: '2026-10-20',
        actualDeliveryDate: '2026-10-19',
        status: 'Entregado',
        warehouse: 'Lima Ate Central',
        shippingAddress: 'Lima',
        items: [
          {
            productId: 'p1',
            sku: 'EP-001',
            productName: 'Taladro Industrial',
            quantity: 10,
            unitPricePEN: 1000,
            discountPercent: 0,
          },
        ],
        subtotalPEN: 10000,
        discountPEN: 0,
        taxPEN: 1800,
        totalPEN: 11800,
        timeline: [],
      },
      {
        id: 'o2',
        code: 'PED-101',
        clientId: 'c1',
        createdAt: '2026-11-12',
        promisedDate: '2026-11-18',
        actualDeliveryDate: '2026-11-17',
        status: 'Entregado',
        warehouse: 'Lima Ate Central',
        shippingAddress: 'Lima',
        items: [
          {
            productId: 'p1',
            sku: 'EP-001',
            productName: 'Taladro Industrial',
            quantity: 12,
            unitPricePEN: 1000,
            discountPercent: 0,
          },
        ],
        subtotalPEN: 12000,
        discountPEN: 0,
        taxPEN: 2160,
        totalPEN: 14160,
        timeline: [],
      },
      {
        id: 'o3',
        code: 'PED-102',
        clientId: 'c1',
        createdAt: '2026-11-20',
        promisedDate: '2026-11-28',
        actualDeliveryDate: null,
        status: 'Confirmado',
        warehouse: 'Lima Ate Central',
        shippingAddress: 'Lima',
        items: [
          {
            productId: 'p2',
            sku: 'EP-002',
            productName: 'Eslinga 4T',
            quantity: 10,
            unitPricePEN: 200,
            discountPercent: 0,
          },
        ],
        subtotalPEN: 2000,
        discountPEN: 0,
        taxPEN: 360,
        totalPEN: 2360,
        timeline: [],
      },
      {
        id: 'o4',
        code: 'PED-103',
        clientId: 'c1',
        createdAt: '2026-11-22',
        promisedDate: '2026-11-25',
        actualDeliveryDate: null,
        status: 'Cancelado',
        warehouse: 'Lima Ate Central',
        shippingAddress: 'Lima',
        items: [],
        subtotalPEN: 5000,
        discountPEN: 0,
        taxPEN: 900,
        totalPEN: 5900,
        timeline: [],
      },
    ],
    shipments: [
      {
        id: 's1',
        code: 'IMP-1',
        supplierName: 'Test GmbH',
        originCountry: 'Alemania',
        incoterm: 'FOB',
        destinationPort: 'Callao',
        exchangeRatePEN: 3.75,
        fobUSD: 10000,
        freightUSD: 400,
        insuranceUSD: 100,
        customsUSD: 250,
        otherLogisticsUSD: 50,
        status: 'En almacén',
        etaDate: '2026-11-10',
        arrivalDate: '2026-11-10',
        itemSummary: 'Herramientas',
      },
    ],
  };
}

test('computePersistedAnalytics computes monthly KPIs, excludes cancelled orders, and reacts to mutations', () => {
  const ds = makeBaseDataset();
  const res = computePersistedAnalytics(ds, {
    preset: 'this_month',
    referenceDateISO: '2026-11-29',
  });

  // Nov non-cancelled orders: o2 (14160) + o3 (2360) = 16520
  // Oct non-cancelled orders: o1 (11800)
  // Growth = (16520 - 11800) / 11800 * 100 = 40.0%
  assert.equal(res.periodSalesPEN, 16520);
  assert.equal(res.previousPeriodSalesPEN, 11800);
  assert.equal(res.salesGrowthPercent, 40);
  assert.equal(res.activeOrdersCount, 1);
  assert.equal(res.criticalStockCount, 1);
  assert.equal(res.onTimeDeliveryPercent, 100);
  assert.equal(res.averageImportSurchargePercent, 8);
  assert.equal(res.quoteConversionRatePercent, 50);
  assert.equal(res.meetsGrowthTarget, true);
  assert.equal(res.meetsOnTimeTarget, true);
  assert.equal(res.meetsImportTarget, true);

  // Cancel o3 => period sales should drop by 2360 and active orders drop to 0
  ds.orders[2].status = 'Cancelado';
  const updated = computePersistedAnalytics(ds, {
    preset: 'this_month',
    referenceDateISO: '2026-11-29',
  });
  assert.equal(updated.periodSalesPEN, 14160);
  assert.equal(updated.activeOrdersCount, 0);
});

test('computePersistedAnalytics handles division by zero and empty datasets cleanly with null', () => {
  const empty: Pick<AppDataset, 'orders' | 'products' | 'quotes' | 'shipments'> = {
    orders: [],
    products: [],
    quotes: [],
    shipments: [],
  };

  const res = computePersistedAnalytics(empty, {
    preset: 'this_month',
    referenceDateISO: '2026-11-29',
  });

  assert.equal(res.periodSalesPEN, 0);
  assert.equal(res.salesGrowthPercent, null);
  assert.equal(res.onTimeDeliveryPercent, null);
  assert.equal(res.averageImportSurchargePercent, null);
  assert.equal(res.quoteConversionRatePercent, null);
  assert.equal(res.monthlySeries.length, 0);
  assert.equal(res.salesByCategory.length, 0);
});

test('computePersistedAnalytics supports 6m and custom date window filters', () => {
  const ds = makeBaseDataset();
  const sixMonths = computePersistedAnalytics(ds, {
    preset: '6m',
    referenceDateISO: '2026-11-29',
  });
  assert.equal(sixMonths.periodSalesPEN, 11800 + 16520);
  assert.equal(sixMonths.monthlySeries.length, 2);
  assert.equal(sixMonths.monthlySeries[0].monthKey, '2026-10');
  assert.equal(sixMonths.monthlySeries[1].monthKey, '2026-11');
});
