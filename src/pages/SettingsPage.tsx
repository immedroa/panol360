import React, { useState } from 'react';
import { Database, RefreshCw, ShieldCheck } from 'lucide-react';
import { StatusTag } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { useAppData } from '../context/AppDataContext';
import { DEFAULT_KPI_TARGETS } from '../domain/calculations';
import { appRepository } from '../services/repository';
import { getSupabaseReadinessStatus, SUPABASE_SQL_BLUEPRINT } from '../services/supabaseSchema';

export function SettingsPage() {
  const {
    simulatedLoading,
    simulatedError,
    setSimulatedLoading,
    setSimulatedError,
    resetDemoData,
  } = useAppData();

  const [showSql, setShowSql] = useState(false);
  const supabaseStatus = getSupabaseReadinessStatus();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
          Configuración y Arquitectura del Prototipo
        </h1>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Parámetros operativos de El Pañol Herramientas, metas referenciales y preparación para integración Supabase
        </p>
      </div>

      {/* Academic Scope Declaration */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Alcance del prototipo académico · EL PAÑOL 360</CardTitle>
            <CardDescription>
              Solución complementaria a Odoo Enterprise con separación estricta entre interfaz, dominio y repositorio de datos
            </CardDescription>
          </div>
          <StatusTag tone="navy">Iteración 1 · Prototipo</StatusTag>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="font-semibold text-[#0F172A]">Localización Perú</p>
            <p className="mt-1 text-[#64748B]">
              Moneda principal PEN (S/), IGV 18%, formato de fechas dd/mm/aaaa y zona horaria America/Lima.
            </p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="font-semibold text-[#0F172A]">Sin integraciones externas simuladas</p>
            <p className="mt-1 text-[#64748B]">
              No simula envíos reales a Odoo, correo electrónico ni pasarelas de pagos en línea. Todos los registros usan datos ficticios.
            </p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="font-semibold text-[#0F172A]">Integridad de inventario</p>
            <p className="mt-1 text-[#64748B]">
              Las operaciones críticas de kardex y ajustes de stock quedan reservadas a funciones transaccionales de backend/ERP.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Supabase Readiness */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Preparación para Supabase (PostgreSQL + Auth + RLS)</CardTitle>
              <CardDescription>
                Repositorio actual: {appRepository.providerName}
              </CardDescription>
            </div>
            <Database className="h-4 w-4 text-[#64748B]" />
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-slate-200 p-3">
                <p className="text-[#64748B]">Modo de persistencia activo</p>
                <p className="mt-1 font-semibold text-[#0F172A]">{supabaseStatus.providerMode}</p>
              </div>
              <div className="rounded-md border border-slate-200 p-3">
                <p className="text-[#64748B]">Variables de entorno esperadas</p>
                <p className="mt-1 font-mono text-[11px] text-[#0F172A]">
                  VITE_SUPABASE_URL: {supabaseStatus.urlConfigured ? 'Definida' : 'Pendiente'}
                </p>
                <p className="font-mono text-[11px] text-[#0F172A]">
                  VITE_SUPABASE_ANON_KEY: {supabaseStatus.anonKeyConfigured ? 'Definida' : 'Pendiente'}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 font-medium text-[#0F172A]">
                Tablas modeladas con Row Level Security (RLS):
              </p>
              <p className="font-mono text-[11px] leading-relaxed text-[#64748B]">
                {supabaseStatus.rlsRequiredTables.join(' · ')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowSql((v) => !v)}>
                <ShieldCheck className="h-3.5 w-3.5" />
                {showSql ? 'Ocultar esquema SQL + RLS' : 'Ver esquema SQL + RLS de referencia'}
              </Button>
            </div>

            {showSql && (
              <pre className="max-h-72 overflow-auto rounded-md border border-slate-200 bg-[#0F172A] p-4 font-mono text-[11px] leading-relaxed text-slate-200">
                {SUPABASE_SQL_BLUEPRINT}
              </pre>
            )}
          </CardContent>
        </Card>

        {/* KPI Targets & Prototype Controls */}
        <div className="space-y-6 xl:col-span-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Metas referenciales de KPIs</CardTitle>
                <CardDescription>Umbrales aplicados en Dashboard, Importaciones y BI</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-[#64748B]">Crecimiento mensual de ventas</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  ≥ {DEFAULT_KPI_TARGETS.salesGrowthPercent}%
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-[#64748B]">Puntualidad de entregas (OTIF)</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  ≥ {DEFAULT_KPI_TARGETS.onTimeDeliveryPercent}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Sobrecosto máximo de importación</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  ≤ {DEFAULT_KPI_TARGETS.maxImportSurchargePercent}%
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Controles de demostración y estados UX</CardTitle>
                <CardDescription>
                  Verifica estados de carga, error recuperable y reinicio del dataset local
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <label className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2.5">
                <span>Simular estado de carga en módulos</span>
                <input
                  type="checkbox"
                  checked={simulatedLoading}
                  onChange={(e) => setSimulatedLoading(e.target.checked)}
                  className="h-4 w-4 accent-[#C2410C]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2.5">
                <span>Simular estado de error recuperable</span>
                <input
                  type="checkbox"
                  checked={simulatedError}
                  onChange={(e) => setSimulatedError(e.target.checked)}
                  className="h-4 w-4 accent-[#C2410C]"
                />
              </label>

              <div className="pt-1">
                <Button variant="outline" size="sm" onClick={() => void resetDemoData()} className="w-full">
                  <RefreshCw className="h-3.5 w-3.5" />
                  Restablecer datos ficticios iniciales
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
