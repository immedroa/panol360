import { expect, test, type Page } from '@playwright/test';

async function uiLogin(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByLabel('Correo corporativo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Ingresar a la plataforma' }).click();
}

async function uiLogoutFromBackoffice(page: Page) {
  await page.getByRole('button', { name: 'Perfil de usuario' }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('button', { name: 'Ingresar a la plataforma' })).toBeVisible();
}

async function uiLogoutFromB2B(page: Page) {
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('button', { name: 'Ingresar a la plataforma' })).toBeVisible();
}

function parsePENValue(text: string): number {
  const match = text.match(/S\/\s*([\d,]+(?:\.\d+)?)/);
  if (!match) return 0;
  return Number(match[1].replace(/,/g, ''));
}

test.describe.serial('EL PAÑOL 360 — Flujo completo E2E, seguridad y concurrencia', () => {
  test('1. Login rechaza credenciales inválidas y autentica roles B2B y Backoffice', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Correo corporativo').fill('admin@elpanol.demo');
    await page.getByLabel('Contraseña').fill('ClaveIncorrecta!');
    await page.getByRole('button', { name: 'Ingresar a la plataforma' }).click();

    await expect(page.getByRole('alert')).toContainText('Credenciales inválidas');

    await uiLogin(page, 'compras@andinadelsur.demo', 'Cliente360!');
    await expect(page.getByRole('heading', { name: /Herramientas industriales certificadas/ })).toBeVisible();
    await uiLogoutFromB2B(page);
  });

  test('2. Flujo integrado B2B RFQ -> CRM -> Cotización -> Pedido -> Reserva -> Despacho -> Entrega -> KPIs y persistencia', async ({
    page,
  }) => {
    // A. Cliente B2B envía solicitud de cotización desde el Portal B2B
    await uiLogin(page, 'compras@andinadelsur.demo', 'Cliente360!');
    await expect(page.getByRole('heading', { name: /Herramientas industriales certificadas/ })).toBeVisible();

    const addBtn = page.getByRole('button', {
      name: 'Agregar Rotomartillo Inalámbrico SDS-Plus 20V Brushless a solicitud de cotización',
    });
    await addBtn.click();
    await addBtn.click();

    await page.getByRole('button', { name: /Cotización \(2\)/ }).click();
    await page.getByLabel('Notas para el asesor comercial').fill('Despacho urgente E2E obra Ate');
    await page.getByRole('button', { name: 'Enviar solicitud de cotización' }).click();

    const rfqHeading = page.getByText(/Solicitud registrada:/);
    await expect(rfqHeading).toBeVisible();
    const rfqText = await rfqHeading.innerText();
    const quoteCode = rfqText.replace('Solicitud registrada:', '').trim();
    expect(quoteCode).toMatch(/^COT-2026-\d+$/);

    // Persistencia de sesión al recargar
    await page.reload();
    await expect(page.getByRole('heading', { name: /Herramientas industriales certificadas/ })).toBeVisible();
    await uiLogoutFromB2B(page);

    // B. Admin ingresa al Backoffice, verifica KPI inicial, CRM, acepta cotización y convierte en pedido
    await uiLogin(page, 'admin@elpanol.demo', 'Admin360!');
    await expect(page.getByRole('heading', { name: 'Resumen Ejecutivo Operativo' })).toBeVisible();

    const initialSalesText = await page.getByTestId('kpi-sales').innerText();
    const initialSalesPEN = parsePENValue(initialSalesText);

    // Verificar aparición automática en CRM
    await page.getByRole('button', { name: 'CRM', exact: true }).click();
    await expect(page.getByText(quoteCode).first()).toBeVisible();

    // Ir a Cotizaciones, abrir detalle, aceptar y convertir en pedido
    await page.getByRole('button', { name: 'Cotizaciones', exact: true }).click();
    await expect(page.getByText(quoteCode).first()).toBeVisible();
    await page.getByRole('button', { name: `Ver detalle de ${quoteCode}` }).click();
    await page.getByRole('button', { name: 'Marcar Aceptada' }).click();
    await expect(page.getByRole('button', { name: 'Convertir en pedido' })).toBeVisible();
    await page.getByRole('button', { name: 'Convertir en pedido' }).click();

    // Debe abrir el detalle del pedido recién generado en estado Pendiente
    await expect(page.getByText('Timeline de trazabilidad')).toBeVisible();
    const orderCode = (await page.locator('main h1').innerText()).trim();
    expect(orderCode).toMatch(/^PED-2026-\d+$/);

    // C. Confirmar pedido -> debe reservar 2 unidades de EP-HEL-1042 (24 físico, 6 -> 8 reservado)
    await page.getByRole('button', { name: 'Confirmar pedido' }).click();
    await expect(page.locator('main').getByText('Confirmado').first()).toBeVisible();

    await page.getByRole('button', { name: 'Inventario', exact: true }).click();
    await page.getByLabel('Buscar productos en inventario').fill('EP-HEL-1042');
    const rowAfterConfirm = page.locator('tr', { hasText: 'EP-HEL-1042' });
    await expect(rowAfterConfirm.locator('td').nth(4)).toHaveText('24');
    await expect(rowAfterConfirm.locator('td').nth(5)).toHaveText('8');
    await expect(rowAfterConfirm.locator('td').nth(6)).toHaveText('16');

    // Persistencia tras recargar la página
    await page.reload();
    await page.getByLabel('Buscar productos en inventario').fill('EP-HEL-1042');
    const rowAfterReload = page.locator('tr', { hasText: 'EP-HEL-1042' });
    await expect(rowAfterReload.locator('td').nth(4)).toHaveText('24');
    await expect(rowAfterReload.locator('td').nth(5)).toHaveText('8');

    // D. Preparación y Despacho -> debe reducir físico (24 -> 22) y reservado (8 -> 6)
    await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
    await page.getByRole('button', { name: `Ver detalle de ${orderCode}` }).click();
    await page.getByRole('button', { name: 'Pasar a preparación' }).click();
    await expect(page.locator('main').getByText('Preparación').first()).toBeVisible();

    await page.getByRole('button', { name: 'Registrar despacho' }).click();
    await expect(page.locator('main').getByText('Despachado').first()).toBeVisible();

    await page.getByRole('button', { name: 'Inventario', exact: true }).click();
    await page.getByLabel('Buscar productos en inventario').fill('EP-HEL-1042');
    const rowAfterDispatch = page.locator('tr', { hasText: 'EP-HEL-1042' });
    await expect(rowAfterDispatch.locator('td').nth(4)).toHaveText('22');
    await expect(rowAfterDispatch.locator('td').nth(5)).toHaveText('6');
    await expect(rowAfterDispatch.locator('td').nth(6)).toHaveText('16');

    // E. Confirmar entrega -> NO vuelve a descontar inventario
    await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
    await page.getByRole('button', { name: `Ver detalle de ${orderCode}` }).click();
    await page.getByRole('button', { name: 'Confirmar entrega' }).click();
    await expect(page.locator('main').getByText('Entregado').first()).toBeVisible();

    await page.getByRole('button', { name: 'Inventario', exact: true }).click();
    await page.getByLabel('Buscar productos en inventario').fill('EP-HEL-1042');
    const rowAfterDeliver = page.locator('tr', { hasText: 'EP-HEL-1042' });
    await expect(rowAfterDeliver.locator('td').nth(4)).toHaveText('22');
    await expect(rowAfterDeliver.locator('td').nth(5)).toHaveText('6');

    // F. Dashboard refleja el incremento de ventas persistidas
    await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
    const updatedSalesText = await page.getByTestId('kpi-sales').innerText();
    const updatedSalesPEN = parsePENValue(updatedSalesText);
    expect(updatedSalesPEN).toBeGreaterThan(initialSalesPEN);

    await uiLogoutFromBackoffice(page);
  });

  test('3. Cancelación de pedido confirmado libera reserva de inventario', async ({ page }) => {
    await uiLogin(page, 'admin@elpanol.demo', 'Admin360!');

    // PED-2026-187 tiene 12 und. de EP-IZA-5048 (58 físico, 12 reservado)
    await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
    await page.getByRole('button', { name: 'Ver detalle de PED-2026-187' }).click();
    await page.getByRole('button', { name: 'Confirmar pedido' }).click();
    await expect(page.locator('main').getByText('Confirmado').first()).toBeVisible();

    await page.getByRole('button', { name: 'Inventario', exact: true }).click();
    await page.getByLabel('Buscar productos en inventario').fill('EP-IZA-5048');
    await expect(page.locator('tr', { hasText: 'EP-IZA-5048' }).locator('td').nth(5)).toHaveText('24');

    // Cancelar el pedido -> debe liberar las 12 unidades reservadas (volver a 12)
    await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
    await page.getByRole('button', { name: 'Ver detalle de PED-2026-187' }).click();
    await page.getByRole('button', { name: 'Cancelar pedido' }).click();
    await expect(page.locator('main').getByText('Cancelado').first()).toBeVisible();

    await page.getByRole('button', { name: 'Inventario', exact: true }).click();
    await page.getByLabel('Buscar productos en inventario').fill('EP-IZA-5048');
    await expect(page.locator('tr', { hasText: 'EP-IZA-5048' }).locator('td').nth(5)).toHaveText('12');

    await uiLogoutFromBackoffice(page);
  });

  test('4. Prevención de stock negativo y rechazo de confirmación sin stock disponible', async ({
    page,
  }) => {
    await uiLogin(page, 'admin@elpanol.demo', 'Admin360!');

    // EP-IZA-5011 tiene 3 físico, 3 reservado, 0 disponible
    await page.getByRole('button', { name: 'Inventario', exact: true }).click();
    await page.getByLabel('Buscar productos en inventario').fill('EP-IZA-5011');
    await page.getByRole('button', { name: 'Ver detalle de EP-IZA-5011' }).click();
    await page.getByLabel('Variación (+/-)').fill('-5');
    await page.getByLabel('Motivo auditado').fill('Intento de stock negativo');
    await page.getByRole('button', { name: 'Registrar ajuste de stock' }).click();

    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('no puede quedar negativo');
    await page.getByRole('button', { name: 'Cerrar ventana' }).click();
    await expect(page.locator('tr', { hasText: 'EP-IZA-5011' }).locator('td').nth(4)).toHaveText('3');

    // También rechazar confirmación de un pedido sin stock disponible en UI
    const qRes = await page.request.post('/api/quotes', {
      data: {
        clientId: 'cli-01',
        validUntil: '2026-12-20',
        items: [
          {
            productId: 'prod-06',
            sku: 'EP-IZA-5011',
            productName: 'Tecles Eléctricos de Cadena 2 Toneladas Trifásico',
            quantity: 2,
            unitPricePEN: 5890,
            discountPercent: 0,
          },
        ],
        globalDiscountPercent: 0,
        notes: 'Test sin stock',
        status: 'Aceptada',
      },
    });
    expect(qRes.status()).toBe(201);
    const quote = (await qRes.json()) as { id: string };
    const oRes = await page.request.post(`/api/quotes/${quote.id}/convert`, { data: {} });
    expect(oRes.status()).toBe(201);
    const ord = (await oRes.json()) as { orderCode: string };

    await page.reload();
    await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
    await page.getByRole('button', { name: `Ver detalle de ${ord.orderCode}` }).click();
    await page.getByRole('button', { name: 'Confirmar pedido' }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText('Stock insuficiente');

    await uiLogoutFromBackoffice(page);
  });

  test('5. Acceso no autorizado y aislamiento multi-tenant para cliente B2B', async ({ page }) => {
    await uiLogin(page, 'compras@andinadelsur.demo', 'Cliente360!');
    await expect(page.getByRole('heading', { name: /Herramientas industriales certificadas/ })).toBeVisible();

    // Intentar acceder a ruta del Backoffice (/inventario)
    await page.goto('/inventario');
    await expect(page.getByRole('alert')).toContainText('Acceso no autorizado');
    await expect(page.getByRole('heading', { name: 'Inventario Industrial' })).toHaveCount(0);

    // Verificar en API que no puede leer pedidos de cli-02 ni ajustar inventario
    const crossOrderRes = await page.request.get('/api/orders/ord-03');
    expect(crossOrderRes.status()).toBe(403);

    const adjustRes = await page.request.post('/api/products/prod-01/adjust', {
      data: { delta: 10, reason: 'Intento B2B no autorizado' },
    });
    expect(adjustRes.status()).toBe(403);

    const forgeRfqRes = await page.request.post('/api/b2b/rfq', {
      data: { clientId: 'cli-02', items: [{ productId: 'prod-01', quantity: 1 }] },
    });
    expect(forgeRfqRes.status()).toBe(403);
  });

  test('6. Concurrencia: dos pedidos compitiendo por el mismo inventario solo confirman uno', async ({
    page,
  }) => {
    await uiLogin(page, 'admin@elpanol.demo', 'Admin360!');
    await expect(page.getByRole('heading', { name: 'Resumen Ejecutivo Operativo' })).toBeVisible();

    const prodRes = await page.request.post('/api/products', {
      data: {
        sku: 'EP-E2E-RACE',
        name: 'Equipo Competencia Concurrencia',
        brand: 'Gedore',
        category: 'Medición y Torque',
        unitPricePEN: 1500,
        minStock: 1,
        warehouse: 'Lima Ate Central',
        initialPhysicalStock: 5,
      },
    });
    expect(prodRes.status()).toBe(201);
    const prod = (await prodRes.json()) as { id: string };

    const createOrderFor4 = async () => {
      const qRes = await page.request.post('/api/quotes', {
        data: {
          clientId: 'cli-01',
          validUntil: '2026-12-20',
          items: [
            {
              productId: prod.id,
              sku: 'EP-E2E-RACE',
              productName: 'Equipo Competencia Concurrencia',
              quantity: 4,
              unitPricePEN: 1500,
              discountPercent: 0,
            },
          ],
          globalDiscountPercent: 0,
          notes: 'Concurrencia E2E',
          status: 'Aceptada',
        },
      });
      expect(qRes.status()).toBe(201);
      const quote = (await qRes.json()) as { id: string };
      const oRes = await page.request.post(`/api/quotes/${quote.id}/convert`, { data: {} });
      expect(oRes.status()).toBe(201);
      const ord = (await oRes.json()) as { orderId: string };
      return ord.orderId;
    };

    const [order1, order2] = await Promise.all([createOrderFor4(), createOrderFor4()]);

    const [conf1, conf2] = await Promise.all([
      page.request.post(`/api/orders/${order1}/confirm`, { data: {} }),
      page.request.post(`/api/orders/${order2}/confirm`, { data: {} }),
    ]);

    const statuses = [conf1.status(), conf2.status()].sort();
    expect(statuses).toEqual([200, 409]);

    const dsRes = await page.request.get('/api/dataset');
    const ds = (await dsRes.json()) as {
      products: { id: string; physicalStock: number; reservedStock: number }[];
    };
    const item = ds.products.find((p) => p.id === prod.id)!;
    expect(item.physicalStock).toBe(5);
    expect(item.reservedStock).toBe(4);
  });
});
