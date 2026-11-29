import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { calculateImportLandedCost, calculateQuoteTotals, getInventoryStatus } from '../domain/calculations';
import { getTodayLimaISO } from '../lib/utils';
import { B2B_ACTIVE_CLIENT_ID, createInitialSeedDataset } from '../services/mockSeedData';
import { appRepository } from '../services/repository';
import type {
  AppDataset,
  AppRoute,
  B2BCartItem,
  ClientCompany,
  CrmOpportunity,
  CrmStage,
  ImportShipment,
  OperationalAlert,
  Order,
  OrderStatus,
  Product,
  Quote,
  QuoteItem,
  QuoteStatus,
} from '../types/domain';

interface ToastBanner {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

interface AppDataContextValue {
  dataset: AppDataset;
  isLoading: boolean;
  errorMessage: string | null;
  simulatedLoading: boolean;
  simulatedError: boolean;
  setSimulatedLoading: (value: boolean) => void;
  setSimulatedError: (value: boolean) => void;
  retryLoad: () => Promise<void>;
  resetDemoData: () => Promise<void>;

  // Navigation helpers
  activeRoute: AppRoute;
  selectedOrderId: string | null;
  selectedClientId: string | null;
  selectedProductId: string | null;
  navigate: (route: AppRoute, options?: { orderId?: string; clientId?: string; productId?: string }) => void;

  // Derived data
  operationalAlerts: OperationalAlert[];
  unreadNotificationsCount: number;
  markAllNotificationsRead: () => void;

  // Domain actions
  addProduct: (input: Omit<Product, 'id'>) => Product;
  addClient: (input: Omit<ClientCompany, 'id' | 'createdAt'>) => ClientCompany;
  addOpportunity: (input: Omit<CrmOpportunity, 'id' | 'code' | 'updatedAt'>) => CrmOpportunity;
  moveOpportunityStage: (opportunityId: string, nextStage: CrmStage) => void;
  addQuote: (input: {
    clientId: string;
    validUntil: string;
    items: QuoteItem[];
    globalDiscountPercent: number;
    notes: string;
    status: QuoteStatus;
    source: 'Backoffice' | 'Portal B2B';
  }) => Quote;
  updateQuoteStatus: (quoteId: string, status: QuoteStatus) => void;
  convertQuoteToOrder: (quoteId: string) => Order | null;
  advanceOrderStatus: (orderId: string, nextStatus: OrderStatus, note?: string) => void;
  addShipment: (input: Omit<ImportShipment, 'id' | 'code'>) => ImportShipment;

  // B2B Portal RFQ Cart
  b2bClientId: string;
  b2bCart: B2BCartItem[];
  addToB2BCart: (productId: string, qty?: number) => void;
  updateB2BCartQty: (productId: string, qty: number) => void;
  removeFromB2BCart: (productId: string) => void;
  clearB2BCart: () => void;
  submitB2BQuoteRequest: (notes: string) => Quote | null;

  // Feedback toast
  toast: ToastBanner | null;
  dismissToast: () => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

const ROUTE_PATHS: Record<AppRoute, string> = {
  dashboard: '/',
  inventario: '/inventario',
  clientes: '/clientes',
  crm: '/crm',
  cotizaciones: '/cotizaciones',
  pedidos: '/pedidos',
  importaciones: '/importaciones',
  reportes: '/reportes',
  configuracion: '/configuracion',
  'portal-b2b': '/portal-b2b',
};

function parseRouteFromLocation(): AppRoute {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const match = (Object.entries(ROUTE_PATHS) as [AppRoute, string][]).find(([, p]) => p === path);
  return match ? match[0] : 'dashboard';
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [dataset, setDataset] = useState<AppDataset>(() => createInitialSeedDataset());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [simulatedLoading, setSimulatedLoading] = useState<boolean>(false);
  const [simulatedError, setSimulatedError] = useState<boolean>(false);

  const [activeRoute, setActiveRoute] = useState<AppRoute>(() => parseRouteFromLocation());
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  const [b2bCart, setB2BCart] = useState<B2BCartItem[]>([
    { productId: 'prod-01', quantity: 2 },
    { productId: 'prod-03', quantity: 1 },
  ]);
  const [toast, setToast] = useState<ToastBanner | null>(null);

  const showToast = useCallback((message: string, tone: ToastBanner['tone'] = 'success') => {
    const id = `toast-${Date.now()}`;
    setToast({ id, tone, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadFromRepo = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const loaded = await appRepository.loadDataset();
      setDataset(loaded);
    } catch {
      setErrorMessage('No se pudo cargar el repositorio local de demostración.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFromRepo();
  }, [loadFromRepo]);

  useEffect(() => {
    const onPopState = () => {
      setActiveRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const persistUpdate = useCallback((updater: (prev: AppDataset) => AppDataset) => {
    setDataset((prev) => {
      const next = updater(prev);
      void appRepository.saveDataset(next);
      return next;
    });
  }, []);

  const navigate = useCallback(
    (route: AppRoute, options?: { orderId?: string; clientId?: string; productId?: string }) => {
      setActiveRoute(route);
      setSelectedOrderId(options?.orderId ?? null);
      setSelectedClientId(options?.clientId ?? null);
      setSelectedProductId(options?.productId ?? null);
      const nextPath = ROUTE_PATHS[route] ?? '/';
      if (window.location.pathname !== nextPath) {
        window.history.pushState({}, '', nextPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const resetDemoData = useCallback(async () => {
    setSimulatedError(false);
    setSimulatedLoading(false);
    const fresh = await appRepository.resetDataset();
    setDataset(fresh);
    setB2BCart([
      { productId: 'prod-01', quantity: 2 },
      { productId: 'prod-03', quantity: 1 },
    ]);
    showToast('Datos de demostración restablecidos al estado inicial.', 'info');
  }, [showToast]);

  const markAllNotificationsRead = useCallback(() => {
    persistUpdate((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, [persistUpdate]);

  const addProduct = useCallback(
    (input: Omit<Product, 'id'>): Product => {
      const created: Product = {
        ...input,
        id: `prod-${Date.now()}`,
      };
      persistUpdate((prev) => ({
        ...prev,
        products: [created, ...prev.products],
      }));
      showToast(`Producto ${created.sku} registrado en el catálogo prototipo.`);
      return created;
    },
    [persistUpdate, showToast]
  );

  const addClient = useCallback(
    (input: Omit<ClientCompany, 'id' | 'createdAt'>): ClientCompany => {
      const created: ClientCompany = {
        ...input,
        id: `cli-${Date.now()}`,
        createdAt: getTodayLimaISO(),
      };
      persistUpdate((prev) => ({
        ...prev,
        clients: [created, ...prev.clients],
      }));
      showToast(`Empresa ${created.tradeName} agregada al directorio B2B.`);
      return created;
    },
    [persistUpdate, showToast]
  );

  const addOpportunity = useCallback(
    (input: Omit<CrmOpportunity, 'id' | 'code' | 'updatedAt'>): CrmOpportunity => {
      const nextNum = 109 + dataset.opportunities.length;
      const created: CrmOpportunity = {
        ...input,
        id: `opp-${Date.now()}`,
        code: `CRM-2026-${nextNum}`,
        updatedAt: getTodayLimaISO(),
      };
      persistUpdate((prev) => ({
        ...prev,
        opportunities: [created, ...prev.opportunities],
      }));
      showToast(`Oportunidad ${created.code} creada en etapa ${created.stage}.`);
      return created;
    },
    [dataset.opportunities.length, persistUpdate, showToast]
  );

  const moveOpportunityStage = useCallback(
    (opportunityId: string, nextStage: CrmStage) => {
      const stageProb: Record<CrmStage, number> = {
        Nuevo: 20,
        Contactado: 35,
        Cotizado: 55,
        Negociación: 75,
        Ganado: 100,
        Perdido: 0,
      };
      persistUpdate((prev) => ({
        ...prev,
        opportunities: prev.opportunities.map((o) =>
          o.id === opportunityId
            ? { ...o, stage: nextStage, probability: stageProb[nextStage], updatedAt: getTodayLimaISO() }
            : o
        ),
      }));
      showToast(`Oportunidad movida a etapa "${nextStage}".`, 'info');
    },
    [persistUpdate, showToast]
  );

  const addQuote = useCallback(
    (input: {
      clientId: string;
      validUntil: string;
      items: QuoteItem[];
      globalDiscountPercent: number;
      notes: string;
      status: QuoteStatus;
      source: 'Backoffice' | 'Portal B2B';
    }): Quote => {
      const nextSeq = String(45 + dataset.quotes.length).padStart(3, '0');
      const created: Quote = {
        id: `cot-${Date.now()}`,
        code: `COT-2026-${nextSeq}`,
        clientId: input.clientId,
        createdAt: getTodayLimaISO(),
        validUntil: input.validUntil,
        status: input.status,
        items: input.items,
        globalDiscountPercent: input.globalDiscountPercent,
        taxRate: 0.18,
        notes: input.notes,
        source: input.source,
      };
      persistUpdate((prev) => ({
        ...prev,
        quotes: [created, ...prev.quotes],
        notifications: [
          {
            id: `not-${Date.now()}`,
            title:
              input.source === 'Portal B2B'
                ? `Nueva solicitud B2B ${created.code}`
                : `Cotización ${created.code} creada`,
            message: `Propuesta comercial registrada con ${created.items.length} ítem(s) en estado ${created.status}.`,
            timeAgo: 'Ahora',
            read: false,
            targetRoute: 'cotizaciones',
          },
          ...prev.notifications,
        ],
      }));
      showToast(`Cotización ${created.code} registrada correctamente.`);
      return created;
    },
    [dataset.quotes.length, persistUpdate, showToast]
  );

  const updateQuoteStatus = useCallback(
    (quoteId: string, status: QuoteStatus) => {
      persistUpdate((prev) => ({
        ...prev,
        quotes: prev.quotes.map((q) => (q.id === quoteId ? { ...q, status } : q)),
      }));
      showToast(`Estado de cotización actualizado a "${status}".`, 'info');
    },
    [persistUpdate, showToast]
  );

  const convertQuoteToOrder = useCallback(
    (quoteId: string): Order | null => {
      const quote = dataset.quotes.find((q) => q.id === quoteId);
      if (!quote || quote.status !== 'Aceptada' || quote.convertedOrderId) return null;
      const client = dataset.clients.find((c) => c.id === quote.clientId);
      const totals = calculateQuoteTotals(quote.items, quote.globalDiscountPercent, quote.taxRate);
      const todayISO = getTodayLimaISO();
      const promised = new Date(`${todayISO}T12:00:00-05:00`);
      promised.setDate(promised.getDate() + 5);
      const promisedISO = promised.toISOString().slice(0, 10);

      const nextOrderNum = 188 + dataset.orders.length;
      const newOrder: Order = {
        id: `ord-${Date.now()}`,
        code: `PED-2026-${nextOrderNum}`,
        clientId: quote.clientId,
        quoteId: quote.id,
        quoteCode: quote.code,
        createdAt: todayISO,
        promisedDate: promisedISO,
        actualDeliveryDate: null,
        status: 'Pendiente',
        warehouse: 'Lima Ate Central',
        shippingAddress: client?.address ?? 'Dirección comercial Lima',
        items: quote.items.map((item) => ({ ...item })),
        subtotalPEN: totals.subtotalPEN,
        discountPEN: totals.lineDiscountsPEN + totals.globalDiscountPEN,
        taxPEN: totals.taxPEN,
        totalPEN: totals.totalPEN,
        timeline: [
          {
            id: `ev-${Date.now()}`,
            status: 'Pendiente',
            timestamp: new Date().toISOString(),
            actor: 'Backoffice Comercial',
            note: `Pedido generado automáticamente desde cotización aprobada ${quote.code}.`,
          },
        ],
      };

      persistUpdate((prev) => ({
        ...prev,
        orders: [newOrder, ...prev.orders],
        quotes: prev.quotes.map((q) =>
          q.id === quoteId ? { ...q, convertedOrderId: newOrder.id } : q
        ),
        notifications: [
          {
            id: `not-${Date.now()}`,
            title: `Pedido ${newOrder.code} creado desde ${quote.code}`,
            message: `Listo para validación comercial y preparación logística.`,
            timeAgo: 'Ahora',
            read: false,
            targetRoute: 'pedidos',
          },
          ...prev.notifications,
        ],
      }));
      showToast(`Cotización ${quote.code} convertida en pedido ${newOrder.code}.`);
      return newOrder;
    },
    [dataset.clients, dataset.orders.length, dataset.quotes, persistUpdate, showToast]
  );

  const advanceOrderStatus = useCallback(
    (orderId: string, nextStatus: OrderStatus, note?: string) => {
      const todayISO = getTodayLimaISO();
      persistUpdate((prev) => ({
        ...prev,
        orders: prev.orders.map((order) => {
          if (order.id !== orderId) return order;
          return {
            ...order,
            status: nextStatus,
            actualDeliveryDate: nextStatus === 'Entregado' ? todayISO : order.actualDeliveryDate,
            timeline: [
              ...order.timeline,
              {
                id: `ev-${Date.now()}`,
                status: nextStatus,
                timestamp: new Date().toISOString(),
                actor: 'Operaciones EL PAÑOL 360',
                note: note?.trim() || `Estado actualizado a ${nextStatus}.`,
              },
            ],
          };
        }),
      }));
      showToast(`Pedido actualizado a estado "${nextStatus}".`, 'info');
    },
    [persistUpdate, showToast]
  );

  const addShipment = useCallback(
    (input: Omit<ImportShipment, 'id' | 'code'>): ImportShipment => {
      const nextNum = String(24 + dataset.shipments.length).padStart(3, '0');
      const created: ImportShipment = {
        ...input,
        id: `imp-${Date.now()}`,
        code: `IMP-2026-${nextNum}`,
      };
      persistUpdate((prev) => ({
        ...prev,
        shipments: [created, ...prev.shipments],
      }));
      showToast(`Embarque ${created.code} registrado en el módulo de importaciones.`);
      return created;
    },
    [dataset.shipments.length, persistUpdate, showToast]
  );

  // B2B Cart handlers
  const addToB2BCart = useCallback(
    (productId: string, qty = 1) => {
      setB2BCart((prev) => {
        const existing = prev.find((item) => item.productId === productId);
        if (existing) {
          return prev.map((item) =>
            item.productId === productId ? { ...item, quantity: item.quantity + qty } : item
          );
        }
        return [...prev, { productId, quantity: qty }];
      });
      showToast('Producto agregado a la solicitud de cotización.');
    },
    [showToast]
  );

  const updateB2BCartQty = useCallback((productId: string, qty: number) => {
    if (qty <= 0) {
      setB2BCart((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    setB2BCart((prev) =>
      prev.map((item) => (item.productId === productId ? { ...item, quantity: qty } : item))
    );
  }, []);

  const removeFromB2BCart = useCallback((productId: string) => {
    setB2BCart((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearB2BCart = useCallback(() => {
    setB2BCart([]);
  }, []);

  const submitB2BQuoteRequest = useCallback(
    (notes: string): Quote | null => {
      if (b2bCart.length === 0) return null;
      const items: QuoteItem[] = b2bCart
        .map((c) => {
          const product = dataset.products.find((p) => p.id === c.productId);
          if (!product) return null;
          return {
            productId: product.id,
            sku: product.sku,
            productName: product.name,
            quantity: c.quantity,
            unitPricePEN: product.unitPricePEN,
            discountPercent: 0,
          };
        })
        .filter((x): x is QuoteItem => x !== null);

      if (items.length === 0) return null;
      const todayISO = getTodayLimaISO();
      const valid = new Date(`${todayISO}T12:00:00-05:00`);
      valid.setDate(valid.getDate() + 10);

      const created = addQuote({
        clientId: B2B_ACTIVE_CLIENT_ID,
        validUntil: valid.toISOString().slice(0, 10),
        items,
        globalDiscountPercent: 0,
        notes:
          notes.trim() ||
          'Solicitud de cotización B2B enviada desde el portal de clientes (sin pago en línea).',
        status: 'Enviada',
        source: 'Portal B2B',
      });
      setB2BCart([]);
      return created;
    },
    [addQuote, b2bCart, dataset.products]
  );

  const operationalAlerts = useMemo<OperationalAlert[]>(() => {
    const alerts: OperationalAlert[] = [];

    const criticalProducts = dataset.products.filter((p) => {
      const st = getInventoryStatus(p);
      return st === 'Sin stock' || st === 'Crítico';
    });
    for (const prod of criticalProducts.slice(0, 2)) {
      const st = getInventoryStatus(prod);
      alerts.push({
        id: `al-inv-${prod.id}`,
        severity: st === 'Sin stock' ? 'error' : 'warning',
        title: `${st}: ${prod.sku} — ${prod.name}`,
        description: `Disponible: ${Math.max(0, prod.physicalStock - prod.reservedStock)} und. (mínimo ${prod.minStock}) en ${prod.warehouse}.`,
        targetRoute: 'inventario',
        entityId: prod.id,
        timestamp: 'Inventario',
      });
    }

    for (const shipment of dataset.shipments) {
      const breakdown = calculateImportLandedCost(shipment);
      if (!breakdown.withinTarget) {
        alerts.push({
          id: `al-imp-${shipment.id}`,
          severity: 'error',
          title: `Sobrecosto de importación en ${shipment.code} (${breakdown.surchargePercent.toFixed(1)}%)`,
          description: `${shipment.supplierName} excede la meta máxima referencial de 10% en +${breakdown.varianceFromTargetPercent.toFixed(1)} pp.`,
          targetRoute: 'importaciones',
          entityId: shipment.id,
          timestamp: 'Importaciones',
        });
      }
    }

    const readyQuote = dataset.quotes.find((q) => q.status === 'Aceptada' && !q.convertedOrderId);
    if (readyQuote) {
      const client = dataset.clients.find((c) => c.id === readyQuote.clientId);
      alerts.push({
        id: `al-cot-${readyQuote.id}`,
        severity: 'info',
        title: `Cotización ${readyQuote.code} aprobada pendiente de conversión`,
        description: `${client?.tradeName ?? 'Cliente B2B'} confirmó la propuesta; lista para generar pedido.`,
        targetRoute: 'cotizaciones',
        entityId: readyQuote.id,
        timestamp: 'Cotizaciones',
      });
    }

    const delayedOrder = dataset.orders.find(
      (o) => o.status === 'Entregado' && o.actualDeliveryDate && o.actualDeliveryDate > o.promisedDate
    );
    if (delayedOrder) {
      alerts.push({
        id: `al-ord-${delayedOrder.id}`,
        severity: 'warning',
        title: `Entrega fuera de plazo registrada en ${delayedOrder.code}`,
        description: `Prometida ${delayedOrder.promisedDate} vs. entregada ${delayedOrder.actualDeliveryDate}. Impacta indicador OTIF.`,
        targetRoute: 'pedidos',
        entityId: delayedOrder.id,
        timestamp: 'Logística',
      });
    }

    return alerts;
  }, [dataset.clients, dataset.orders, dataset.products, dataset.quotes, dataset.shipments]);

  const unreadNotificationsCount = useMemo(
    () => dataset.notifications.filter((n) => !n.read).length,
    [dataset.notifications]
  );

  const value: AppDataContextValue = {
    dataset,
    isLoading: isLoading || simulatedLoading,
    errorMessage: simulatedError
      ? 'Error simulado de conexión con el origen de datos. Usa "Reintentar" o desactiva el modo de prueba en Configuración.'
      : errorMessage,
    simulatedLoading,
    simulatedError,
    setSimulatedLoading,
    setSimulatedError,
    retryLoad: async () => {
      setSimulatedError(false);
      await loadFromRepo();
    },
    resetDemoData,
    activeRoute,
    selectedOrderId,
    selectedClientId,
    selectedProductId,
    navigate,
    operationalAlerts,
    unreadNotificationsCount,
    markAllNotificationsRead,
    addProduct,
    addClient,
    addOpportunity,
    moveOpportunityStage,
    addQuote,
    updateQuoteStatus,
    convertQuoteToOrder,
    advanceOrderStatus,
    addShipment,
    b2bClientId: B2B_ACTIVE_CLIENT_ID,
    b2bCart,
    addToB2BCart,
    updateB2BCartQty,
    removeFromB2BCart,
    clearB2BCart,
    submitB2BQuoteRequest,
    toast,
    dismissToast: () => setToast(null),
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData debe usarse dentro de AppDataProvider');
  }
  return ctx;
}
