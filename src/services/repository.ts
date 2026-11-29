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

export interface AppRepository {
  readonly providerName: string;
  readonly isSupabaseMode: boolean;

  getCurrentUser(): Promise<AuthUser | null>;
  login(email: string, password: string): Promise<AuthUser>;
  logout(): Promise<void>;

  loadDataset(): Promise<AppDataset>;

  createProduct(input: {
    sku: string;
    name: string;
    brand: string;
    category: Product['category'];
    unitPricePEN: number;
    minStock: number;
    warehouse: WarehouseName;
    technicalSummary?: string;
    initialPhysicalStock?: number;
  }): Promise<{ id: string; sku: string }>;

  adjustInventory(input: {
    productId: string;
    delta: number;
    reason: string;
    idempotencyKey: string;
  }): Promise<{ productId: string; physicalStock: number; reservedStock: number; availableStock: number }>;

  createClient(input: Omit<ClientCompany, 'id' | 'createdAt'>): Promise<{ id: string }>;

  createOpportunity(
    input: Omit<CrmOpportunity, 'id' | 'code' | 'updatedAt'>
  ): Promise<{ id: string; code: string }>;

  moveOpportunityStage(opportunityId: string, nextStage: CrmStage): Promise<void>;

  createQuote(input: {
    clientId: string;
    validUntil: string;
    items: QuoteItem[];
    globalDiscountPercent: number;
    notes: string;
    status: QuoteStatus;
  }): Promise<{ id: string; code: string }>;

  updateQuoteStatus(quoteId: string, status: QuoteStatus): Promise<void>;

  convertQuoteToOrder(quoteId: string): Promise<{ orderId: string; orderCode: string; idempotent: boolean }>;

  submitB2BQuoteRequest(input: {
    clientId?: string;
    items: { productId: string; quantity: number }[];
    notes: string;
  }): Promise<{ quoteId: string; quoteCode: string; opportunityId: string; opportunityCode: string }>;

  confirmOrder(orderId: string, note?: string): Promise<{ orderId: string; status: OrderStatus }>;
  prepareOrder(orderId: string, note?: string): Promise<{ orderId: string; status: OrderStatus }>;
  dispatchOrder(orderId: string, note?: string): Promise<{ orderId: string; status: OrderStatus }>;
  deliverOrder(
    orderId: string,
    actualDeliveryDate?: string,
    note?: string
  ): Promise<{ orderId: string; status: OrderStatus }>;
  cancelOrder(orderId: string, note?: string): Promise<{ orderId: string; status: OrderStatus }>;

  createShipment(input: Omit<ImportShipment, 'id' | 'code'>): Promise<{ id: string; code: string }>;
  markAllNotificationsRead(): Promise<void>;
  resetDemoData(): Promise<void>;
}
