import React, { useMemo, useState } from 'react';
import { ArrowRightCircle, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { StatusTag, type StatusTone } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { FieldLabel, Input, Select, Textarea } from '../components/ui/input';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import { calculateQuoteTotals, IGV_RATE_PERU } from '../domain/calculations';
import { canManageQuotes } from '../domain/permissions';
import { formatDatePE, formatPEN } from '../lib/utils';
import type { Quote, QuoteItem, QuoteStatus } from '../types/domain';

const QUOTE_STATUSES: QuoteStatus[] = ['Borrador', 'Enviada', 'Aceptada', 'Rechazada', 'Vencida'];

const QUOTE_TONES: Record<QuoteStatus, StatusTone> = {
  Borrador: 'neutral',
  Enviada: 'info',
  Aceptada: 'success',
  Rechazada: 'error',
  Vencida: 'warning',
};

export function QuotesPage() {
  const {
    user,
    dataset,
    isLoading,
    errorMessage,
    retryLoad,
    addQuote,
    updateQuoteStatus,
    convertQuoteToOrder,
    navigate,
  } = useAppData();
  const allowQuoteWrite = canManageQuotes(user?.role);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Todas');
  const [detailQuoteId, setDetailQuoteId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [busyQuoteId, setBusyQuoteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Builder state
  const [clientId, setClientId] = useState(dataset.clients[0]?.id ?? '');
  const [validUntil, setValidUntil] = useState('2026-12-12');
  const [globalDiscount, setGlobalDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [selectedProductId, setSelectedProductId] = useState(dataset.products[0]?.id ?? '');
  const [draftItems, setDraftItems] = useState<QuoteItem[]>(() => {
    const first = dataset.products[0];
    return first
      ? [
          {
            productId: first.id,
            sku: first.sku,
            productName: first.name,
            quantity: 2,
            unitPricePEN: first.unitPricePEN,
            discountPercent: 0,
          },
        ]
      : [];
  });
  const [formError, setFormError] = useState<string | null>(null);

  const clientMap = useMemo(
    () => new Map(dataset.clients.map((c) => [c.id, c])),
    [dataset.clients]
  );

  const detailQuote: Quote | null = useMemo(
    () => dataset.quotes.find((q) => q.id === detailQuoteId) ?? null,
    [dataset.quotes, detailQuoteId]
  );

  const filteredQuotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.quotes.filter((quote) => {
      if (statusFilter !== 'Todas' && quote.status !== statusFilter) return false;
      const client = clientMap.get(quote.clientId);
      if (
        q &&
        !quote.code.toLowerCase().includes(q) &&
        !(client?.tradeName.toLowerCase().includes(q) ?? false) &&
        !(client?.ruc.includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [clientMap, dataset.quotes, query, statusFilter]);

  const draftTotals = useMemo(
    () => calculateQuoteTotals(draftItems, Number(globalDiscount) || 0, IGV_RATE_PERU),
    [draftItems, globalDiscount]
  );

  const handleAddLine = () => {
    const product = dataset.products.find((p) => p.id === selectedProductId);
    if (!product) return;
    setDraftItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) => (i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          productName: product.name,
          quantity: 1,
          unitPricePEN: product.unitPricePEN,
          discountPercent: 0,
        },
      ];
    });
  };

  const handleCreateQuote = async (status: QuoteStatus) => {
    if (!clientId) {
      setFormError('Selecciona una empresa cliente.');
      return;
    }
    if (draftItems.length === 0) {
      setFormError('Agrega al menos un producto a la cotización.');
      return;
    }
    setBusyQuoteId('create');
    setFormError(null);
    try {
      await addQuote({
        clientId,
        validUntil,
        items: draftItems,
        globalDiscountPercent: Number(globalDiscount) || 0,
        notes: notes.trim() || 'Cotización comercial sujeta a disponibilidad en almacén.',
        status,
      });
      setNotes('');
      setGlobalDiscount('0');
      setCreateOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo crear la cotización.');
    } finally {
      setBusyQuoteId(null);
    }
  };

  const handleStatusChange = async (quoteId: string, status: QuoteStatus) => {
    setBusyQuoteId(quoteId);
    setActionError(null);
    try {
      await updateQuoteStatus(quoteId, status);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo actualizar el estado.');
    } finally {
      setBusyQuoteId(null);
    }
  };

  const handleConvert = async (quoteId: string) => {
    setBusyQuoteId(quoteId);
    setActionError(null);
    try {
      const createdOrder = await convertQuoteToOrder(quoteId);
      setDetailQuoteId(null);
      navigate('pedidos', { orderId: createdOrder.orderId });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo convertir la cotización.');
    } finally {
      setBusyQuoteId(null);
    }
  };

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={() => void retryLoad()} />;
  }
  if (isLoading) {
    return <LoadingState rows={6} label="Cargando cotizaciones comerciales..." />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Gestión de Cotizaciones
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Propuestas comerciales B2B con cálculo automático de descuentos, IGV (18%) y conversión a pedido
          </p>
        </div>
        {allowQuoteWrite ? (
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Nueva cotización
          </Button>
        ) : (
          <StatusTag tone="neutral">Solo lectura · Comercial / Admin</StatusTag>
        )}
      </div>

      {actionError && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#DC2626]">
          {actionError}
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar código, cliente o RUC..."
              aria-label="Buscar cotizaciones"
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['Todas', ...QUOTE_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Quotes Table */}
      {filteredQuotes.length === 0 ? (
        <EmptyState
          title="No hay cotizaciones con estos filtros"
          description="Limpia el filtro de estado o crea una nueva cotización comercial."
          actionLabel="Mostrar todas"
          onAction={() => {
            setQuery('');
            setStatusFilter('Todas');
          }}
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[#64748B]">
                  <th className="px-4 py-3 font-medium">Código</th>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Origen</th>
                  <th className="px-4 py-3 font-medium">Vigencia</th>
                  <th className="px-4 py-3 text-right font-medium">Subtotal</th>
                  <th className="px-4 py-3 text-right font-medium">IGV 18%</th>
                  <th className="px-4 py-3 text-right font-medium">Total (PEN)</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredQuotes.map((quote) => {
                  const client = clientMap.get(quote.clientId);
                  const totals = calculateQuoteTotals(
                    quote.items,
                    quote.globalDiscountPercent,
                    quote.taxRate
                  );
                  return (
                    <tr key={quote.id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-medium text-[#14283F] whitespace-nowrap">
                        {quote.code}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#0F172A]">{client?.tradeName ?? 'Cliente'}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">RUC {client?.ruc ?? '—'}</p>
                      </td>
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">{quote.source}</td>
                      <td className="px-4 py-3 font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatDatePE(quote.validUntil)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#64748B]">
                        {formatPEN(totals.subtotalPEN)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#64748B]">
                        {formatPEN(totals.taxPEN)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#0F172A]">
                        {formatPEN(totals.totalPEN)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag tone={QUOTE_TONES[quote.status]}>{quote.status}</StatusTag>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {allowQuoteWrite && quote.status === 'Aceptada' && !quote.convertedOrderId && (
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={busyQuoteId === quote.id}
                              onClick={() => void handleConvert(quote.id)}
                              aria-label={`Convertir ${quote.code} en pedido`}
                            >
                              <ArrowRightCircle className="h-3.5 w-3.5" />
                              {busyQuoteId === quote.id ? 'Convirtiendo...' : 'Convertir en pedido'}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDetailQuoteId(quote.id)}
                            aria-label={`Ver detalle de ${quote.code}`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Detalle
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Quote Detail Drawer */}
      <Dialog
        open={Boolean(detailQuote)}
        onClose={() => setDetailQuoteId(null)}
        variant="drawer"
        size="lg"
        title={detailQuote ? `Cotización ${detailQuote.code}` : 'Detalle de cotización'}
        description={
          detailQuote
            ? `${clientMap.get(detailQuote.clientId)?.businessName ?? ''} · Emitida ${formatDatePE(detailQuote.createdAt)}`
            : undefined
        }
      >
        {detailQuote && (() => {
          const totals = calculateQuoteTotals(
            detailQuote.items,
            detailQuote.globalDiscountPercent,
            detailQuote.taxRate
          );
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div className="space-y-1">
                  <StatusTag tone={QUOTE_TONES[detailQuote.status]}>{detailQuote.status}</StatusTag>
                  <p className="text-[#64748B]">
                    Origen: <strong className="text-[#0F172A]">{detailQuote.source}</strong> · Vigente hasta{' '}
                    <strong className="font-mono text-[#0F172A]">{formatDatePE(detailQuote.validUntil)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {allowQuoteWrite ? (
                    <>
                      {detailQuote.status === 'Borrador' && (
                        <Button
                          variant="navy"
                          size="sm"
                          disabled={busyQuoteId === detailQuote.id}
                          onClick={() => void handleStatusChange(detailQuote.id, 'Enviada')}
                        >
                          Marcar Enviada
                        </Button>
                      )}
                      {(detailQuote.status === 'Borrador' || detailQuote.status === 'Enviada') && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busyQuoteId === detailQuote.id}
                            onClick={() => void handleStatusChange(detailQuote.id, 'Aceptada')}
                          >
                            Marcar Aceptada
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyQuoteId === detailQuote.id}
                            onClick={() => void handleStatusChange(detailQuote.id, 'Rechazada')}
                          >
                            Rechazar
                          </Button>
                        </>
                      )}
                      {detailQuote.status === 'Aceptada' && !detailQuote.convertedOrderId && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busyQuoteId === detailQuote.id}
                          onClick={() => void handleConvert(detailQuote.id)}
                        >
                          <ArrowRightCircle className="h-3.5 w-3.5" />
                          Convertir en pedido
                        </Button>
                      )}
                    </>
                  ) : (
                    detailQuote.status !== 'Rechazada' &&
                    !detailQuote.convertedOrderId && (
                      <StatusTag tone="neutral">Acciones comerciales: Comercial / Admin</StatusTag>
                    )
                  )}
                  {detailQuote.convertedOrderId && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const ordId = detailQuote.convertedOrderId;
                        setDetailQuoteId(null);
                        navigate('pedidos', { orderId: ordId });
                      }}
                    >
                      Ver pedido generado
                    </Button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-[#64748B]">
                      <th className="px-3 py-2 font-medium">SKU / Producto</th>
                      <th className="px-3 py-2 text-right font-medium">Cant.</th>
                      <th className="px-3 py-2 text-right font-medium">P. Unit.</th>
                      <th className="px-3 py-2 text-right font-medium">Desc.</th>
                      <th className="px-3 py-2 text-right font-medium">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailQuote.items.map((item) => {
                      const lineNet = item.quantity * item.unitPricePEN * (1 - item.discountPercent / 100);
                      return (
                        <tr key={item.productId}>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-[#0F172A]">{item.productName}</p>
                            <p className="font-mono text-[11px] text-[#64748B]">{item.sku}</p>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{item.quantity}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {formatPEN(item.unitPricePEN)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#64748B]">
                            {item.discountPercent}%
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums">
                            {formatPEN(lineNet)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="ml-auto max-w-xs space-y-1.5 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div className="flex justify-between text-[#64748B]">
                  <span>Importe bruto</span>
                  <span className="font-mono tabular-nums">{formatPEN(totals.grossSubtotalPEN)}</span>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <span>Descuentos aplicados</span>
                  <span className="font-mono tabular-nums">
                    -{formatPEN(totals.lineDiscountsPEN + totals.globalDiscountPEN)}
                  </span>
                </div>
                <div className="flex justify-between text-[#0F172A]">
                  <span>Subtotal neto</span>
                  <span className="font-mono font-medium tabular-nums">{formatPEN(totals.subtotalPEN)}</span>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <span>IGV (18%)</span>
                  <span className="font-mono tabular-nums">{formatPEN(totals.taxPEN)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold text-[#0F172A]">
                  <span>Total (PEN)</span>
                  <span className="font-mono tabular-nums">{formatPEN(totals.totalPEN)}</span>
                </div>
              </div>

              {detailQuote.notes && (
                <div className="rounded-md border border-slate-200 p-3.5 text-xs">
                  <p className="font-medium text-[#0F172A]">Observaciones comerciales</p>
                  <p className="mt-1 text-[#64748B]">{detailQuote.notes}</p>
                </div>
              )}
            </div>
          );
        })()}
      </Dialog>

      {/* New Quote Modal */}
      <Dialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setFormError(null);
        }}
        size="xl"
        title="Nueva cotización comercial"
        description="Selecciona cliente, productos industriales, cantidades y descuentos. Cálculo automático en PEN + IGV 18%."
      >
        <div className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="qt-client" required>
                Cliente B2B
              </FieldLabel>
              <Select id="qt-client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                {dataset.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.businessName} (RUC {c.ruc})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="qt-valid">Válida hasta</FieldLabel>
              <Input
                id="qt-valid"
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </div>
          </div>

          {/* Add Product Selector */}
          <div className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <FieldLabel htmlFor="qt-add-prod">Agregar producto del catálogo</FieldLabel>
              <Select
                id="qt-add-prod"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
              >
                {dataset.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} ({formatPEN(p.unitPricePEN)})
                  </option>
                ))}
              </Select>
            </div>
            <Button variant="navy" size="md" onClick={handleAddLine}>
              <Plus className="h-3.5 w-3.5" />
              Agregar ítem
            </Button>
          </div>

          {/* Lines Table */}
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[#64748B]">
                  <th className="px-3 py-2 font-medium">Producto</th>
                  <th className="px-3 py-2 text-right font-medium w-24">Cantidad</th>
                  <th className="px-3 py-2 text-right font-medium w-24">Desc. %</th>
                  <th className="px-3 py-2 text-right font-medium">Neto PEN</th>
                  <th className="px-3 py-2 text-right font-medium w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draftItems.map((item) => {
                  const net = item.quantity * item.unitPricePEN * (1 - item.discountPercent / 100);
                  return (
                    <tr key={item.productId}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-[#0F172A]">{item.productName}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {item.sku} · {formatPEN(item.unitPricePEN)} c/u
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          type="number"
                          min="1"
                          aria-label={`Cantidad de ${item.sku}`}
                          value={item.quantity}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((i) =>
                                i.productId === item.productId
                                  ? { ...i, quantity: Math.max(1, Number(e.target.value) || 1) }
                                  : i
                              )
                            )
                          }
                          className="h-8 text-right font-mono"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          type="number"
                          min="0"
                          max="40"
                          aria-label={`Descuento de ${item.sku}`}
                          value={item.discountPercent}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((i) =>
                                i.productId === item.productId
                                  ? {
                                      ...i,
                                      discountPercent: Math.min(40, Math.max(0, Number(e.target.value) || 0)),
                                    }
                                  : i
                              )
                            )
                          }
                          className="h-8 text-right font-mono"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-medium tabular-nums">
                        {formatPEN(net)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          aria-label={`Quitar ${item.sku}`}
                          onClick={() =>
                            setDraftItems((prev) => prev.filter((i) => i.productId !== item.productId))
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-7 space-y-3">
              <div className="max-w-[200px]">
                <FieldLabel htmlFor="qt-gdisc">Descuento global (%)</FieldLabel>
                <Input
                  id="qt-gdisc"
                  type="number"
                  min="0"
                  max="30"
                  value={globalDiscount}
                  onChange={(e) => setGlobalDiscount(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="qt-notes">Condiciones y observaciones</FieldLabel>
                <Textarea
                  id="qt-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Plazo de entrega, lugar de despacho y validez comercial."
                />
              </div>
            </div>

            <div className="md:col-span-5 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs space-y-2">
              <div className="flex justify-between text-[#64748B]">
                <span>Importe bruto</span>
                <span className="font-mono tabular-nums">{formatPEN(draftTotals.grossSubtotalPEN)}</span>
              </div>
              <div className="flex justify-between text-[#64748B]">
                <span>Descuentos</span>
                <span className="font-mono tabular-nums">
                  -{formatPEN(draftTotals.lineDiscountsPEN + draftTotals.globalDiscountPEN)}
                </span>
              </div>
              <div className="flex justify-between text-[#0F172A]">
                <span>Subtotal neto</span>
                <span className="font-mono font-medium tabular-nums">{formatPEN(draftTotals.subtotalPEN)}</span>
              </div>
              <div className="flex justify-between text-[#64748B]">
                <span>IGV (18%)</span>
                <span className="font-mono tabular-nums">{formatPEN(draftTotals.taxPEN)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold text-[#0F172A]">
                <span>Total cotizado (PEN)</span>
                <span className="font-mono tabular-nums">{formatPEN(draftTotals.totalPEN)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button variant="subtle" disabled={busyQuoteId === 'create'} onClick={() => void handleCreateQuote('Borrador')}>
              Guardar Borrador
            </Button>
            <Button variant="primary" disabled={busyQuoteId === 'create'} onClick={() => void handleCreateQuote('Enviada')}>
              Emitir Cotización
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
