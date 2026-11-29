export type UserRole = 'admin' | 'comercial' | 'logistica' | 'cliente_b2b';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  clientId: string | null;
}

export type AppRoute =
  | 'dashboard'
  | 'inventario'
  | 'clientes'
  | 'crm'
  | 'cotizaciones'
  | 'pedidos'
  | 'importaciones'
  | 'reportes'
  | 'configuracion'
  | 'portal-b2b';

export type WarehouseName = 'Lima Ate Central' | 'Callao Logístico' | 'Arequipa Sur';

export type ProductCategory =
  | 'Herramientas Eléctricas'
  | 'Medición y Torque'
  | 'Soldadura Industrial'
  | 'Aire Comprimido'
  | 'Izaje y Carga'
  | 'Corte y Abrasivos';

export type InventoryStatus = 'Óptimo' | 'Bajo' | 'Crítico' | 'Sin stock';

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: ProductCategory;
  unitPricePEN: number;
  physicalStock: number;
  reservedStock: number;
  minStock: number;
  warehouse: WarehouseName;
  unitOfMeasure: string;
  leadTimeDays: number;
  imageUrl?: string;
  imageCropZoom?: boolean;
  technicalSummary: string;
  specs: Record<string, string>;
  featuredB2B?: boolean;
}

export type ClientSector =
  | 'Minería'
  | 'Construcción'
  | 'Metalmecánica'
  | 'Energía'
  | 'Agroindustria';

export interface ClientCompany {
  id: string;
  ruc: string;
  businessName: string;
  tradeName: string;
  sector: ClientSector;
  city: string;
  address: string;
  contactName: string;
  contactRole: string;
  contactEmail: string;
  contactPhone: string;
  creditLimitPEN: number;
  paymentTerms: string;
  status: 'Activo' | 'En revisión' | 'Inactivo';
  createdAt: string;
}

export type CrmStage =
  | 'Nuevo'
  | 'Contactado'
  | 'Cotizado'
  | 'Negociación'
  | 'Ganado'
  | 'Perdido';

export interface CrmOpportunity {
  id: string;
  code: string;
  title: string;
  clientId: string;
  stage: CrmStage;
  estimatedValuePEN: number;
  probability: number;
  ownerName: string;
  expectedCloseDate: string;
  source: 'Ejecutivo Comercial' | 'Portal B2B' | 'Licitación Privada' | 'Referido Industrial';
  notes: string;
  quoteId?: string;
  orderId?: string;
  updatedAt: string;
}

export type QuoteStatus = 'Borrador' | 'Enviada' | 'Aceptada' | 'Rechazada' | 'Vencida';

export interface QuoteItem {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitPricePEN: number;
  discountPercent: number;
}

export interface Quote {
  id: string;
  code: string;
  clientId: string;
  opportunityId?: string;
  createdAt: string;
  validUntil: string;
  status: QuoteStatus;
  items: QuoteItem[];
  globalDiscountPercent: number;
  taxRate: number;
  notes: string;
  source: 'Backoffice' | 'Portal B2B';
  convertedOrderId?: string;
}

export type OrderStatus =
  | 'Pendiente'
  | 'Confirmado'
  | 'Preparación'
  | 'Despachado'
  | 'Entregado'
  | 'Cancelado';

export interface OrderTimelineEvent {
  id: string;
  status: OrderStatus;
  timestamp: string;
  actor: string;
  note: string;
}

export interface OrderItem {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitPricePEN: number;
  discountPercent: number;
}

export interface Order {
  id: string;
  code: string;
  clientId: string;
  quoteId?: string;
  quoteCode?: string;
  opportunityId?: string;
  createdAt: string;
  promisedDate: string;
  actualDeliveryDate: string | null;
  status: OrderStatus;
  warehouse: WarehouseName;
  shippingAddress: string;
  items: OrderItem[];
  subtotalPEN: number;
  discountPEN: number;
  taxPEN: number;
  totalPEN: number;
  timeline: OrderTimelineEvent[];
}

export type InventoryMovementType =
  | 'RESERVA'
  | 'LIBERACION'
  | 'DESPACHO'
  | 'AJUSTE_POSITIVO'
  | 'AJUSTE_NEGATIVO';

export interface InventoryMovement {
  id: string;
  productId: string;
  orderId?: string;
  movementType: InventoryMovementType;
  quantity: number;
  physicalBefore: number;
  physicalAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  reason: string;
  actorName: string;
  createdAt: string;
}

export type ShipmentStatus = 'En tránsito' | 'En aduana' | 'Nacionalizado' | 'En almacén';

export interface ImportShipment {
  id: string;
  code: string;
  supplierName: string;
  originCountry: string;
  incoterm: 'FOB' | 'CIF' | 'EXW';
  destinationPort: string;
  exchangeRatePEN: number;
  fobUSD: number;
  freightUSD: number;
  insuranceUSD: number;
  customsUSD: number;
  otherLogisticsUSD: number;
  status: ShipmentStatus;
  etaDate: string;
  arrivalDate: string | null;
  itemSummary: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorRole: string;
  actorEmail?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface MonthlyMetricPoint {
  monthKey: string;
  monthLabel: string;
  salesPEN: number;
  targetSalesPEN: number;
  ordersCount: number;
  onTimeRatePercent: number | null;
  importSurchargePercent: number | null;
}

export interface OperationalAlert {
  id: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  description: string;
  targetRoute: AppRoute;
  entityId?: string;
  timestamp: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timeAgo: string;
  read: boolean;
  targetRoute: AppRoute;
}

export interface KpiTargets {
  salesGrowthPercent: number;
  onTimeDeliveryPercent: number;
  maxImportSurchargePercent: number;
}

export interface B2BCartItem {
  productId: string;
  quantity: number;
}

export interface AppDataset {
  products: Product[];
  clients: ClientCompany[];
  opportunities: CrmOpportunity[];
  quotes: Quote[];
  orders: Order[];
  shipments: ImportShipment[];
  inventoryMovements: InventoryMovement[];
  auditLogs: AuditLogEntry[];
  notifications: AppNotification[];
}
