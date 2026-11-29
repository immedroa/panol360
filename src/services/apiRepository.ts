import type {
  AppDataset,
  AuthUser,
  ClientCompany,
  CrmOpportunity,
  CrmStage,
  ImportShipment,
  OrderStatus,
  Product,
  QuoteItem,
  QuoteStatus,
  WarehouseName,
} from '../types/domain';
import type { AppRepository } from './repository';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const errMsg =
      (parsed as { error?: { message?: string } } | null)?.error?.message ||
      `Error HTTP ${res.status} al comunicarse con el servidor.`;
    throw new Error(errMsg);
  }

  return parsed as T;
}

export class ApiRepository implements AppRepository {
  readonly providerName = 'Motor Transaccional Local (Express + SQLite WAL)';
  readonly isSupabaseMode = false;

  async getCurrentUser(): Promise<AuthUser | null> {
    try {
      const data = await requestJson<{ user: AuthUser }>('/api/auth/me');
      return data.user;
    } catch {
      return null;
    }
  }

  async login(email: string, password: string): Promise<AuthUser> {
    const data = await requestJson<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    return data.user;
  }

  async logout(): Promise<void> {
    await requestJson('/api/auth/logout', { method: 'POST' });
  }

  async loadDataset(): Promise<AppDataset> {
    return requestJson<AppDataset>('/api/dataset');
  }

  async createProduct(input: {
    sku: string;
    name: string;
    brand: string;
    category: Product['category'];
    unitPricePEN: number;
    minStock: number;
    warehouse: WarehouseName;
    technicalSummary?: string;
    initialPhysicalStock?: number;
  }): Promise<{ id: string; sku: string }> {
    return requestJson('/api/products', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async adjustInventory(input: {
    productId: string;
    delta: number;
    reason: string;
    idempotencyKey: string;
  }): Promise<{ productId: string; physicalStock: number; reservedStock: number; availableStock: number }> {
    return requestJson(`/api/products/${encodeURIComponent(input.productId)}/adjust`, {
      method: 'POST',
      body: JSON.stringify({
        delta: input.delta,
        reason: input.reason,
        idempotencyKey: input.idempotencyKey,
      }),
    });
  }

  async createClient(input: Omit<ClientCompany, 'id' | 'createdAt'>): Promise<{ id: string }> {
    return requestJson('/api/clients', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async createOpportunity(
    input: Omit<CrmOpportunity, 'id' | 'code' | 'updatedAt'>
  ): Promise<{ id: string; code: string }> {
    return requestJson('/api/opportunities', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async moveOpportunityStage(opportunityId: string, nextStage: CrmStage): Promise<void> {
    await requestJson(`/api/opportunities/${encodeURIComponent(opportunityId)}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage: nextStage }),
    });
  }

  async createQuote(input: {
    clientId: string;
    validUntil: string;
    items: QuoteItem[];
    globalDiscountPercent: number;
    notes: string;
    status: QuoteStatus;
  }): Promise<{ id: string; code: string }> {
    return requestJson('/api/quotes', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateQuoteStatus(quoteId: string, status: QuoteStatus): Promise<void> {
    await requestJson(`/api/quotes/${encodeURIComponent(quoteId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  async convertQuoteToOrder(
    quoteId: string
  ): Promise<{ orderId: string; orderCode: string; idempotent: boolean }> {
    return requestJson(`/api/quotes/${encodeURIComponent(quoteId)}/convert`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async submitB2BQuoteRequest(input: {
    clientId?: string;
    items: { productId: string; quantity: number }[];
    notes: string;
  }): Promise<{ quoteId: string; quoteCode: string; opportunityId: string; opportunityCode: string }> {
    return requestJson('/api/b2b/rfq', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async confirmOrder(orderId: string, note?: string): Promise<{ orderId: string; status: OrderStatus }> {
    return requestJson(`/api/orders/${encodeURIComponent(orderId)}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  async prepareOrder(orderId: string, note?: string): Promise<{ orderId: string; status: OrderStatus }> {
    return requestJson(`/api/orders/${encodeURIComponent(orderId)}/prepare`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  async dispatchOrder(orderId: string, note?: string): Promise<{ orderId: string; status: OrderStatus }> {
    return requestJson(`/api/orders/${encodeURIComponent(orderId)}/dispatch`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  async deliverOrder(
    orderId: string,
    actualDeliveryDate?: string,
    note?: string
  ): Promise<{ orderId: string; status: OrderStatus }> {
    return requestJson(`/api/orders/${encodeURIComponent(orderId)}/deliver`, {
      method: 'POST',
      body: JSON.stringify({ actualDeliveryDate, note }),
    });
  }

  async cancelOrder(orderId: string, note?: string): Promise<{ orderId: string; status: OrderStatus }> {
    return requestJson(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  async createShipment(input: Omit<ImportShipment, 'id' | 'code'>): Promise<{ id: string; code: string }> {
    return requestJson('/api/shipments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async markAllNotificationsRead(): Promise<void> {
    await requestJson('/api/notifications/read-all', { method: 'POST' });
  }

  async resetDemoData(): Promise<void> {
    await requestJson('/api/demo/reset', { method: 'POST' });
  }
}
