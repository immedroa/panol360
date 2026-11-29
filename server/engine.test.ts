import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openDatabase } from './db';
import { seedDemoDatabase } from './seed';
import { createApp } from './app';

async function startTestServer() {
  const db = openDatabase(':memory:');
  seedDemoDatabase(db, { forceReset: true });
  const app = createApp(db);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind ephemeral port');
  }
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    db,
    baseUrl,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

async function apiLogin(baseUrl: string, email: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  const data = (await res.json()) as { token: string };
  return data.token;
}

async function apiCall<T = unknown>(
  baseUrl: string,
  token: string,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; data: T }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

test('full commercial-logistics lifecycle, idempotency, and inventory integrity', async () => {
  const ctx = await startTestServer();
  try {
    const b2bToken = await apiLogin(ctx.baseUrl, 'compras@andinadelsur.demo', 'Cliente360!');
    const adminToken = await apiLogin(ctx.baseUrl, 'admin@elpanol.demo', 'Admin360!');

    // 1. B2B RFQ creates both a quote and linked CRM opportunity
    const rfq = await apiCall<{ quoteId: string; quoteCode: string; opportunityId: string }>(
      ctx.baseUrl,
      b2bToken,
      'POST',
      '/api/b2b/rfq',
      { items: [{ productId: 'prod-01', quantity: 3 }], notes: 'Obra Sur RFQ test' }
    );
    assert.equal(rfq.status, 201);

    // 2. Accept quote & convert to order (and verify idempotency on second convert)
    const accept = await apiCall(ctx.baseUrl, adminToken, 'PATCH', `/api/quotes/${rfq.data.quoteId}/status`, {
      status: 'Aceptada',
    });
    assert.equal(accept.status, 200);

    const conv1 = await apiCall<{ orderId: string; idempotent: boolean }>(
      ctx.baseUrl,
      adminToken,
      'POST',
      `/api/quotes/${rfq.data.quoteId}/convert`,
      {}
    );
    assert.equal(conv1.status, 201);
    assert.equal(conv1.data.idempotent, false);

    const conv2 = await apiCall<{ orderId: string; idempotent: boolean }>(
      ctx.baseUrl,
      adminToken,
      'POST',
      `/api/quotes/${rfq.data.quoteId}/convert`,
      {}
    );
    assert.equal(conv2.status, 200);
    assert.equal(conv2.data.idempotent, true);
    assert.equal(conv2.data.orderId, conv1.data.orderId);

    const beforeDs = await apiCall<{ products: { id: string; physicalStock: number; reservedStock: number }[] }>(
      ctx.baseUrl,
      adminToken,
      'GET',
      '/api/dataset'
    );
    const p1Before = beforeDs.data.products.find((p) => p.id === 'prod-01')!;
    assert.equal(p1Before.physicalStock, 24);
    assert.equal(p1Before.reservedStock, 6);

    // 3. Confirm order -> reserves 3 units (and repeat confirm is idempotent)
    const conf1 = await apiCall<{ idempotent: boolean }>(
      ctx.baseUrl,
      adminToken,
      'POST',
      `/api/orders/${conv1.data.orderId}/confirm`,
      {}
    );
    assert.equal(conf1.status, 200);
    assert.equal(conf1.data.idempotent, false);

    const conf2 = await apiCall<{ idempotent: boolean }>(
      ctx.baseUrl,
      adminToken,
      'POST',
      `/api/orders/${conv1.data.orderId}/confirm`,
      {}
    );
    assert.equal(conf2.status, 200);
    assert.equal(conf2.data.idempotent, true);

    const afterConfirmDs = await apiCall<{ products: { id: string; physicalStock: number; reservedStock: number }[] }>(
      ctx.baseUrl,
      adminToken,
      'GET',
      '/api/dataset'
    );
    const p1Confirm = afterConfirmDs.data.products.find((p) => p.id === 'prod-01')!;
    assert.equal(p1Confirm.physicalStock, 24);
    assert.equal(p1Confirm.reservedStock, 9);

    // 4. Prepare & Dispatch -> reduces physical AND reserved by 3 (repeat dispatch is idempotent)
    const prep = await apiCall(ctx.baseUrl, adminToken, 'POST', `/api/orders/${conv1.data.orderId}/prepare`, {});
    assert.equal(prep.status, 200);

    const disp1 = await apiCall(ctx.baseUrl, adminToken, 'POST', `/api/orders/${conv1.data.orderId}/dispatch`, {});
    assert.equal(disp1.status, 200);
    const disp2 = await apiCall<{ idempotent: boolean }>(
      ctx.baseUrl,
      adminToken,
      'POST',
      `/api/orders/${conv1.data.orderId}/dispatch`,
      {}
    );
    assert.equal(disp2.status, 200);
    assert.equal(disp2.data.idempotent, true);

    const afterDispatchDs = await apiCall<{ products: { id: string; physicalStock: number; reservedStock: number }[] }>(
      ctx.baseUrl,
      adminToken,
      'GET',
      '/api/dataset'
    );
    const p1Dispatch = afterDispatchDs.data.products.find((p) => p.id === 'prod-01')!;
    assert.equal(p1Dispatch.physicalStock, 21);
    assert.equal(p1Dispatch.reservedStock, 6);

    // 5. Deliver -> does NOT deduct stock again, cannot cancel afterward
    const deliv = await apiCall(ctx.baseUrl, adminToken, 'POST', `/api/orders/${conv1.data.orderId}/deliver`, {});
    assert.equal(deliv.status, 200);

    const cancelAfterDeliver = await apiCall(
      ctx.baseUrl,
      adminToken,
      'POST',
      `/api/orders/${conv1.data.orderId}/cancel`,
      {}
    );
    assert.equal(cancelAfterDeliver.status, 409);

    const afterDeliverDs = await apiCall<{ products: { id: string; physicalStock: number; reservedStock: number }[] }>(
      ctx.baseUrl,
      adminToken,
      'GET',
      '/api/dataset'
    );
    const p1Deliver = afterDeliverDs.data.products.find((p) => p.id === 'prod-01')!;
    assert.equal(p1Deliver.physicalStock, 21);
    assert.equal(p1Deliver.reservedStock, 6);
  } finally {
    await ctx.close();
  }
});

test('cancellation releases reservation and negative/over-reserved adjustments are blocked', async () => {
  const ctx = await startTestServer();
  try {
    const adminToken = await apiLogin(ctx.baseUrl, 'admin@elpanol.demo', 'Admin360!');

    // Confirm ord-04 (Pendiente, 12 units of prod-11; initial prod-11 physical=58, reserved=12)
    const conf = await apiCall(ctx.baseUrl, adminToken, 'POST', '/api/orders/ord-04/confirm', {});
    assert.equal(conf.status, 200);

    let ds = await apiCall<{ products: { id: string; physicalStock: number; reservedStock: number }[] }>(
      ctx.baseUrl,
      adminToken,
      'GET',
      '/api/dataset'
    );
    let p11 = ds.data.products.find((p) => p.id === 'prod-11')!;
    assert.equal(p11.reservedStock, 24);

    // Cancel ord-04 -> reserved must return from 24 to 12
    const cancel = await apiCall(ctx.baseUrl, adminToken, 'POST', '/api/orders/ord-04/cancel', {});
    assert.equal(cancel.status, 200);

    ds = await apiCall(ctx.baseUrl, adminToken, 'GET', '/api/dataset');
    p11 = ds.data.products.find((p) => p.id === 'prod-11')!;
    assert.equal(p11.reservedStock, 12);

    // Try negative adjustment below reserved (physical=58, reserved=12 -> delta=-50 leaves 8 < 12)
    const negConflict = await apiCall(ctx.baseUrl, adminToken, 'POST', '/api/products/prod-11/adjust', {
      delta: -50,
      reason: 'Intento inválido',
      idempotencyKey: 'neg-1',
    });
    assert.equal(negConflict.status, 409);

    // Valid positive adjustment with idempotency key applied only once
    const adj1 = await apiCall<{ physicalStock: number }>(
      ctx.baseUrl,
      adminToken,
      'POST',
      '/api/products/prod-11/adjust',
      { delta: 5, reason: 'Conteo físico', idempotencyKey: 'adj-key-100' }
    );
    assert.equal(adj1.status, 200);
    assert.equal(adj1.data.physicalStock, 63);

    const adj2 = await apiCall<{ physicalStock: number }>(
      ctx.baseUrl,
      adminToken,
      'POST',
      '/api/products/prod-11/adjust',
      { delta: 5, reason: 'Conteo físico', idempotencyKey: 'adj-key-100' }
    );
    assert.equal(adj2.status, 200);
    assert.equal(adj2.data.physicalStock, 63);
  } finally {
    await ctx.close();
  }
});

test('security: unauthenticated, RBAC, and multi-tenant isolation checks', async () => {
  const ctx = await startTestServer();
  try {
    // Unauthenticated rejected 401
    const unauth = await fetch(`${ctx.baseUrl}/api/dataset`);
    assert.equal(unauth.status, 401);

    const b2b1Token = await apiLogin(ctx.baseUrl, 'compras@andinadelsur.demo', 'Cliente360!');
    const comToken = await apiLogin(ctx.baseUrl, 'comercial@elpanol.demo', 'Comercial360!');

    // B2B client cli-01 cannot see cli-02 orders, CRM, or imports in dataset
    const b2bDs = await apiCall<{
      clients: { id: string }[];
      orders: { clientId: string }[];
      opportunities: unknown[];
      shipments: unknown[];
    }>(ctx.baseUrl, b2b1Token, 'GET', '/api/dataset');
    assert.equal(b2bDs.status, 200);
    assert.deepEqual(
      b2bDs.data.clients.map((c) => c.id),
      ['cli-01']
    );
    assert.ok(b2bDs.data.orders.every((o) => o.clientId === 'cli-01'));
    assert.equal(b2bDs.data.opportunities.length, 0);
    assert.equal(b2bDs.data.shipments.length, 0);

    // Direct access to cli-02 order (ord-03) returns 403
    const crossOrder = await apiCall(ctx.baseUrl, b2b1Token, 'GET', '/api/orders/ord-03');
    assert.equal(crossOrder.status, 403);

    // B2B client attempting to forge clientId in RFQ returns 403
    const forgeRfq = await apiCall(ctx.baseUrl, b2b1Token, 'POST', '/api/b2b/rfq', {
      clientId: 'cli-02',
      items: [{ productId: 'prod-01', quantity: 1 }],
    });
    assert.equal(forgeRfq.status, 403);

    // Comercial cannot adjust inventory (403)
    const comAdjust = await apiCall(ctx.baseUrl, comToken, 'POST', '/api/products/prod-01/adjust', {
      delta: 1,
      reason: 'Sin permiso',
    });
    assert.equal(comAdjust.status, 403);
  } finally {
    await ctx.close();
  }
});

test('concurrency: two simultaneous order confirmations competing for the same inventory allow strictly one winner', async () => {
  const ctx = await startTestServer();
  try {
    const adminToken = await apiLogin(ctx.baseUrl, 'admin@elpanol.demo', 'Admin360!');

    // Create scarce product with physicalStock = 5
    const prodRes = await apiCall<{ id: string }>(ctx.baseUrl, adminToken, 'POST', '/api/products', {
      sku: 'EP-CONC-500',
      name: 'Equipo Escaso Concurrencia',
      brand: 'Gedore',
      category: 'Medición y Torque',
      unitPricePEN: 1000,
      minStock: 1,
      warehouse: 'Lima Ate Central',
      initialPhysicalStock: 5,
    });
    assert.equal(prodRes.status, 201);

    // Create two Accepted quotes each requesting 4 units (total 8 > 5 available)
    const makeOrderFor4 = async () => {
      const q = await apiCall<{ id: string }>(ctx.baseUrl, adminToken, 'POST', '/api/quotes', {
        clientId: 'cli-01',
        validUntil: '2026-12-20',
        items: [
          {
            productId: prodRes.data.id,
            sku: 'EP-CONC-500',
            productName: 'Equipo Escaso Concurrencia',
            quantity: 4,
            unitPricePEN: 1000,
            discountPercent: 0,
          },
        ],
        globalDiscountPercent: 0,
        notes: 'Test concurrencia',
        status: 'Aceptada',
      });
      assert.equal(q.status, 201);
      const o = await apiCall<{ orderId: string }>(
        ctx.baseUrl,
        adminToken,
        'POST',
        `/api/quotes/${q.data.id}/convert`,
        {}
      );
      assert.equal(o.status, 201);
      return o.data.orderId;
    };

    const [orderA, orderB] = await Promise.all([makeOrderFor4(), makeOrderFor4()]);

    // Fire both confirmations concurrently
    const [resA, resB] = await Promise.all([
      apiCall(ctx.baseUrl, adminToken, 'POST', `/api/orders/${orderA}/confirm`, {}),
      apiCall(ctx.baseUrl, adminToken, 'POST', `/api/orders/${orderB}/confirm`, {}),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const finalDs = await apiCall<{
      products: { id: string; physicalStock: number; reservedStock: number }[];
    }>(ctx.baseUrl, adminToken, 'GET', '/api/dataset');
    const scarce = finalDs.data.products.find((p) => p.id === prodRes.data.id)!;
    assert.equal(scarce.physicalStock, 5);
    assert.equal(scarce.reservedStock, 4);
    assert.equal(scarce.physicalStock - scarce.reservedStock, 1);
  } finally {
    await ctx.close();
  }
});
