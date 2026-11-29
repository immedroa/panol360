import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Eye, MapPin, PackageCheck, Search, Truck } from 'lucide-react';
import { StatusTag, type StatusTone } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import { isOrderDeliveredOnTime } from '../domain/calculations';
import { canAdvanceOrderTo, canConfirmOrCancelOrder } from '../domain/permissions';
import { formatDatePE, formatDateTimePE, formatPEN } from '../lib/utils';
import type { Order, OrderStatus } from '../types/domain';

const ORDER_STATUSES: OrderStatus[] = [
  'Pendiente',
  'Confirmado',
  'Preparación',
  'Despachado',
  'Entregado',
  'Cancelado',
];

const ORDER_FLOW_STEPS: OrderStatus[] = [
  'Pendiente',
  'Confirmado',
  'Preparación',
  'Despachado',
  'Entregado',
];

const ORDER_TONES: Record<OrderStatus, StatusTone> = {
  Pendiente: 'neutral',
  Confirmado: 'info',
  Preparación: 'warning',
  Despachado: 'navy',
  Entregado: 'success',
  Cancelado: 'error',
};

const NEXT_STATUS_MAP: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  Pendiente: { status: 'Confirmado', label: 'Confirmar pedido' },
  Confirmado: { status: 'Preparación', label: 'Pasar a preparación' },
  Preparación: { status: 'Despachado', label: 'Registrar despacho' },
  Despachado: { status: 'Entregado', label: 'Confirmar entrega' },
};

export function OrdersPage() {
  const {
    user,
    dataset,
    isLoading,
    errorMessage,
    retryLoad,
    selectedOrderId,
    confirmOrder,
    prepareOrder,
    dispatchOrder,
    deliverOrder,
    cancelOrder,
    navigate,
  } = useAppData();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(selectedOrderId);
  const [transitionNote, setTransitionNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedOrderId) {
      setActiveOrderId(selectedOrderId);
      setActionError(null);
    }
  }, [selectedOrderId]);

  const clientMap = useMemo(
    () => new Map(dataset.clients.map((c) => [c.id, c])),
    [dataset.clients]
  );

  const activeOrder: Order | null = useMemo(
    () => (activeOrderId ? dataset.orders.find((o) => o.id === activeOrderId) ?? null : null),
    [activeOrderId, dataset.orders]
  );

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.orders.filter((order) => {
      if (statusFilter !== 'Todos' && order.status !== statusFilter) return false;
      const client = clientMap.get(order.clientId);
      if (
        q &&
        !order.code.toLowerCase().includes(q) &&
        !(client?.tradeName.toLowerCase().includes(q) ?? false) &&
        !(order.quoteCode?.toLowerCase().includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [clientMap, dataset.orders, query, statusFilter]);

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={() => void retryLoad()} />;
  }
  if (isLoading) {
    return <LoadingState rows={6} label="Cargando pedidos y despachos..." />;
  }

  // Dedicated Order Detail View
  if (activeOrder) {
    const client = clientMap.get(activeOrder.clientId);
    const punctuality = isOrderDeliveredOnTime(activeOrder);
    const nextAction = NEXT_STATUS_MAP[activeOrder.status];
    const canTriggerNext = nextAction ? canAdvanceOrderTo(user?.role, nextAction.status) : false;
    const canCancelOrder = canConfirmOrCancelOrder(user?.role);
    const currentStepIdx = ORDER_FLOW_STEPS.indexOf(activeOrder.status);
    const orderMovements = dataset.inventoryMovements.filter((m) => m.orderId === activeOrder.id);

    const runOrderAction = async (target: OrderStatus) => {
      setActionBusy(true);
      setActionError(null);
      try {
        if (target === 'Confirmado') await confirmOrder(activeOrder.id, transitionNote);
        else if (target === 'Preparación') await prepareOrder(activeOrder.id, transitionNote);
        else if (target === 'Despachado') await dispatchOrder(activeOrder.id, transitionNote);
        else if (target === 'Entregado') await deliverOrder(activeOrder.id, undefined, transitionNote);
        else if (target === 'Cancelado') {
          await cancelOrder(activeOrder.id, transitionNote || 'Cancelado desde el panel operativo.');
        }
        setTransitionNote('');
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'No se pudo actualizar el pedido.');
      } finally {
        setActionBusy(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveOrderId(null);
                setActionError(null);
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a pedidos
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-mono text-lg font-semibold text-[#0F172A]">{activeOrder.code}</h1>
                <StatusTag tone={ORDER_TONES[activeOrder.status]}>{activeOrder.status}</StatusTag>
              </div>
              <p className="text-xs text-[#64748B]">
                {client?.businessName ?? 'Cliente B2B'} · Almacén {activeOrder.warehouse}
                {activeOrder.quoteCode ? ` · Origen ${activeOrder.quoteCode}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {nextAction && canTriggerNext && (
              <Button
                variant="primary"
                size="sm"
                disabled={actionBusy}
                onClick={() => void runOrderAction(nextAction.status)}
              >
                <PackageCheck className="h-3.5 w-3.5" />
                {actionBusy ? 'Procesando...' : nextAction.label}
              </Button>
            )}
            {nextAction && !canTriggerNext && (
              <StatusTag tone="neutral">
                Siguiente paso ({nextAction.label}): Logística / Admin
              </StatusTag>
            )}
            {canCancelOrder &&
              (activeOrder.status === 'Pendiente' ||
                activeOrder.status === 'Confirmado' ||
                activeOrder.status === 'Preparación') && (
              <Button
                variant="outline"
                size="sm"
                disabled={actionBusy}
                onClick={() => void runOrderAction('Cancelado')}
              >
                Cancelar pedido
              </Button>
            )}
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#DC2626]"
          >
            {actionError}
          </div>
        )}

        {/* Horizontal Progress Bar */}
        {activeOrder.status !== 'Cancelado' && (
          <Card>
            <CardContent className="p-4">
              <ol className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {ORDER_FLOW_STEPS.map((step, idx) => {
                  const done = currentStepIdx >= idx;
                  const isCurrent = currentStepIdx === idx;
                  return (
                    <li
                      key={step}
                      className={`rounded-md border p-3 text-xs ${
                        isCurrent
                          ? 'border-[#F97316] bg-orange-50/40'
                          : done
                            ? 'border-emerald-200 bg-emerald-50/40'
                            : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] text-[#64748B]">0{idx + 1}</span>
                        {done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 text-slate-300" />
                        )}
                      </div>
                      <p className="mt-1 font-semibold text-[#0F172A]">{step}</p>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Products & Dates */}
          <div className="space-y-5 xl:col-span-7">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Compromiso logístico y entrega</CardTitle>
                  <CardDescription>Control de fecha prometida frente a entrega real</CardDescription>
                </div>
                {punctuality === true && <StatusTag tone="success">Entregado a tiempo</StatusTag>}
                {punctuality === false && <StatusTag tone="error">Entregado con retraso</StatusTag>}
                {punctuality === null && <StatusTag tone="neutral">En cumplimiento</StatusTag>}
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
                <div>
                  <p className="text-[#64748B]">Fecha de emisión</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#0F172A] tabular-nums">
                    {formatDatePE(activeOrder.createdAt)}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Fecha prometida</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[#14283F] tabular-nums">
                    {formatDatePE(activeOrder.promisedDate)}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Fecha real de entrega</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                    {activeOrder.actualDeliveryDate ? formatDatePE(activeOrder.actualDeliveryDate) : 'Pendiente'}
                  </p>
                </div>
                <div className="sm:col-span-3 flex items-start gap-2 border-t border-slate-100 pt-3 text-[#64748B]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14283F]" />
                  <span>
                    <strong className="text-[#0F172A]">Destino:</strong> {activeOrder.shippingAddress}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Productos asociados ({activeOrder.items.length})</CardTitle>
                  <CardDescription>Detalle valorizado en moneda PEN incluido IGV 18%</CardDescription>
                </div>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[#64748B]">
                      <th className="px-4 py-2.5 font-medium">SKU / Producto</th>
                      <th className="px-4 py-2.5 text-right font-medium">Cant.</th>
                      <th className="px-4 py-2.5 text-right font-medium">P. Unit.</th>
                      <th className="px-4 py-2.5 text-right font-medium">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeOrder.items.map((item) => {
                      const net = item.quantity * item.unitPricePEN * (1 - item.discountPercent / 100);
                      return (
                        <tr key={item.productId}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#0F172A]">{item.productName}</p>
                            <p className="font-mono text-[11px] text-[#64748B]">{item.sku}</p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{item.quantity}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatPEN(item.unitPricePEN)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-medium tabular-nums">
                            {formatPEN(net)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <CardContent className="border-t border-slate-100 bg-slate-50/50">
                <div className="ml-auto max-w-xs space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#64748B]">
                    <span>Subtotal neto</span>
                    <span className="font-mono tabular-nums">{formatPEN(activeOrder.subtotalPEN)}</span>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <span>IGV (18%)</span>
                    <span className="font-mono tabular-nums">{formatPEN(activeOrder.taxPEN)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-semibold text-[#0F172A]">
                    <span>Total pedido</span>
                    <span className="font-mono tabular-nums">{formatPEN(activeOrder.totalPEN)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right: Traceability Timeline */}
          <Card className="xl:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Timeline de trazabilidad</CardTitle>
                <CardDescription>Registro cronológico (zona horaria America/Lima)</CardDescription>
              </div>
              <Truck className="h-4 w-4 text-[#64748B]" />
            </CardHeader>
            <CardContent className="space-y-5">
              {nextAction && (
                <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/70 p-3">
                  <label htmlFor="order-step-note" className="block text-xs font-medium text-[#0F172A]">
                    Nota opcional para el siguiente hito ({nextAction.status})
                  </label>
                  <Input
                    id="order-step-note"
                    value={transitionNote}
                    onChange={(e) => setTransitionNote(e.target.value)}
                    placeholder="Ej. Guía de remisión emitida, unidad en ruta..."
                    className="h-8 text-xs"
                  />
                </div>
              )}

              <ol className="relative space-y-5 border-l border-slate-200 pl-5">
                {activeOrder.timeline.map((event) => (
                  <li key={event.id} className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#14283F]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusTag tone={ORDER_TONES[event.status]}>{event.status}</StatusTag>
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {formatDateTimePE(event.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#0F172A]">{event.note}</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">Responsable: {event.actor}</p>
                  </li>
                ))}
              </ol>

              {orderMovements.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <h3 className="mb-2 text-xs font-semibold text-[#0F172A]">
                    Movimientos de inventario vinculados ({orderMovements.length})
                  </h3>
                  <ul className="space-y-1.5 text-[11px] text-[#64748B]">
                    {orderMovements.map((m) => (
                      <li key={m.id} className="rounded border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 font-mono">
                        {m.movementType} · {m.quantity} und. · Físico {m.physicalBefore}→{m.physicalAfter} · Res. {m.reservedBefore}→{m.reservedAfter}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {client && (
                <div className="border-t border-slate-100 pt-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('clientes', { clientId: client.id })}
                  >
                    Ver ficha de {client.tradeName}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Orders Table View
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Gestión de Pedidos y Despachos
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Trazabilidad de pedidos industriales desde confirmación hasta entrega verificada (OTIF)
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => navigate('cotizaciones')}>
          Crear desde cotización
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar pedido, cliente o cotización..."
              aria-label="Buscar pedidos"
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['Todos', ...ORDER_STATUSES] as const).map((st) => (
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

      {filteredOrders.length === 0 ? (
        <EmptyState
          title="No hay pedidos en este filtro"
          description="Modifica el criterio de búsqueda o muestra todos los estados."
          actionLabel="Ver todos los pedidos"
          onAction={() => {
            setQuery('');
            setStatusFilter('Todos');
          }}
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[#64748B]">
                  <th className="px-4 py-3 font-medium">Pedido</th>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Almacén</th>
                  <th className="px-4 py-3 font-medium">Fecha prometida</th>
                  <th className="px-4 py-3 font-medium">Entrega real</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 text-right font-medium">Total (PEN)</th>
                  <th className="px-4 py-3 text-right font-medium">Trazabilidad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => {
                  const client = clientMap.get(order.clientId);
                  const onTime = isOrderDeliveredOnTime(order);
                  return (
                    <tr key={order.id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-medium text-[#14283F] whitespace-nowrap">
                        {order.code}
                        {order.quoteCode && (
                          <span className="block text-[10px] font-normal text-[#64748B]">
                            {order.quoteCode}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#0F172A]">
                        {client?.tradeName ?? 'Cliente B2B'}
                      </td>
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">{order.warehouse}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                        {formatDatePE(order.promisedDate)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                        {order.actualDeliveryDate ? (
                          <span className={onTime ? 'text-[#16A34A]' : 'text-[#DC2626]'}>
                            {formatDatePE(order.actualDeliveryDate)}
                          </span>
                        ) : (
                          <span className="text-[#64748B]">Pendiente</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag tone={ORDER_TONES[order.status]}>{order.status}</StatusTag>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#0F172A] whitespace-nowrap">
                        {formatPEN(order.totalPEN)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setActiveOrderId(order.id)}
                          aria-label={`Ver detalle de ${order.code}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Detalle
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
