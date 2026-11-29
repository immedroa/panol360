import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { StatusTag, type StatusTone } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { FieldLabel, Input, Select, Textarea } from '../components/ui/input';
import { ErrorState, LoadingState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import { canManageCrm } from '../domain/permissions';
import { formatDatePE, formatPEN } from '../lib/utils';
import type { CrmOpportunity, CrmStage } from '../types/domain';

const CRM_STAGES: CrmStage[] = [
  'Nuevo',
  'Contactado',
  'Cotizado',
  'Negociación',
  'Ganado',
  'Perdido',
];

const STAGE_TONES: Record<CrmStage, StatusTone> = {
  Nuevo: 'neutral',
  Contactado: 'info',
  Cotizado: 'navy',
  Negociación: 'warning',
  Ganado: 'success',
  Perdido: 'error',
};

export function CrmPage() {
  const {
    user,
    dataset,
    isLoading,
    errorMessage,
    retryLoad,
    moveOpportunityStage,
    addOpportunity,
    navigate,
  } = useAppData();
  const allowCrmWrite = canManageCrm(user?.role);

  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  // Form
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState(dataset.clients[0]?.id ?? '');
  const [stage, setStage] = useState<CrmStage>('Nuevo');
  const [estimatedValuePEN, setEstimatedValuePEN] = useState('35000');
  const [expectedCloseDate, setExpectedCloseDate] = useState('2026-12-20');
  const [source, setSource] = useState<CrmOpportunity['source']>('Ejecutivo Comercial');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const clientMap = useMemo(
    () => new Map(dataset.clients.map((c) => [c.id, c])),
    [dataset.clients]
  );

  const filteredOpps = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return dataset.opportunities;
    return dataset.opportunities.filter((op) => {
      const client = clientMap.get(op.clientId);
      return (
        op.title.toLowerCase().includes(q) ||
        op.code.toLowerCase().includes(q) ||
        (client?.tradeName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [clientMap, dataset.opportunities, query]);

  const pipelineStats = useMemo(() => {
    const active = dataset.opportunities.filter((o) => o.stage !== 'Ganado' && o.stage !== 'Perdido');
    const won = dataset.opportunities.filter((o) => o.stage === 'Ganado');
    const closed = dataset.opportunities.filter((o) => o.stage === 'Ganado' || o.stage === 'Perdido');
    const activeValue = active.reduce((acc, o) => acc + o.estimatedValuePEN, 0);
    const weightedValue = active.reduce((acc, o) => acc + o.estimatedValuePEN * (o.probability / 100), 0);
    const winRate = closed.length > 0 ? (won.length / closed.length) * 100 : 0;
    return { activeCount: active.length, activeValue, weightedValue, winRate };
  }, [dataset.opportunities]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(estimatedValuePEN);
    if (!title.trim() || !clientId) {
      setFormError('Ingresa un título de oportunidad y selecciona un cliente B2B.');
      return;
    }
    if (!Number.isFinite(val) || val <= 0) {
      setFormError('Ingresa un valor estimado en PEN mayor a 0.');
      return;
    }
    setFormBusy(true);
    setFormError(null);
    try {
      await addOpportunity({
        title: title.trim(),
        clientId,
        stage,
        estimatedValuePEN: val,
        probability: stage === 'Ganado' ? 100 : stage === 'Perdido' ? 0 : 40,
        ownerName: 'Ejecutivo B2B Lima',
        expectedCloseDate,
        source,
        notes: notes.trim() || 'Seguimiento comercial registrado en el pipeline.',
      });
      setTitle('');
      setNotes('');
      setCreateOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo crear la oportunidad.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleMoveStage = async (opportunityId: string, nextStage: CrmStage) => {
    setActionError(null);
    try {
      await moveOpportunityStage(opportunityId, nextStage);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo mover la etapa CRM.');
    }
  };

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={() => void retryLoad()} />;
  }
  if (isLoading) {
    return <LoadingState rows={5} label="Cargando pipeline CRM..." />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            CRM · Pipeline Comercial Kanban
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Seguimiento de oportunidades B2B desde prospección hasta cierre comercial
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar oportunidad..."
              aria-label="Filtrar oportunidades CRM"
              className="h-8 pl-8 text-xs"
            />
          </div>
          {allowCrmWrite ? (
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Nueva oportunidad
            </Button>
          ) : (
            <StatusTag tone="neutral">Solo lectura · Comercial / Admin</StatusTag>
          )}
        </div>
      </div>

      {actionError && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-[#DC2626]">
          {actionError}
        </div>
      )}

      {/* Pipeline KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">Pipeline activo ({pipelineStats.activeCount} oportunidades)</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {formatPEN(pipelineStats.activeValue, 0)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">Proyección ponderada por probabilidad</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#14283F] tabular-nums">
              {formatPEN(pipelineStats.weightedValue, 0)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">Tasa de cierre sobre cerradas</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#16A34A] tabular-nums">
              {pipelineStats.winRate.toFixed(1)}%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Kanban Board (6 exact stages) */}
      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[1140px] grid-cols-6 gap-3">
          {CRM_STAGES.map((stageName) => {
            const stageItems = filteredOpps.filter((op) => op.stage === stageName);
            const stageSum = stageItems.reduce((acc, o) => acc + o.estimatedValuePEN, 0);

            return (
              <section
                key={stageName}
                aria-label={`Etapa ${stageName}`}
                className="flex flex-col rounded-lg border border-slate-200 bg-slate-50/80"
              >
                <div className="border-b border-slate-200 bg-white px-3 py-2.5 rounded-t-lg">
                  <div className="flex items-center justify-between gap-2">
                    <StatusTag tone={STAGE_TONES[stageName]}>{stageName}</StatusTag>
                    <span className="font-mono text-xs font-medium text-[#64748B] tabular-nums">
                      {stageItems.length}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                    {formatPEN(stageSum, 0)}
                  </p>
                </div>

                <div className="flex-1 space-y-2.5 p-2.5">
                  {stageItems.length === 0 ? (
                    <div className="rounded border border-dashed border-slate-200 px-3 py-6 text-center text-[11px] text-[#64748B]">
                      Sin oportunidades
                    </div>
                  ) : (
                    stageItems.map((op) => {
                      const client = clientMap.get(op.clientId);
                      return (
                        <article
                          key={op.id}
                          className="rounded-md border border-slate-200 bg-white p-3 transition-colors hover:border-slate-300"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                            <span className="font-mono">{op.code}</span>
                            <span className="font-mono tabular-nums">{op.probability}%</span>
                          </div>
                          <h3 className="mt-1.5 text-xs font-semibold leading-snug text-[#0F172A]">
                            {op.title}
                          </h3>
                          <button
                            type="button"
                            onClick={() => navigate('clientes', { clientId: op.clientId })}
                            className="mt-1 block truncate text-[11px] font-medium text-[#14283F] hover:underline"
                          >
                            {client?.tradeName ?? 'Cliente B2B'}
                          </button>

                          <div className="mt-2.5 space-y-0.5 border-t border-slate-100 pt-2">
                            <p className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                              {formatPEN(op.estimatedValuePEN, 0)}
                            </p>
                            <p className="text-[11px] text-[#64748B] tabular-nums">
                              Cierre {formatDatePE(op.expectedCloseDate)}
                            </p>
                          </div>

                          <div className="mt-2.5">
                            <label htmlFor={`stage-${op.id}`} className="sr-only">
                              Cambiar etapa de {op.code}
                            </label>
                            <Select
                              id={`stage-${op.id}`}
                              value={op.stage}
                              disabled={!allowCrmWrite}
                              title={
                                allowCrmWrite
                                  ? 'Cambiar etapa comercial'
                                  : 'Solo Administración o Comercial pueden mover etapas CRM'
                              }
                              onChange={(e) => void handleMoveStage(op.id, e.target.value as CrmStage)}
                              className="h-7 px-2 text-[11px]"
                            >
                              {CRM_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </Select>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {/* Create Opportunity Modal */}
      <Dialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setFormError(null);
        }}
        title="Nueva oportunidad comercial"
        description="Registra una oportunidad B2B vinculada a una empresa del directorio."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div>
            <FieldLabel htmlFor="opp-title" required>
              Título de oportunidad
            </FieldLabel>
            <Input
              id="opp-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Suministro de compresores y herramientas de torque"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="opp-client" required>
                Cliente B2B
              </FieldLabel>
              <Select id="opp-client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                {dataset.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.tradeName} (RUC {c.ruc})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="opp-stage">Etapa inicial</FieldLabel>
              <Select id="opp-stage" value={stage} onChange={(e) => setStage(e.target.value as CrmStage)}>
                {CRM_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="opp-value" required>
                Valor estimado (PEN)
              </FieldLabel>
              <Input
                id="opp-value"
                type="number"
                min="100"
                step="100"
                value={estimatedValuePEN}
                onChange={(e) => setEstimatedValuePEN(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="opp-close">Cierre estimado</FieldLabel>
              <Input
                id="opp-close"
                type="date"
                value={expectedCloseDate}
                onChange={(e) => setExpectedCloseDate(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="opp-source">Origen</FieldLabel>
              <Select
                id="opp-source"
                value={source}
                onChange={(e) => setSource(e.target.value as CrmOpportunity['source'])}
              >
                <option value="Ejecutivo Comercial">Ejecutivo Comercial</option>
                <option value="Portal B2B">Portal B2B</option>
                <option value="Licitación Privada">Licitación Privada</option>
                <option value="Referido Industrial">Referido Industrial</option>
              </Select>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="opp-notes">Notas comerciales</FieldLabel>
            <Textarea
              id="opp-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Requerimientos técnicos, plazos o condiciones clave."
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={formBusy}>
              {formBusy ? 'Guardando...' : 'Crear oportunidad'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
