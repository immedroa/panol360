import React, { useMemo, useState } from 'react';
import { Calculator, Plus, Ship } from 'lucide-react';
import { StatusTag, type StatusTone } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { FieldLabel, Input, Select } from '../components/ui/input';
import { ErrorState, LoadingState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import { calculateImportLandedCost, DEFAULT_KPI_TARGETS } from '../domain/calculations';
import { canManageImports } from '../domain/permissions';
import { cn, formatDatePE, formatPEN, formatPercent, formatUSD } from '../lib/utils';
import type { ImportShipment, ShipmentStatus } from '../types/domain';

const SHIPMENT_TONES: Record<ShipmentStatus, StatusTone> = {
  'En tránsito': 'info',
  'En aduana': 'warning',
  Nacionalizado: 'navy',
  'En almacén': 'success',
};

export function ImportsPage() {
  const { user, dataset, isLoading, errorMessage, retryLoad, addShipment } = useAppData();
  const allowImportWrite = canManageImports(user?.role);

  // Interactive Landed Cost Calculator & New Shipment Form
  const [supplierName, setSupplierName] = useState('Bavaria Industrial Tools GmbH');
  const [originCountry, setOriginCountry] = useState('Alemania');
  const [incoterm, setIncoterm] = useState<ImportShipment['incoterm']>('FOB');
  const [itemSummary, setItemSummary] = useState('Lote de llaves de torque y taladros industriales');
  const [etaDate, setEtaDate] = useState('2026-12-22');
  const [exchangeRatePEN, setExchangeRatePEN] = useState('3.75');
  const [fobUSD, setFobUSD] = useState('48000');
  const [freightUSD, setFreightUSD] = useState('2150');
  const [insuranceUSD, setInsuranceUSD] = useState('430');
  const [customsUSD, setCustomsUSD] = useState('1580');
  const [otherLogisticsUSD, setOtherLogisticsUSD] = useState('420');
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);

  const liveBreakdown = useMemo(
    () =>
      calculateImportLandedCost(
        {
          fobUSD: Number(fobUSD) || 0,
          freightUSD: Number(freightUSD) || 0,
          insuranceUSD: Number(insuranceUSD) || 0,
          customsUSD: Number(customsUSD) || 0,
          otherLogisticsUSD: Number(otherLogisticsUSD) || 0,
          exchangeRatePEN: Number(exchangeRatePEN) || 3.75,
        },
        DEFAULT_KPI_TARGETS.maxImportSurchargePercent
      ),
    [customsUSD, exchangeRatePEN, fobUSD, freightUSD, insuranceUSD, otherLogisticsUSD]
  );

  const portfolioStats = useMemo(() => {
    const totalFobUSD = dataset.shipments.reduce((acc, s) => acc + s.fobUSD, 0);
    const totalLogisticsUSD = dataset.shipments.reduce(
      (acc, s) => acc + s.freightUSD + s.insuranceUSD + s.customsUSD + s.otherLogisticsUSD,
      0
    );
    const avgSurcharge = totalFobUSD > 0 ? (totalLogisticsUSD / totalFobUSD) * 100 : 0;
    const overTargetCount = dataset.shipments.filter(
      (s) => !calculateImportLandedCost(s, DEFAULT_KPI_TARGETS.maxImportSurchargePercent).withinTarget
    ).length;
    return { totalFobUSD, totalLogisticsUSD, avgSurcharge, overTargetCount };
  }, [dataset.shipments]);

  const handleRegisterShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    const fob = Number(fobUSD);
    if (!supplierName.trim() || !itemSummary.trim()) {
      setFormError('Completa el nombre del proveedor internacional y la descripción de carga.');
      return;
    }
    if (!Number.isFinite(fob) || fob <= 0) {
      setFormError('El valor FOB en USD debe ser mayor a 0.');
      return;
    }
    setFormBusy(true);
    setFormError(null);
    try {
      await addShipment({
        supplierName: supplierName.trim(),
        originCountry: originCountry.trim() || 'Internacional',
        incoterm,
        destinationPort: 'Puerto del Callao',
        exchangeRatePEN: Math.max(1, Number(exchangeRatePEN) || 3.75),
        fobUSD: fob,
        freightUSD: Math.max(0, Number(freightUSD) || 0),
        insuranceUSD: Math.max(0, Number(insuranceUSD) || 0),
        customsUSD: Math.max(0, Number(customsUSD) || 0),
        otherLogisticsUSD: Math.max(0, Number(otherLogisticsUSD) || 0),
        status: 'En tránsito',
        etaDate,
        arrivalDate: null,
        itemSummary: itemSummary.trim(),
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo registrar el embarque.');
    } finally {
      setFormBusy(false);
    }
  };

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={() => void retryLoad()} />;
  }
  if (isLoading) {
    return <LoadingState rows={5} label="Cargando embarques de importación..." />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
          Importaciones y Costeo Logístico
        </h1>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Control de embarques internacionales hacia Puerto del Callao y cálculo de sobrecosto frente a la meta máxima de 10%
        </p>
      </div>

      {/* Portfolio Summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">Embarques registrados</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {dataset.shipments.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">Valor FOB acumulado (USD)</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {formatUSD(portfolioStats.totalFobUSD, 0)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#64748B]">Sobrecosto ponderado</p>
              <StatusTag
                tone={
                  portfolioStats.avgSurcharge <= DEFAULT_KPI_TARGETS.maxImportSurchargePercent
                    ? 'success'
                    : 'error'
                }
              >
                Meta ≤ 10%
              </StatusTag>
            </div>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {formatPercent(portfolioStats.avgSurcharge)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">Embarques sobre meta 10%</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#DC2626] tabular-nums">
              {portfolioStats.overTargetCount}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Interactive Calculator & Shipment Registration */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Calculadora de costo total y sobrecosto de importación</CardTitle>
            <CardDescription>
              Simula el costo puesto en almacén (landed cost) y evalúa el sobrecosto logístico frente a la meta referencial del 10%.
            </CardDescription>
          </div>
          <Calculator className="h-4 w-4 text-[#64748B]" />
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRegisterShipment} className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Inputs */}
            <div className="space-y-4 xl:col-span-8">
              {formError && (
                <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <FieldLabel htmlFor="imp-supplier" required>
                    Proveedor internacional
                  </FieldLabel>
                  <Input
                    id="imp-supplier"
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="imp-country">País de origen</FieldLabel>
                  <Input
                    id="imp-country"
                    value={originCountry}
                    onChange={(e) => setOriginCountry(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="imp-incoterm">Incoterm · ETA Callao</FieldLabel>
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      id="imp-incoterm"
                      value={incoterm}
                      onChange={(e) => setIncoterm(e.target.value as ImportShipment['incoterm'])}
                    >
                      <option value="FOB">FOB</option>
                      <option value="CIF">CIF</option>
                      <option value="EXW">EXW</option>
                    </Select>
                    <Input
                      aria-label="Fecha estimada de llegada"
                      type="date"
                      value={etaDate}
                      onChange={(e) => setEtaDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="imp-summary" required>
                  Descripción de mercadería
                </FieldLabel>
                <Input
                  id="imp-summary"
                  value={itemSummary}
                  onChange={(e) => setItemSummary(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <FieldLabel htmlFor="calc-fob" required>
                    Valor FOB (USD)
                  </FieldLabel>
                  <Input
                    id="calc-fob"
                    type="number"
                    min="0"
                    step="any"
                    value={fobUSD}
                    onChange={(e) => setFobUSD(e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="calc-freight">Flete internacional (USD)</FieldLabel>
                  <Input
                    id="calc-freight"
                    type="number"
                    min="0"
                    step="any"
                    value={freightUSD}
                    onChange={(e) => setFreightUSD(e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="calc-ins">Seguro de carga (USD)</FieldLabel>
                  <Input
                    id="calc-ins"
                    type="number"
                    min="0"
                    step="any"
                    value={insuranceUSD}
                    onChange={(e) => setInsuranceUSD(e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="calc-customs">Costos aduaneros (USD)</FieldLabel>
                  <Input
                    id="calc-customs"
                    type="number"
                    min="0"
                    step="any"
                    value={customsUSD}
                    onChange={(e) => setCustomsUSD(e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="calc-other">Otros costos logísticos (USD)</FieldLabel>
                  <Input
                    id="calc-other"
                    type="number"
                    min="0"
                    step="any"
                    value={otherLogisticsUSD}
                    onChange={(e) => setOtherLogisticsUSD(e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="calc-fx">Tipo de cambio (PEN/USD)</FieldLabel>
                  <Input
                    id="calc-fx"
                    type="number"
                    min="1"
                    step="any"
                    value={exchangeRatePEN}
                    onChange={(e) => setExchangeRatePEN(e.target.value)}
                    className="font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Live Breakdown Panel */}
            <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4 xl:col-span-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">Resultado del costeo</span>
                  <StatusTag tone={liveBreakdown.withinTarget ? 'success' : 'error'}>
                    {liveBreakdown.withinTarget ? 'Cumple meta ≤ 10%' : 'Excede meta 10%'}
                  </StatusTag>
                </div>

                <div>
                  <p className="text-[11px] text-[#64748B]">Sobrecosto logístico sobre FOB</p>
                  <p
                    className={cn(
                      'mt-0.5 font-mono text-3xl font-semibold tabular-nums',
                      liveBreakdown.withinTarget ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    )}
                  >
                    {formatPercent(liveBreakdown.surchargePercent)}
                  </p>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    Desviación vs. meta 10.0%:{' '}
                    {liveBreakdown.varianceFromTargetPercent > 0 ? '+' : ''}
                    {liveBreakdown.varianceFromTargetPercent.toFixed(2)} pp
                  </p>
                </div>

                {/* Target Bar */}
                <div className="space-y-1">
                  <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-200">
                    <div
                      className={cn(
                        'h-full rounded-sm transition-all duration-200',
                        liveBreakdown.withinTarget ? 'bg-[#16A34A]' : 'bg-[#DC2626]'
                      )}
                      style={{ width: `${Math.min(100, (liveBreakdown.surchargePercent / 15) * 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-[#64748B] tabular-nums">
                    <span>0%</span>
                    <span>Meta: 10%</span>
                    <span>15%+</span>
                  </div>
                </div>

                <dl className="space-y-1.5 border-t border-slate-200 pt-3 text-xs">
                  <div className="flex justify-between text-[#64748B]">
                    <span>Valor FOB</span>
                    <span className="font-mono tabular-nums">{formatUSD(liveBreakdown.fobUSD)}</span>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <span>Costos logísticos y aduana</span>
                    <span className="font-mono tabular-nums">
                      {formatUSD(liveBreakdown.logisticsCostsUSD)}
                    </span>
                  </div>
                  <div className="flex justify-between font-medium text-[#0F172A]">
                    <span>Costo total importado (USD)</span>
                    <span className="font-mono tabular-nums">{formatUSD(liveBreakdown.totalLandedUSD)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold text-[#14283F]">
                    <span>Costo total (PEN)</span>
                    <span className="font-mono tabular-nums">{formatPEN(liveBreakdown.totalLandedPEN)}</span>
                  </div>
                </dl>
              </div>

              <div className="mt-4 space-y-1.5">
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={!allowImportWrite || formBusy}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {formBusy ? 'Registrando...' : 'Registrar embarque'}
                </Button>
                {!allowImportWrite && (
                  <p className="text-center text-[11px] text-[#64748B]">
                    Solo Administración o Logística pueden registrar embarques.
                  </p>
                )}
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Shipments Table */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Embarques de importación activos e históricos</CardTitle>
            <CardDescription>Seguimiento de costos FOB, flete, seguro, aduanas y cumplimiento de meta</CardDescription>
          </div>
          <Ship className="h-4 w-4 text-[#64748B]" />
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[#64748B]">
                <th className="px-4 py-3 font-medium">Embarque</th>
                <th className="px-4 py-3 font-medium">Proveedor · Origen</th>
                <th className="px-4 py-3 font-medium">ETA Callao</th>
                <th className="px-4 py-3 text-right font-medium">FOB (USD)</th>
                <th className="px-4 py-3 text-right font-medium">Logística (USD)</th>
                <th className="px-4 py-3 text-right font-medium">Total (PEN)</th>
                <th className="px-4 py-3 text-right font-medium">Sobrecosto</th>
                <th className="px-4 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.shipments.map((shipment) => {
                const cost = calculateImportLandedCost(shipment);
                return (
                  <tr key={shipment.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-medium text-[#14283F] whitespace-nowrap">
                      {shipment.code}
                      <span className="block text-[10px] font-normal text-[#64748B]">
                        {shipment.incoterm} · TC {shipment.exchangeRatePEN.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0F172A]">{shipment.supplierName}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {shipment.originCountry} · {shipment.itemSummary}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                      {formatDatePE(shipment.etaDate)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F172A]">
                      {formatUSD(cost.fobUSD, 0)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#64748B]">
                      {formatUSD(cost.logisticsCostsUSD, 0)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#0F172A]">
                      {formatPEN(cost.totalLandedPEN, 0)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <StatusTag tone={cost.withinTarget ? 'success' : 'error'}>
                        {formatPercent(cost.surchargePercent)}
                      </StatusTag>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusTag tone={SHIPMENT_TONES[shipment.status]}>{shipment.status}</StatusTag>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
