import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { ErrorState, LoadingState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import { calculateImportLandedCost, DEFAULT_KPI_TARGETS } from '../domain/calculations';
import { downloadCSV, formatPEN, formatPercent } from '../lib/utils';

type TimeRange = '3m' | '6m';

export function ReportsPage() {
  const { dataset, isLoading, errorMessage, retryLoad } = useAppData();
  const [range, setRange] = useState<TimeRange>('6m');

  const filteredMetrics = useMemo(() => {
    const count = range === '3m' ? 3 : 6;
    return dataset.monthlyMetrics.slice(-count);
  }, [dataset.monthlyMetrics, range]);

  const shipmentChartData = useMemo(
    () =>
      dataset.shipments.map((s) => {
        const calc = calculateImportLandedCost(s);
        return {
          code: s.code.replace('IMP-2026-', 'IMP-'),
          supplier: s.supplierName,
          surchargePercent: calc.surchargePercent,
          withinTarget: calc.withinTarget,
        };
      }),
    [dataset.shipments]
  );

  const salesByCategory = useMemo(() => {
    const productMap = new Map(dataset.products.map((p) => [p.id, p]));
    const totals = new Map<string, number>();
    for (const order of dataset.orders) {
      if (order.status === 'Cancelado') continue;
      for (const item of order.items) {
        const prod = productMap.get(item.productId);
        const cat = prod?.category ?? 'Otros';
        const amount = item.quantity * item.unitPricePEN * (1 - item.discountPercent / 100);
        totals.set(cat, (totals.get(cat) ?? 0) + amount);
      }
    }
    return Array.from(totals.entries())
      .map(([category, amountPEN]) => ({ category, amountPEN: Math.round(amountPEN) }))
      .sort((a, b) => b.amountPEN - a.amountPEN);
  }, [dataset.orders, dataset.products]);

  const periodSummary = useMemo(() => {
    const totalSales = filteredMetrics.reduce((acc, m) => acc + m.salesPEN, 0);
    const totalOrders = filteredMetrics.reduce((acc, m) => acc + m.ordersCount, 0);
    const avgOtif =
      filteredMetrics.length > 0
        ? filteredMetrics.reduce((acc, m) => acc + m.onTimeRatePercent, 0) / filteredMetrics.length
        : 0;
    const avgSurcharge =
      filteredMetrics.length > 0
        ? filteredMetrics.reduce((acc, m) => acc + m.importSurchargePercent, 0) / filteredMetrics.length
        : 0;
    return { totalSales, totalOrders, avgOtif, avgSurcharge };
  }, [filteredMetrics]);

  const handleExportCSV = () => {
    downloadCSV(
      `el-panol-360-reporte-${range}.csv`,
      ['Mes', 'Ventas PEN', 'Meta PEN', 'Pedidos', 'Puntualidad OTIF %', 'Sobrecosto Importación %'],
      filteredMetrics.map((m) => [
        m.monthLabel,
        m.salesPEN,
        m.targetSalesPEN,
        m.ordersCount,
        m.onTimeRatePercent,
        m.importSurchargePercent,
      ])
    );
  };

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={() => void retryLoad()} />;
  }
  if (isLoading) {
    return <LoadingState rows={5} label="Generando indicadores de Business Intelligence..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Reportes e Inteligencia Comercial (BI)
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Análisis integrado de desempeño comercial, puntualidad logística OTIF y eficiencia de importaciones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setRange('3m')}
              className={`rounded px-3 py-1 text-xs font-medium whitespace-nowrap ${
                range === '3m' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Últimos 3 meses
            </button>
            <button
              type="button"
              onClick={() => setRange('6m')}
              className={`rounded px-3 py-1 text-xs font-medium whitespace-nowrap ${
                range === '6m' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Últimos 6 meses
            </button>
          </div>
          <Button variant="outline" size="sm" onClick={handleExportCSV}>
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </Button>
        </div>
      </div>

      {/* Period Summary KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B]">Ventas acumuladas ({range === '3m' ? '3M' : '6M'})</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {formatPEN(periodSummary.totalSales, 0)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B]">Pedidos despachados en periodo</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {periodSummary.totalOrders}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B]">Puntualidad promedio OTIF</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#14283F] tabular-nums">
              {formatPercent(periodSummary.avgOtif)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">Meta: ≥ {DEFAULT_KPI_TARGETS.onTimeDeliveryPercent}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B]">Sobrecosto importación promedio</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {formatPercent(periodSummary.avgSurcharge)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">Meta: ≤ {DEFAULT_KPI_TARGETS.maxImportSurchargePercent}%</p>
          </CardContent>
        </Card>
      </div>

      {/* BI Charts Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Commercial: Sales vs Target */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Comercial · Ventas reales vs. meta mensual (PEN)</CardTitle>
              <CardDescription>Cumplimiento de presupuesto comercial por periodo</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={filteredMetrics} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#64748B' }} tickLine={false} />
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
                    contentStyle={{ borderRadius: '6px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  />
                  <Bar dataKey="salesPEN" fill="#14283F" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  <Line
                    type="monotone"
                    dataKey="targetSalesPEN"
                    stroke="#F97316"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#F97316' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Logistics: OTIF Punctuality vs 95% Reference Line */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Logística · Evolución OTIF vs. meta 95%</CardTitle>
              <CardDescription>Porcentaje mensual de entregas realizadas en o antes de la fecha prometida</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={filteredMetrics} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#64748B' }} tickLine={false} />
                  <YAxis
                    domain={[85, 100]}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [`${Number(val ?? 0).toFixed(1)}%`, 'Entregas puntuales']}
                    contentStyle={{ borderRadius: '6px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  />
                  <ReferenceLine
                    y={DEFAULT_KPI_TARGETS.onTimeDeliveryPercent}
                    stroke="#16A34A"
                    strokeDasharray="4 4"
                    label={{ value: 'Meta 95%', position: 'insideTopRight', fill: '#16A34A', fontSize: 11 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="onTimeRatePercent"
                    stroke="#14283F"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#14283F' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Imports: Surcharge per shipment vs 10% max */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Importaciones · Sobrecosto % por embarque vs. límite 10%</CardTitle>
              <CardDescription>Identificación de desviaciones en flete, seguro y costos aduaneros</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={shipmentChartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} />
                  <YAxis
                    domain={[0, 15]}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [`${Number(val ?? 0).toFixed(2)}%`, 'Sobrecosto s/ FOB']}
                    contentStyle={{ borderRadius: '6px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  />
                  <ReferenceLine
                    y={DEFAULT_KPI_TARGETS.maxImportSurchargePercent}
                    stroke="#DC2626"
                    strokeDasharray="4 4"
                    label={{ value: 'Máx. 10%', position: 'insideTopRight', fill: '#DC2626', fontSize: 11 }}
                  />
                  <Bar dataKey="surchargePercent" radius={[4, 4, 0, 0]} maxBarSize={38}>
                    {shipmentChartData.map((entry) => (
                      <Cell key={entry.code} fill={entry.withinTarget ? '#16A34A' : '#DC2626'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Sales by Industrial Category */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Ventas valorizadas por categoría industrial (PEN)</CardTitle>
              <CardDescription>Distribución sobre pedidos vigentes y entregados</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={salesByCategory}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickFormatter={(v) => `S/ ${Math.round(v / 1000)}k`}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#0F172A' }}
                    width={138}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [formatPEN(Number(val ?? 0), 0), 'Volumen vendido']}
                    contentStyle={{ borderRadius: '6px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  />
                  <Bar dataKey="amountPEN" fill="#F97316" radius={[0, 4, 4, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
