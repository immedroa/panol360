import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, ArrowRight, CheckCircle2, FileText, TrendingUp } from 'lucide-react';
import { StatusTag, type StatusTone } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { ErrorState, LoadingState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import { computeExecutiveKpis, DEFAULT_KPI_TARGETS } from '../domain/calculations';
import { cn, formatDatePE, formatPEN, formatPercent } from '../lib/utils';
import type { OrderStatus } from '../types/domain';

const ORDER_STATUS_ORDER: OrderStatus[] = [
  'Pendiente',
  'Confirmado',
  'Preparación',
  'Despachado',
  'Entregado',
  'Cancelado',
];

const ORDER_STATUS_COLORS: Record<OrderStatus, string> = {
  Pendiente: '#94A3B8',
  Confirmado: '#3B82F6',
  Preparación: '#F97316',
  Despachado: '#14283F',
  Entregado: '#16A34A',
  Cancelado: '#DC2626',
};

const ORDER_STATUS_TONES: Record<OrderStatus, StatusTone> = {
  Pendiente: 'neutral',
  Confirmado: 'info',
  Preparación: 'warning',
  Despachado: 'navy',
  Entregado: 'success',
  Cancelado: 'error',
};

export function DashboardPage() {
  const { dataset, isLoading, errorMessage, retryLoad, navigate, operationalAlerts } = useAppData();

  const kpis = useMemo(
    () =>
      computeExecutiveKpis({
        monthlyMetrics: dataset.monthlyMetrics,
        orders: dataset.orders,
        products: dataset.products,
        shipments: dataset.shipments,
        targets: DEFAULT_KPI_TARGETS,
      }),
    [dataset.monthlyMetrics, dataset.orders, dataset.products, dataset.shipments]
  );

  const ordersByStatus = useMemo(
    () =>
      ORDER_STATUS_ORDER.map((status) => ({
        status,
        count: dataset.orders.filter((o) => o.status === status).length,
        fill: ORDER_STATUS_COLORS[status],
      })),
    [dataset.orders]
  );

  const recentOrders = useMemo(
    () =>
      [...dataset.orders]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [dataset.orders]
  );

  const clientMap = useMemo(
    () => new Map(dataset.clients.map((c) => [c.id, c])),
    [dataset.clients]
  );

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={() => void retryLoad()} />;
  }

  if (isLoading) {
    return <LoadingState rows={6} label="Cargando tablero ejecutivo..." />;
  }

  const targetBenchmarks = [
    {
      label: 'Crecimiento de ventas mensual',
      actualLabel: `${kpis.salesGrowthPercent >= 0 ? '+' : ''}${formatPercent(kpis.salesGrowthPercent)}`,
      targetLabel: `Meta ≥ ${DEFAULT_KPI_TARGETS.salesGrowthPercent}%`,
      progress: Math.min(100, Math.max(0, (kpis.salesGrowthPercent / DEFAULT_KPI_TARGETS.salesGrowthPercent) * 100)),
      ok: kpis.meetsGrowthTarget,
      statusText: kpis.meetsGrowthTarget ? 'Cumple meta' : 'Por debajo de meta',
    },
    {
      label: 'Entregas puntuales (OTIF)',
      actualLabel: formatPercent(kpis.onTimeDeliveryPercent),
      targetLabel: `Meta ≥ ${DEFAULT_KPI_TARGETS.onTimeDeliveryPercent}%`,
      progress: Math.min(100, Math.max(0, kpis.onTimeDeliveryPercent)),
      ok: kpis.meetsOnTimeTarget,
      statusText: kpis.meetsOnTimeTarget ? 'Cumple meta' : 'En seguimiento',
    },
    {
      label: 'Sobrecosto promedio de importación',
      actualLabel: formatPercent(kpis.averageImportSurchargePercent),
      targetLabel: `Meta ≤ ${DEFAULT_KPI_TARGETS.maxImportSurchargePercent}%`,
      progress: Math.min(
        100,
        Math.max(0, (kpis.averageImportSurchargePercent / (DEFAULT_KPI_TARGETS.maxImportSurchargePercent * 1.5)) * 100)
      ),
      ok: kpis.meetsImportTarget,
      statusText: kpis.meetsImportTarget ? 'Dentro del límite' : 'Excede meta',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title & Primary Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Resumen Ejecutivo Operativo
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Consolidado comercial, inventario, logística de despachos e importaciones · Periodo Noviembre 2026
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('reportes')}>
            Ver reportes BI
          </Button>
          <Button variant="primary" size="sm" onClick={() => navigate('cotizaciones')}>
            <FileText className="h-3.5 w-3.5" />
            Nueva cotización
          </Button>
        </div>
      </div>

      {/* 6 Executive KPI Grid */}
      <section aria-label="Indicadores clave de gestión" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#64748B]">Ventas del mes (Nov 2026)</p>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {formatPEN(kpis.monthlySalesPEN, 0)}
            </p>
            <p className="mt-1.5 text-xs text-[#64748B] tabular-nums">
              Mes anterior: {formatPEN(kpis.previousMonthSalesPEN, 0)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#64748B]">Crecimiento de ventas</p>
              <StatusTag tone={kpis.meetsGrowthTarget ? 'success' : 'warning'}>
                {kpis.meetsGrowthTarget ? 'Sobre meta' : 'Bajo meta'}
              </StatusTag>
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {kpis.salesGrowthPercent >= 0 ? '+' : ''}
              {formatPercent(kpis.salesGrowthPercent)}
            </p>
            <p className="mt-1.5 text-xs text-[#64748B]">
              Meta referencial: ≥ {DEFAULT_KPI_TARGETS.salesGrowthPercent}% mensual
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#64748B]">Pedidos activos</p>
              <button
                type="button"
                onClick={() => navigate('pedidos')}
                className="text-xs font-medium text-[#C2410C] hover:underline"
              >
                Gestionar
              </button>
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {kpis.activeOrdersCount}
            </p>
            <p className="mt-1.5 text-xs text-[#64748B]">
              En estados Pendiente, Confirmado, Preparación y Despachado
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#64748B]">Productos con stock crítico</p>
              <StatusTag tone={kpis.criticalStockCount > 0 ? 'error' : 'success'}>
                {kpis.criticalStockCount > 0 ? 'Atención' : 'Óptimo'}
              </StatusTag>
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {kpis.criticalStockCount}
            </p>
            <p className="mt-1.5 text-xs text-[#64748B]">
              SKUs igual o por debajo del stock mínimo configurado
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#64748B]">Entregas puntuales (OTIF)</p>
              <StatusTag tone={kpis.meetsOnTimeTarget ? 'success' : 'warning'}>
                {kpis.meetsOnTimeTarget ? 'En meta' : 'Debajo de 95%'}
              </StatusTag>
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {formatPercent(kpis.onTimeDeliveryPercent)}
            </p>
            <p className="mt-1.5 text-xs text-[#64748B]">
              Meta referencial: ≥ {DEFAULT_KPI_TARGETS.onTimeDeliveryPercent}% según fecha prometida
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#64748B]">Sobrecosto de importación</p>
              <StatusTag tone={kpis.meetsImportTarget ? 'success' : 'error'}>
                {kpis.meetsImportTarget ? 'Controlado' : 'Excede 10%'}
              </StatusTag>
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {formatPercent(kpis.averageImportSurchargePercent)}
            </p>
            <p className="mt-1.5 text-xs text-[#64748B]">
              Meta referencial: máximo {DEFAULT_KPI_TARGETS.maxImportSurchargePercent}% sobre valor FOB
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Benchmark Comparison Bar vs Targets */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Comparación de indicadores frente a metas referenciales</CardTitle>
            <CardDescription>
              Metas académicas de gestión: crecimiento ≥ 15%, puntualidad OTIF ≥ 95% y sobrecosto de importación ≤ 10%.
            </CardDescription>
          </div>
          <TrendingUp className="h-4 w-4 text-[#64748B]" />
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {targetBenchmarks.map((item) => (
              <div key={item.label} className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#0F172A]">{item.label}</span>
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                    {item.actualLabel}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-100">
                  <div
                    className={cn(
                      'h-full rounded-sm transition-all duration-300',
                      item.ok ? 'bg-[#16A34A]' : 'bg-[#F97316]'
                    )}
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>{item.targetLabel}</span>
                  <span className={cn('font-medium', item.ok ? 'text-[#16A34A]' : 'text-amber-700')}>
                    {item.statusText}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Evolución de ventas mensuales (PEN)</CardTitle>
              <CardDescription>Facturación consolidada frente a meta mensual comercial</CardDescription>
            </div>
            <span className="text-xs text-[#64748B]">Jun 2026 – Nov 2026</span>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dataset.monthlyMetrics} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="monthLabel"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `S/ ${Math.round(v / 1000)}k`}
                    width={62}
                  />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      formatPEN(Number(val ?? 0), 0),
                      name === 'salesPEN' ? 'Ventas reales' : 'Meta mensual',
                    ]}
                    contentStyle={{
                      borderRadius: '6px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="targetSalesPEN"
                    name="targetSalesPEN"
                    stroke="#94A3B8"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    fill="transparent"
                  />
                  <Area
                    type="monotone"
                    dataKey="salesPEN"
                    name="salesPEN"
                    stroke="#14283F"
                    strokeWidth={2}
                    fill="#14283F"
                    fillOpacity={0.08}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Pedidos por estado operativo</CardTitle>
              <CardDescription>Distribución actual del flujo de cumplimiento</CardDescription>
            </div>
            <span className="font-mono text-xs text-[#64748B] tabular-nums">
              {dataset.orders.length} totales
            </span>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ordersByStatus} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="status"
                    interval={0}
                    tick={{ fontSize: 10.5, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [`${val} pedido(s)`, 'Cantidad']}
                    contentStyle={{
                      borderRadius: '6px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={36}>
                    {ordersByStatus.map((entry) => (
                      <Cell key={entry.status} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Recent Orders + Operational Alerts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Pedidos recientes</CardTitle>
              <CardDescription>Haz clic en un pedido para consultar su trazabilidad</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('pedidos')}>
              Ver todos
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[#64748B]">
                  <th className="px-4 py-2.5 font-medium">Código</th>
                  <th className="px-4 py-2.5 font-medium">Cliente</th>
                  <th className="px-4 py-2.5 font-medium">Prometida</th>
                  <th className="px-4 py-2.5 font-medium">Estado</th>
                  <th className="px-4 py-2.5 text-right font-medium">Total (PEN)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentOrders.map((order) => {
                  const client = clientMap.get(order.clientId);
                  return (
                    <tr
                      key={order.id}
                      onClick={() => navigate('pedidos', { orderId: order.id })}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-mono font-medium text-[#14283F] whitespace-nowrap">
                        {order.code}
                      </td>
                      <td className="px-4 py-3 text-[#0F172A]">
                        <span className="block max-w-[200px] truncate font-medium">
                          {client?.tradeName ?? 'Cliente B2B'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatDatePE(order.promisedDate)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag tone={ORDER_STATUS_TONES[order.status]}>{order.status}</StatusTag>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                        {formatPEN(order.totalPEN)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Alertas operativas</CardTitle>
              <CardDescription>Excepciones de inventario, logística e importaciones</CardDescription>
            </div>
            <span className="font-mono text-xs text-[#64748B] tabular-nums">
              {operationalAlerts.length} activas
            </span>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {operationalAlerts.length === 0 ? (
              <div className="flex items-center gap-3 p-5 text-xs text-[#64748B]">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                <span>Sin alertas operativas críticas en este momento.</span>
              </div>
            ) : (
              operationalAlerts.map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() =>
                    navigate(alert.targetRoute, {
                      productId: alert.targetRoute === 'inventario' ? alert.entityId : undefined,
                      orderId: alert.targetRoute === 'pedidos' ? alert.entityId : undefined,
                    })
                  }
                  className="flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50"
                >
                  <AlertCircle
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      alert.severity === 'error'
                        ? 'text-[#DC2626]'
                        : alert.severity === 'warning'
                          ? 'text-amber-600'
                          : 'text-[#14283F]'
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-[#0F172A]">{alert.title}</p>
                      <span className="shrink-0 text-[11px] text-[#64748B]">{alert.timestamp}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B]">{alert.description}</p>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
