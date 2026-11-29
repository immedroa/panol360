import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { calculateImportLandedCost, getInventoryStatus } from '../domain/calculations';
import { appRepository } from '../services/repositoryFactory';
import type {
  AppDataset,
  AppRoute,
  AuthUser,
  B2BCartItem,
  ClientCompany,
  CrmOpportunity,
  CrmStage,
  ImportShipment,
  OperationalAlert,
  OrderStatus,
  Product,
  QuoteItem,
  QuoteStatus,
  WarehouseName,
} from '../types/domain';

interface ToastBanner {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

const EMPTY_DATASET: AppDataset = {
  products: [],
  clients: [],
  opportunities: [],
  quotes: [],
  orders: [],
  shipments: [],
  inventoryMovements: [],
  auditLogs: [],
  notifications: [],
};

interface AppDataContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;

  dataset: AppDataset;
  isLoading: boolean;
  errorMessage: string | null;
  simulatedLoading: boolean;
  simulatedError: boolean;
  setSimulatedLoading: (value: boolean) => void;
  setSimulatedError: (value: boolean) => void;
  retryLoad: () => Promise<void>;
  resetDemoData: () => Promise<void>;

  activeRoute: AppRoute;
  selectedOrderId: string | null;
  selectedClientId: string | null;
  selectedProductId: string | null;
  navigate: (route: AppRoute, options?: { orderId?: string; clientId?: string; productId?: string }) => void;

  operationalAlerts: OperationalAlert[];
  unreadNotificationsCount: number;
  markAllNotificationsRead: () => Promise<void>;

  addProduct: (input: {
    sku: string;
    name: string;
    brand: string;
    category: Product['category'];
    unitPricePEN: number;
    minStock: number;
    warehouse: WarehouseName;
    technicalSummary?: string;
    initialPhysicalStock?: number;
  }) => Promise<{ id: string; sku: string }>;

  adjustInventory: (input: {
    productId: string;
    delta: number;
    reason: string;
    idempotencyKey: string;
  }) => Promise<void>;

  addClient: (input: Omit<ClientCompany, 'id' | 'createdAt'>) => Promise<{ id: string }>;
  addOpportunity: (input: Omit<CrmOpportunity, 'id' | 'code' | 'updatedAt'>) => Promise<{ id: string; code: string }>;
  moveOpportunityStage: (opportunityId: string, nextStage: CrmStage) => Promise<void>;

  addQuote: (input: {
    clientId: string;
    validUntil: string;
    items: QuoteItem[];
    globalDiscountPercent: number;
    notes: string;
    status: QuoteStatus;
  }) => Promise<{ id: string; code: string }>;
  updateQuoteStatus: (quoteId: string, status: QuoteStatus) => Promise<void>;
  convertQuoteToOrder: (quoteId: string) => Promise<{ orderId: string; orderCode: string }>;

  confirmOrder: (orderId: string, note?: string) => Promise<void>;
  prepareOrder: (orderId: string, note?: string) => Promise<void>;
  dispatchOrder: (orderId: string, note?: string) => Promise<void>;
  deliverOrder: (orderId: string, actualDeliveryDate?: string, note?: string) => Promise<void>;
  cancelOrder: (orderId: string, note?: string) => Promise<void>;

  addShipment: (input: Omit<ImportShipment, 'id' | 'code'>) => Promise<{ id: string; code: string }>;

  b2bClientId: string;
  b2bCart: B2BCartItem[];
  addToB2BCart: (productId: string, qty?: number) => void;
  updateB2BCartQty: (productId: string, qty: number) => void;
  removeFromB2BCart: (productId: string) => void;
  clearB2BCart: () => void;
  submitB2BQuoteRequest: (
    notes: string
  ) => Promise<{ quoteId: string; quoteCode: string; opportunityId: string } | null>;

  toast: ToastBanner | null;
  dismissToast: () => void;
  showErrorToast: (message: string) => void;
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
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [dataset, setDataset] = useState<AppDataset>(EMPTY_DATASET);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [simulatedLoading, setSimulatedLoading] = useState<boolean>(false);
  const [simulatedError, setSimulatedError] = useState<boolean>(false);

  const [activeRoute, setActiveRoute] = useState<AppRoute>(() => parseRouteFromLocation());
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  const [b2bCart, setB2BCart] = useState<B2BCartItem[]>([]);
  const [toast, setToast] = useState<ToastBanner | null>(null);

  const showToast = useCallback((message: string, tone: ToastBanner['tone'] = 'success') => {
    setToast({ id: `toast-${Date.now()}`, tone, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshDataset = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const loaded = await appRepository.loadDataset();
      setDataset(loaded);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo cargar la información operativa.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Bootstrap authenticated session
  useEffect(() => {
    let active = true;
    (async () => {
      setAuthLoading(true);
      try {
        const current = await appRepository.getCurrentUser();
        if (!active) return;
        setUser(current);
        if (current) {
          if (current.role === 'cliente_b2b' && window.location.pathname === '/') {
            setActiveRoute('portal-b2b');
            window.history.replaceState({}, '', '/portal-b2b');
          }
          await refreshDataset();
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshDataset]);

  useEffect(() => {
    const onPopState = () => setActiveRoute(parseRouteFromLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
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

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const logged = await appRepository.login(email, password);
      setUser(logged);
      setB2BCart([]);
      if (logged.role === 'cliente_b2b') {
        navigate('portal-b2b');
      } else {
        navigate('dashboard');
      }
      await refreshDataset();
      return logged;
    },
    [navigate, refreshDataset]
  );

  const logout = useCallback(async () => {
    await appRepository.logout();
    setUser(null);
    setDataset(EMPTY_DATASET);
    setB2BCart([]);
    navigate('dashboard');
  }, [navigate]);

  const resetDemoData = useCallback(async () => {
    setSimulatedError(false);
    setSimulatedLoading(false);
    await appRepository.resetDemoData();
    await refreshDataset();
    setB2BCart([]);
    showToast('Datos de demostración restablecidos correctamente.', 'info');
  }, [refreshDataset, showToast]);

  const markAllNotificationsRead = useCallback(async () => {
    await appRepository.markAllNotificationsRead();
    await refreshDataset();
  }, [refreshDataset]);

  const addProduct = useCallback(
    async (input: {
      sku: string;
      name: string;
      brand: string;
      category: Product['category'];
      unitPricePEN: number;
      minStock: number;
      warehouse: WarehouseName;
      technicalSummary?: string;
      initialPhysicalStock?: number;
    }) => {
      const res = await appRepository.createProduct(input);
      await refreshDataset();
      showToast(`Producto ${res.sku} registrado correctamente.`);
      return res;
    },
    [refreshDataset, showToast]
  );

  const adjustInventory = useCallback(
    async (input: { productId: string; delta: number; reason: string; idempotencyKey: string }) => {
      const res = await appRepository.adjustInventory(input);
      await refreshDataset();
      showToast(
        `Inventario actualizado (Físico: ${res.physicalStock} · Disponible: ${res.availableStock}).`
      );
    },
    [refreshDataset, showToast]
  );

  const addClient = useCallback(
    async (input: Omit<ClientCompany, 'id' | 'createdAt'>) => {
      const res = await appRepository.createClient(input);
      await refreshDataset();
      showToast(`Empresa ${input.tradeName || input.businessName} registrada.`);
      return res;
    },
    [refreshDataset, showToast]
  );

  const addOpportunity = useCallback(
    async (input: Omit<CrmOpportunity, 'id' | 'code' | 'updatedAt'>) => {
      const res = await appRepository.createOpportunity(input);
      await refreshDataset();
      showToast(`Oportunidad ${res.code} creada en etapa ${input.stage}.`);
      return res;
    },
    [refreshDataset, showToast]
  );

  const moveOpportunityStage = useCallback(
    async (opportunityId: string, nextStage: CrmStage) => {
      await appRepository.moveOpportunityStage(opportunityId, nextStage);
      await refreshDataset();
      showToast(`Oportunidad movida a "${nextStage}".`, 'info');
    },
    [refreshDataset, showToast]
  );

  const addQuote = useCallback(
    async (input: {
      clientId: string;
      validUntil: string;
      items: QuoteItem[];
      globalDiscountPercent: number;
      notes: string;
      status: QuoteStatus;
    }) => {
      const res = await appRepository.createQuote(input);
      await refreshDataset();
      showToast(`Cotización ${res.code} registrada.`);
      return res;
    },
    [refreshDataset, showToast]
  );

  const updateQuoteStatus = useCallback(
    async (quoteId: string, status: QuoteStatus) => {
      await appRepository.updateQuoteStatus(quoteId, status);
      await refreshDataset();
      showToast(`Estado de cotización actualizado a "${status}".`, 'info');
    },
    [refreshDataset, showToast]
  );

  const convertQuoteToOrder = useCallback(
    async (quoteId: string) => {
      const res = await appRepository.convertQuoteToOrder(quoteId);
      await refreshDataset();
      showToast(
        res.idempotent
          ? `Cotización ya convertida previamente en ${res.orderCode}.`
          : `Pedido ${res.orderCode} generado desde cotización.`
      );
      return res;
    },
    [refreshDataset, showToast]
  );

  const confirmOrder = useCallback(
    async (orderId: string, note?: string) => {
      await appRepository.confirmOrder(orderId, note);
      await refreshDataset();
      showToast('Pedido confirmado y stock reservado.');
    },
    [refreshDataset, showToast]
  );

  const prepareOrder = useCallback(
    async (orderId: string, note?: string) => {
      await appRepository.prepareOrder(orderId, note);
      await refreshDataset();
      showToast('Pedido pasado a preparación.', 'info');
    },
    [refreshDataset, showToast]
  );

  const dispatchOrder = useCallback(
    async (orderId: string, note?: string) => {
      await appRepository.dispatchOrder(orderId, note);
      await refreshDataset();
      showToast('Despacho registrado y stock físico descontado.');
    },
    [refreshDataset, showToast]
  );

  const deliverOrder = useCallback(
    async (orderId: string, actualDeliveryDate?: string, note?: string) => {
      await appRepository.deliverOrder(orderId, actualDeliveryDate, note);
      await refreshDataset();
      showToast('Entrega confirmada.');
    },
    [refreshDataset, showToast]
  );

  const cancelOrder = useCallback(
    async (orderId: string, note?: string) => {
      await appRepository.cancelOrder(orderId, note);
      await refreshDataset();
      showToast('Pedido cancelado y reserva liberada si correspondía.', 'info');
    },
    [refreshDataset, showToast]
  );

  const addShipment = useCallback(
    async (input: Omit<ImportShipment, 'id' | 'code'>) => {
      const res = await appRepository.createShipment(input);
      await refreshDataset();
      showToast(`Embarque ${res.code} registrado.`);
      return res;
    },
    [refreshDataset, showToast]
  );

  const addToB2BCart = useCallback(
    (productId: string, qty = 1) => {
      setB2BCart((prev) => {
        const existing = prev.find((i) => i.productId === productId);
        if (existing) {
          return prev.map((i) => (i.productId === productId ? { ...i, quantity: i.quantity + qty } : i));
        }
        return [...prev, { productId, quantity: qty }];
      });
      showToast('Producto agregado a la solicitud de cotización.');
    },
    [showToast]
  );

  const updateB2BCartQty = useCallback((productId: string, qty: number) => {
    if (qty <= 0) {
      setB2BCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setB2BCart((prev) => prev.map((i) => (i.productId === productId ? { ...i, quantity: qty } : i)));
  }, []);

  const removeFromB2BCart = useCallback((productId: string) => {
    setB2BCart((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearB2BCart = useCallback(() => setB2BCart([]), []);

  const b2bClientId = user?.clientId ?? dataset.clients[0]?.id ?? 'cli-01';

  const submitB2BQuoteRequest = useCallback(
    async (notes: string) => {
      if (b2bCart.length === 0) return null;
      const res = await appRepository.submitB2BQuoteRequest({
        clientId: user?.role === 'cliente_b2b' ? undefined : b2bClientId,
        items: b2bCart,
        notes,
      });
      setB2BCart([]);
      await refreshDataset();
      showToast(`Solicitud B2B ${res.quoteCode} enviada al Backoffice y CRM.`);
      return res;
    },
    [b2bCart, b2bClientId, refreshDataset, showToast, user?.role]
  );

  const operationalAlerts = useMemo<OperationalAlert[]>(() => {
    if (user?.role === 'cliente_b2b') return [];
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
  }, [dataset.clients, dataset.orders, dataset.products, dataset.quotes, dataset.shipments, user?.role]);

  const unreadNotificationsCount = useMemo(
    () => dataset.notifications.filter((n) => !n.read).length,
    [dataset.notifications]
  );

  const value: AppDataContextValue = {
    user,
    authLoading,
    login,
    logout,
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
      await refreshDataset();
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
    adjustInventory,
    addClient,
    addOpportunity,
    moveOpportunityStage,
    addQuote,
    updateQuoteStatus,
    convertQuoteToOrder,
    confirmOrder,
    prepareOrder,
    dispatchOrder,
    deliverOrder,
    cancelOrder,
    addShipment,
    b2bClientId,
    b2bCart,
    addToB2BCart,
    updateB2BCartQty,
    removeFromB2BCart,
    clearB2BCart,
    submitB2BQuoteRequest,
    toast,
    dismissToast: () => setToast(null),
    showErrorToast: (message: string) => showToast(message, 'error'),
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
