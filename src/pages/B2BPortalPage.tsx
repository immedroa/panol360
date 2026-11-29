import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  LogOut,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { StatusTag, type StatusTone } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { FieldLabel, Input, Select, Textarea } from '../components/ui/input';
import { ProductImage } from '../components/ui/product-image';
import { EmptyState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import {
  calculateQuoteTotals,
  getAvailableStock,
  getInventoryStatus,
  IGV_RATE_PERU,
} from '../domain/calculations';
import { canSubmitB2BRfq } from '../domain/permissions';
import { formatDatePE, formatDateTimePE, formatPEN } from '../lib/utils';
import { HERO_WAREHOUSE_IMAGE } from '../lib/assets';
import type { OrderStatus, Product, ProductCategory, QuoteItem } from '../types/domain';

type PortalTab = 'catalogo' | 'pedidos';

const CATEGORIES: ProductCategory[] = [
  'Herramientas Eléctricas',
  'Medición y Torque',
  'Soldadura Industrial',
  'Aire Comprimido',
  'Izaje y Carga',
  'Corte y Abrasivos',
];

const ORDER_TONES: Record<OrderStatus, StatusTone> = {
  Pendiente: 'neutral',
  Confirmado: 'info',
  Preparación: 'warning',
  Despachado: 'navy',
  Entregado: 'success',
  Cancelado: 'error',
};

export function B2BPortalPage() {
  const {
    user,
    logout,
    dataset,
    b2bClientId,
    b2bCart,
    addToB2BCart,
    updateB2BCartQty,
    removeFromB2BCart,
    submitB2BQuoteRequest,
    navigate,
    toast,
    dismissToast,
  } = useAppData();

  const isClientOnly = user?.role === 'cliente_b2b';
  const allowSubmitRfq = canSubmitB2BRfq(user?.role);
  const [activeTab, setActiveTab] = useState<PortalTab>('catalogo');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [brandFilter, setBrandFilter] = useState<string>('Todas');
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [rfqNotes, setRfqNotes] = useState('');
  const [rfqBusy, setRfqBusy] = useState(false);
  const [rfqError, setRfqError] = useState<string | null>(null);
  const [submittedQuoteCode, setSubmittedQuoteCode] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const buyerCompany = useMemo(
    () => dataset.clients.find((c) => c.id === b2bClientId) ?? dataset.clients[0],
    [b2bClientId, dataset.clients]
  );

  const brands = useMemo(
    () => Array.from(new Set(dataset.products.map((p) => p.brand))).sort(),
    [dataset.products]
  );

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.products.filter((p) => {
      if (categoryFilter !== 'Todas' && p.category !== categoryFilter) return false;
      if (brandFilter !== 'Todas' && p.brand !== brandFilter) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.brand.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [brandFilter, categoryFilter, dataset.products, query]);

  const cartLines = useMemo(() => {
    return b2bCart
      .map((item) => {
        const product = dataset.products.find((p) => p.id === item.productId);
        if (!product) return null;
        return { ...item, product };
      })
      .filter((x): x is { productId: string; quantity: number; product: Product } => x !== null);
  }, [b2bCart, dataset.products]);

  const totalCartItems = useMemo(
    () => cartLines.reduce((acc, l) => acc + l.quantity, 0),
    [cartLines]
  );

  const cartTotals = useMemo(() => {
    const quoteItems: QuoteItem[] = cartLines.map((l) => ({
      productId: l.product.id,
      sku: l.product.sku,
      productName: l.product.name,
      quantity: l.quantity,
      unitPricePEN: l.product.unitPricePEN,
      discountPercent: 0,
    }));
    return calculateQuoteTotals(quoteItems, 0, IGV_RATE_PERU);
  }, [cartLines]);

  const buyerOrders = useMemo(
    () =>
      dataset.orders
        .filter((o) => o.clientId === buyerCompany?.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [buyerCompany?.id, dataset.orders]
  );

  const handleSubmitRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    setRfqBusy(true);
    setRfqError(null);
    try {
      const created = await submitB2BQuoteRequest(rfqNotes);
      if (created) {
        setSubmittedQuoteCode(created.quoteCode);
        setRfqNotes('');
      }
    } catch (err) {
      setRfqError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud.');
    } finally {
      setRfqBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Portal B2B Top Bar — Clean 3-Zone Contract */}
      <header className="sticky top-0 z-30 h-16 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('catalogo')}
            className="text-base font-bold tracking-tight text-[#14283F] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C] rounded"
          >
            El Pañol Herramientas
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav aria-label="Navegación Portal B2B" className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('catalogo')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'catalogo'
                  ? 'text-[#0F172A] underline decoration-[#F97316] decoration-2 underline-offset-8'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Catálogo Industrial
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pedidos')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'pedidos'
                  ? 'text-[#0F172A] underline decoration-[#F97316] decoration-2 underline-offset-8'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Mis Pedidos ({buyerOrders.length})
            </button>
            {!isClientOnly && (
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="whitespace-nowrap shrink-0 text-[#64748B] hover:text-[#14283F] transition-colors"
              >
                Volver al Backoffice
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Action + Session */}
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setSubmittedQuoteCode(null);
                setRfqError(null);
                setCartOpen(true);
              }}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Cotización ({totalCartItems})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void logout()}
              aria-label="Cerrar sesión"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Mobile Secondary Nav */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs md:hidden">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('catalogo')}
            className={activeTab === 'catalogo' ? 'font-semibold text-[#14283F]' : 'text-[#64748B]'}
          >
            Catálogo
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pedidos')}
            className={activeTab === 'pedidos' ? 'font-semibold text-[#14283F]' : 'text-[#64748B]'}
          >
            Mis Pedidos ({buyerOrders.length})
          </button>
        </div>
        {!isClientOnly && (
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="inline-flex items-center gap-1 font-medium text-[#14283F]"
          >
            <ArrowLeft className="h-3 w-3" />
            Backoffice
          </button>
        )}
      </div>

      <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 space-y-8">
        {/* Account & Prototype Context Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 text-xs text-[#64748B]">
          <div>
            Cuenta empresarial activa:{' '}
            <strong className="text-[#0F172A]">{buyerCompany?.businessName}</strong> · RUC{' '}
            <span className="font-mono tabular-nums">{buyerCompany?.ruc}</span> · {buyerCompany?.paymentTerms}
          </div>
          <span>Portal B2B Prototipo académico · Sin pagos en línea</span>
        </div>

        {activeTab === 'catalogo' ? (
          <>
            {/* Storefront Split Hero */}
            <section className="grid grid-cols-1 items-stretch overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-12">
              <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-6">
                <p className="text-xs font-medium text-[#C2410C]">
                  Abastecimiento técnico para minería, construcción e industria
                </p>
                <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#14283F] sm:text-3xl [text-wrap:balance]">
                  Herramientas industriales certificadas con despacho programado
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
                  Consulta especificaciones técnicas, disponibilidad referencial por almacén y arma tu
                  solicitud formal de cotización B2B en PEN con validación comercial directa.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button
                    variant="primary"
                    onClick={() => {
                      document.getElementById('catalogo-b2b')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    Explorar catálogo
                  </Button>
                  <Button variant="outline" onClick={() => setActiveTab('pedidos')}>
                    <ClipboardList className="h-4 w-4" />
                    Seguir mis pedidos
                  </Button>
                </div>
              </div>
              <div className="relative min-h-[220px] bg-[#14283F] lg:col-span-6">
                {!heroImgFailed ? (
                  <img
                    src={HERO_WAREHOUSE_IMAGE}
                    alt="Centro de distribución industrial y laboratorio de calibración El Pañol Herramientas"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[240px] items-center justify-center bg-[#14283F] p-8 text-center text-sm text-slate-200">
                    Centro Logístico Industrial · Lima Ate · Callao · Arequipa
                  </div>
                )}
              </div>
            </section>

            {/* Catalog Search & Filter Bar */}
            <section id="catalogo-b2b" className="space-y-5">
              <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 md:flex-row md:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar herramientas por nombre, SKU o marca..."
                    aria-label="Buscar en catálogo B2B"
                    className="pl-9"
                  />
                </div>
                <div className="w-full md:w-56">
                  <Select
                    aria-label="Filtrar catálogo por categoría"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="Todas">Todas las categorías</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="w-full md:w-48">
                  <Select
                    aria-label="Filtrar catálogo por marca"
                    value={brandFilter}
                    onChange={(e) => setBrandFilter(e.target.value)}
                  >
                    <option value="Todas">Todas las marcas</option>
                    {brands.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Uniform 3-Column Product Grid */}
              {filteredCatalog.length === 0 ? (
                <EmptyState
                  title="Sin resultados en el catálogo B2B"
                  description="Prueba con otro término de búsqueda o restablece los filtros de categoría y marca."
                  actionLabel="Ver catálogo completo"
                  onAction={() => {
                    setQuery('');
                    setCategoryFilter('Todas');
                    setBrandFilter('Todas');
                  }}
                />
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredCatalog.map((product) => {
                    const available = getAvailableStock(product);
                    const invStatus = getInventoryStatus(product);
                    return (
                      <article
                        key={product.id}
                        className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white transition-transform duration-150 hover:-translate-y-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailProduct(product)}
                          className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]"
                        >
                          <ProductImage product={product} className="aspect-[4/3] w-full border-b border-slate-100" />
                        </button>
                        <div className="flex flex-1 flex-col p-4">
                          <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                            <span className="truncate">{product.brand} · {product.category}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDetailProduct(product)}
                            className="mt-1.5 text-left text-sm font-semibold leading-snug text-[#0F172A] hover:text-[#14283F]"
                          >
                            {product.name}
                          </button>
                          <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                            SKU {product.sku} · {available > 0 ? `${available} und. disponibles` : 'Reposición bajo pedido'}
                          </p>

                          <div className="mt-auto flex items-end justify-between gap-3 pt-4 border-t border-slate-100 mt-4">
                            <div>
                              <span className="block text-[11px] text-[#64748B]">Precio ref. sin IGV</span>
                              <span className="font-mono text-base font-semibold text-[#0F172A] tabular-nums">
                                {formatPEN(product.unitPricePEN)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setDetailProduct(product)}
                                aria-label={`Ver ficha técnica de ${product.name}`}
                              >
                                Ficha
                              </Button>
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => addToB2BCart(product.id, 1)}
                                aria-label={`Agregar ${product.name} a solicitud de cotización`}
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Cotizar
                              </Button>
                            </div>
                          </div>
                          {invStatus === 'Sin stock' && (
                            <p className="mt-2 text-[11px] text-amber-700">
                              Despacho sujeto a confirmación de arribo en almacén {product.warehouse}.
                            </p>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          /* Buyer Order Tracking Section */
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-lg font-semibold text-[#0F172A]">
                  Seguimiento de mis pedidos ({buyerOrders.length})
                </h1>
                <p className="text-xs text-[#64748B]">
                  Trazabilidad actualizada de órdenes asociadas a {buyerCompany?.businessName}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setActiveTab('catalogo')}>
                Seguir explorando catálogo
              </Button>
            </div>

            {buyerOrders.length === 0 ? (
              <EmptyState
                title="Aún no tienes pedidos registrados"
                description="Envía una solicitud de cotización desde el catálogo para iniciar tu proceso de compra B2B."
                actionLabel="Ir al catálogo"
                onAction={() => setActiveTab('catalogo')}
              />
            ) : (
              <div className="space-y-4">
                {buyerOrders.map((order) => (
                  <Card key={order.id}>
                    <CardContent className="p-5 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-[#14283F]">
                              {order.code}
                            </span>
                            <StatusTag tone={ORDER_TONES[order.status]}>{order.status}</StatusTag>
                          </div>
                          <p className="mt-1 text-xs text-[#64748B]">
                            Emitido {formatDatePE(order.createdAt)} · Entrega prometida{' '}
                            <strong className="font-mono text-[#0F172A]">
                              {formatDatePE(order.promisedDate)}
                            </strong>
                            {order.actualDeliveryDate
                              ? ` · Entregado el ${formatDatePE(order.actualDeliveryDate)}`
                              : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="block text-[11px] text-[#64748B]">Total con IGV</span>
                          <span className="font-mono text-base font-semibold text-[#0F172A] tabular-nums">
                            {formatPEN(order.totalPEN)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        <div className="lg:col-span-6 space-y-2">
                          <h3 className="text-xs font-semibold text-[#0F172A]">Ítems del pedido</h3>
                          <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-xs">
                            {order.items.map((item) => (
                              <li key={item.productId} className="flex items-center justify-between px-3 py-2">
                                <span className="pr-3 text-[#0F172A]">
                                  {item.quantity} × {item.productName}
                                </span>
                                <span className="shrink-0 font-mono text-[#64748B] tabular-nums">
                                  {formatPEN(item.quantity * item.unitPricePEN)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="lg:col-span-6 space-y-2">
                          <h3 className="text-xs font-semibold text-[#0F172A]">Hitos de trazabilidad</h3>
                          <ol className="space-y-2 border-l border-slate-200 pl-4 text-xs">
                            {order.timeline.map((ev) => (
                              <li key={ev.id}>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium text-[#0F172A]">{ev.status}</span>
                                  <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                                    {formatDateTimePE(ev.timestamp)}
                                  </span>
                                </div>
                                <p className="text-[#64748B]">{ev.note}</p>
                              </li>
                            ))}
                          </ol>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Product Detail Modal */}
      <Dialog
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        size="lg"
        title={detailProduct ? detailProduct.name : 'Ficha de producto'}
        description={
          detailProduct ? `SKU ${detailProduct.sku} · ${detailProduct.brand} · ${detailProduct.category}` : undefined
        }
      >
        {detailProduct && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="md:col-span-5">
              <ProductImage
                product={detailProduct}
                className="aspect-[4/3] w-full rounded-md border border-slate-200"
              />
            </div>
            <div className="space-y-4 md:col-span-7">
              <p className="text-xs leading-relaxed text-[#64748B]">{detailProduct.technicalSummary}</p>

              <dl className="divide-y divide-slate-100 rounded-md border border-slate-200 text-xs">
                {Object.entries(detailProduct.specs).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 px-3 py-2">
                    <dt className="text-[#64748B]">{k}</dt>
                    <dd className="font-medium text-[#0F172A] text-right">{v}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 px-3 py-2">
                  <dt className="text-[#64748B]">Disponibilidad referencial</dt>
                  <dd className="font-mono font-medium text-[#0F172A] tabular-nums">
                    {getAvailableStock(detailProduct)} und. ({detailProduct.warehouse})
                  </dd>
                </div>
              </dl>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <div>
                  <span className="block text-[11px] text-[#64748B]">Precio unitario ref. (sin IGV)</span>
                  <span className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
                    {formatPEN(detailProduct.unitPricePEN)}
                  </span>
                </div>
                <Button
                  variant="primary"
                  onClick={() => {
                    addToB2BCart(detailProduct.id, 1);
                    setDetailProduct(null);
                  }}
                >
                  <Package className="h-4 w-4" />
                  Agregar a solicitud
                </Button>
              </div>
            </div>
          </div>
        )}
      </Dialog>

      {/* RFQ Cart Drawer (No Online Payments) */}
      <Dialog
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        variant="drawer"
        size="md"
        title="Solicitud de Cotización B2B"
        description="Envía tu requerimiento al equipo comercial de El Pañol Herramientas. Sin pagos en línea."
      >
        {submittedQuoteCode ? (
          <div className="space-y-4 rounded-lg border border-emerald-200 bg-emerald-50/60 p-5 text-xs">
            <div className="flex items-center gap-2 text-[#16A34A]">
              <CheckCircle2 className="h-5 w-5" />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Solicitud registrada: {submittedQuoteCode}
              </h3>
            </div>
            <p className="text-[#64748B]">
              Tu requerimiento ha ingresado directamente al módulo de Cotizaciones del backoffice para validación de descuentos por volumen y programación de despacho.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button variant="primary" size="sm" onClick={() => setCartOpen(false)}>
                Seguir en el Portal B2B
              </Button>
              {!isClientOnly && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCartOpen(false);
                    navigate('cotizaciones');
                  }}
                >
                  Ver en Backoffice · Cotizaciones
                </Button>
              )}
            </div>
          </div>
        ) : cartLines.length === 0 ? (
          <EmptyState
            title="Tu solicitud está vacía"
            description="Agrega herramientas o equipos del catálogo industrial para solicitar una cotización formal."
            actionLabel="Explorar catálogo"
            onAction={() => setCartOpen(false)}
          />
        ) : (
          <form onSubmit={handleSubmitRfq} className="space-y-5">
            {rfqError && (
              <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                {rfqError}
              </div>
            )}
            <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
              {cartLines.map(({ product, quantity }) => (
                <li key={product.id} className="flex items-start justify-between gap-3 p-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-[#0F172A]">{product.name}</p>
                    <p className="font-mono text-[11px] text-[#64748B]">
                      {product.sku} · {formatPEN(product.unitPricePEN)} c/u
                    </p>
                    <div className="mt-2 inline-flex items-center gap-1 rounded border border-slate-200">
                      <button
                        type="button"
                        aria-label={`Reducir cantidad de ${product.sku}`}
                        onClick={() => updateB2BCartQty(product.id, quantity - 1)}
                        className="flex h-7 w-7 items-center justify-center text-slate-600 hover:bg-slate-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-8 text-center font-mono font-medium tabular-nums">{quantity}</span>
                      <button
                        type="button"
                        aria-label={`Aumentar cantidad de ${product.sku}`}
                        onClick={() => updateB2BCartQty(product.id, quantity + 1)}
                        className="flex h-7 w-7 items-center justify-center text-slate-600 hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-semibold text-[#0F172A] tabular-nums">
                      {formatPEN(product.unitPricePEN * quantity)}
                    </p>
                    <button
                      type="button"
                      aria-label={`Eliminar ${product.sku} de solicitud`}
                      onClick={() => removeFromB2BCart(product.id)}
                      className="mt-2 inline-flex text-slate-400 hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div>
              <FieldLabel htmlFor="rfq-notes">Notas para el asesor comercial</FieldLabel>
              <Textarea
                id="rfq-notes"
                value={rfqNotes}
                onChange={(e) => setRfqNotes(e.target.value)}
                placeholder="Indica lugar de entrega, requerimiento de calibración o fecha deseada."
              />
            </div>

            <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs">
              <div className="flex justify-between text-[#64748B]">
                <span>Subtotal estimado</span>
                <span className="font-mono tabular-nums">{formatPEN(cartTotals.subtotalPEN)}</span>
              </div>
              <div className="flex justify-between text-[#64748B]">
                <span>IGV referencial (18%)</span>
                <span className="font-mono tabular-nums">{formatPEN(cartTotals.taxPEN)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold text-[#0F172A]">
                <span>Total estimado (PEN)</span>
                <span className="font-mono tabular-nums">{formatPEN(cartTotals.totalPEN)}</span>
              </div>
              <p className="pt-1 text-[11px] text-[#64748B]">
                No se realizan cobros ni pagos en línea. La propuesta final será emitida según línea de crédito corporativa.
              </p>
            </div>

            <div className="space-y-1.5">
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={!allowSubmitRfq || rfqBusy}
              >
                {rfqBusy ? 'Enviando solicitud...' : 'Enviar solicitud de cotización'}
              </Button>
              {!allowSubmitRfq && (
                <p className="text-center text-[11px] text-[#64748B]">
                  Tu rol actual no emite solicitudes RFQ; inicia con Comercial, Admin o Cliente B2B.
                </p>
              )}
            </div>
          </form>
        )}
      </Dialog>

      {/* Footer */}
      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-[#64748B] sm:px-6">
          <span>El Pañol Herramientas · Portal B2B Clientes (Prototipo académico EL PAÑOL 360)</span>
          <span>Moneda PEN (S/) · Zona horaria America/Lima</span>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border border-slate-200 bg-[#14283F] px-4 py-3 text-xs font-medium text-white shadow-lg"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={dismissToast}
            className="text-slate-300 hover:text-white"
          >
            Cerrar
          </button>
        </div>
      )}
    </div>
  );
}
