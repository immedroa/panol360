import React from 'react';
import { Database, RefreshCw, ShieldCheck } from 'lucide-react';
import { StatusTag } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { useAppData } from '../context/AppDataContext';
import { DEFAULT_KPI_TARGETS } from '../domain/calculations';
import { formatDateTimePE } from '../lib/utils';
import { appRepository } from '../services/repositoryFactory';
import { getSupabaseReadinessStatus } from '../services/supabaseSchema';

export function SettingsPage() {
  const {
    user,
    dataset,
    simulatedLoading,
    simulatedError,
    setSimulatedLoading,
    setSimulatedError,
    resetDemoData,
  } = useAppData();

  const supabaseStatus = getSupabaseReadinessStatus();
  const isProd = import.meta.env.VITE_APP_ENV === 'production';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
          Configuración, Seguridad y Auditoría
        </h1>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Parámetros operativos de El Pañol Herramientas, control de roles RBAC, preparación Supabase y registro de auditoría
        </p>
      </div>

      {/* Active Architecture & Session */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Estado de arquitectura y sesión autenticada</CardTitle>
            <CardDescription>
              Proveedor activo: {appRepository.providerName}
            </CardDescription>
          </div>
          <StatusTag tone="navy">Rol: {user?.role ?? '—'}</StatusTag>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="font-semibold text-[#0F172A]">Usuario autenticado</p>
            <p className="mt-1 text-[#0F172A]">{user?.fullName}</p>
            <p className="font-mono text-[11px] text-[#64748B]">{user?.email}</p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="font-semibold text-[#0F172A]">Localización Perú</p>
            <p className="mt-1 text-[#64748B]">
              Moneda PEN (S/), IGV 18%, formato de fechas dd/mm/aaaa y zona horaria America/Lima.
            </p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="font-semibold text-[#0F172A]">Integridad y seguridad</p>
            <p className="mt-1 text-[#64748B]">
              Operaciones críticas validadas en servidor/RPC con atomicidad, bloqueo de concurrencia e idempotencia.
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
                Migraciones versionadas en supabase/migrations/ y políticas RLS por rol y tenant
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
                <p className="text-[#64748B]">Variables públicas configuradas</p>
                <p className="mt-1 font-mono text-[11px] text-[#0F172A]">
                  VITE_SUPABASE_URL: {supabaseStatus.urlConfigured ? 'Definida' : 'Pendiente'}
                </p>
                <p className="font-mono text-[11px] text-[#0F172A]">
                  VITE_SUPABASE_PUBLISHABLE_KEY: {supabaseStatus.publicKeyConfigured ? 'Definida' : 'Pendiente'}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 font-medium text-[#0F172A]">
                Tablas protegidas con Row Level Security (RLS):
              </p>
              <p className="font-mono text-[11px] leading-relaxed text-[#64748B]">
                {supabaseStatus.rlsRequiredTables.join(' · ')}
              </p>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] text-[#64748B]">
              <ShieldCheck className="mr-1.5 inline h-3.5 w-3.5 text-[#14283F]" />
              Nunca se expone <span className="font-mono">service_role</span> en el frontend; las políticas RLS leen únicamente{' '}
              <span className="font-mono">app_metadata</span> y <span className="font-mono">profiles</span> protegidos.
            </div>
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

          {!isProd && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Controles de demostración y estados UX</CardTitle>
                  <CardDescription>
                    Disponibles solo en entorno no productivo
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

                {user?.role === 'admin' && (
                  <div className="pt-1">
                    <Button variant="outline" size="sm" onClick={() => void resetDemoData()} className="w-full">
                      <RefreshCw className="h-3.5 w-3.5" />
                      Restablecer datos ficticios iniciales
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Audit Logs (visible to admin) */}
      {user?.role === 'admin' && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Registro de auditoría del sistema ({dataset.auditLogs.length})</CardTitle>
              <CardDescription>Trazabilidad de acciones críticas ejecutadas en el motor transaccional</CardDescription>
            </div>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[#64748B]">
                  <th className="px-4 py-2.5 font-medium">Fecha/Hora</th>
                  <th className="px-4 py-2.5 font-medium">Acción</th>
                  <th className="px-4 py-2.5 font-medium">Entidad</th>
                  <th className="px-4 py-2.5 font-medium">Actor</th>
                  <th className="px-4 py-2.5 font-medium">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.auditLogs.slice(0, 15).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2 font-mono text-[11px] text-[#64748B] whitespace-nowrap tabular-nums">
                      {formatDateTimePE(log.createdAt)}
                    </td>
                    <td className="px-4 py-2 font-mono font-medium text-[#14283F] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px] text-[#0F172A] whitespace-nowrap">
                      {log.entityType}:{log.entityId}
                    </td>
                    <td className="px-4 py-2 text-[#64748B] whitespace-nowrap">
                      {log.actorEmail ?? log.actorRole}
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px] text-[#64748B]">
                      {JSON.stringify(log.metadata)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
