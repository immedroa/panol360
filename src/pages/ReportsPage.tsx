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
import { EmptyState, ErrorState, LoadingState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import {
  computePersistedAnalytics,
  KPI_DEFINITIONS,
  type AnalyticsPeriodPreset,
} from '../domain/analytics';
import { calculateImportLandedCost, DEFAULT_KPI_TARGETS } from '../domain/calculations';
import { downloadCSV, formatPEN, formatPercent } from '../lib/utils';

const PERIOD_FILTERS: { value: AnalyticsPeriodPreset; label: string }[] = [
  { value: 'this_month', label: 'Este mes' },
  { value: '3m', label: 'Últimos 3 meses' },
  { value: '6m', label: 'Últimos 6 meses' },
  { value: 'all', label: 'Todo' },
];

export function ReportsPage() {
  const { dataset, isLoading, errorMessage, retryLoad } = useAppData();
  const [preset, setPreset] = useState<AnalyticsPeriodPreset>('6m');

  const analytics = useMemo(
    () => computePersistedAnalytics(dataset, { preset }, DEFAULT_KPI_TARGETS),
    [dataset, preset]
  );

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

  const otifChartData = useMemo(
    () => analytics.monthlySeries.filter((m) => m.onTimeRatePercent !== null),
    [analytics.monthlySeries]
  );

  const handleExportCSV = () => {
    downloadCSV(
      `el-panol-360-reporte-${preset}.csv`,
      ['Mes', 'Ventas PEN', 'Meta Ref PEN', 'Pedidos', 'Puntualidad OTIF %', 'Sobrecosto Importación %'],
      analytics.monthlySeries.map((m) => [
        m.monthLabel,
        m.salesPEN,
        m.targetSalesPEN,
        m.ordersCount,
        m.onTimeRatePercent ?? 'Sin datos',
        m.importSurchargePercent ?? 'Sin datos',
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
            Analítica derivada de pedidos, entregas e importaciones persistidas · {analytics.range.label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            {PERIOD_FILTERS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPreset(opt.value)}
                className={`rounded px-3 py-1 text-xs font-medium whitespace-nowrap ${
                  preset === opt.value
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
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
            <p className="text-xs text-[#64748B]">Ventas acumuladas ({analytics.range.label})</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {formatPEN(analytics.periodSalesPEN, 0)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B]">Pedidos en periodo / Conversión cotiz.</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {analytics.ordersInPeriodCount}
              <span className="ml-2 text-xs font-normal text-[#64748B]">
                ({analytics.quoteConversionRatePercent === null
                  ? 'Sin cotiz.'
                  : `${formatPercent(analytics.quoteConversionRatePercent)} conv.`})
              </span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B]">Puntualidad promedio OTIF</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#14283F] tabular-nums">
              {analytics.onTimeDeliveryPercent === null
                ? 'Sin datos'
                : formatPercent(analytics.onTimeDeliveryPercent)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Meta: ≥ {DEFAULT_KPI_TARGETS.onTimeDeliveryPercent}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B]">Sobrecosto importación promedio</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {analytics.averageImportSurchargePercent === null
                ? 'Sin datos'
                : formatPercent(analytics.averageImportSurchargePercent)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Meta: ≤ {DEFAULT_KPI_TARGETS.maxImportSurchargePercent}%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* BI Charts Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Commercial: Sales vs Target */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Comercial · Ventas reales vs. meta referencial (PEN)</CardTitle>
              <CardDescription>Agrupado desde pedidos persistidos no cancelados</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {analytics.monthlySeries.length === 0 ? (
              <EmptyState title="Sin datos en el rango" description="No existen pedidos registrados en el periodo." />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={analytics.monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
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
                        name === 'salesPEN' ? 'Ventas reales' : 'Meta ref. (+15%)',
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
            )}
          </CardContent>
        </Card>

        {/* Logistics: OTIF Punctuality vs 95% Reference Line */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Logística · Evolución OTIF vs. meta 95%</CardTitle>
              <CardDescription>Entregas realizadas en o antes de la fecha prometida</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {otifChartData.length === 0 ? (
              <EmptyState title="Sin entregas cerradas" description="No hay pedidos entregados en este periodo para calcular OTIF." />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={otifChartData} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#64748B' }} tickLine={false} />
                    <YAxis
                      domain={[0, 100]}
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
            )}
          </CardContent>
        </Card>

        {/* Imports: Surcharge per shipment vs 10% max */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Importaciones · Sobrecosto % por embarque vs. límite 10%</CardTitle>
              <CardDescription>Desviaciones en flete, seguro, aduana y costos logísticos</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {shipmentChartData.length === 0 ? (
              <EmptyState title="Sin embarques" description="No existen embarques registrados." />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={shipmentChartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} />
                    <YAxis
                      domain={[0, 18]}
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
            )}
          </CardContent>
        </Card>

        {/* Sales by Industrial Category */}
        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Ventas valorizadas por categoría industrial (PEN)</CardTitle>
              <CardDescription>Calculado sobre líneas de pedidos vigentes en el periodo</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {analytics.salesByCategory.length === 0 ? (
              <EmptyState title="Sin ventas por categoría" description="No hay ítems vendidos en este periodo." />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.salesByCategory}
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
            )}
          </CardContent>
        </Card>
      </div>

      {/* KPI Formula & Provenance Dictionary */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Diccionario y origen de indicadores (Trazabilidad BI)</CardTitle>
            <CardDescription>
              Fórmulas matemáticas verificables, tablas origen y manejo de división por cero
            </CardDescription>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[#64748B]">
                <th className="px-4 py-2.5 font-medium">Indicador</th>
                <th className="px-4 py-2.5 font-medium">Fórmula exacta</th>
                <th className="px-4 py-2.5 font-medium">Origen persistido</th>
                <th className="px-4 py-2.5 font-medium">Referencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {KPI_DEFINITIONS.map((k) => (
                <tr key={k.id}>
                  <td className="px-4 py-2.5 font-medium text-[#0F172A] whitespace-nowrap">{k.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#14283F]">{k.formula}</td>
                  <td className="px-4 py-2.5 text-[#64748B]">{k.source}</td>
                  <td className="px-4 py-2.5 text-[#64748B] whitespace-nowrap">{k.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
