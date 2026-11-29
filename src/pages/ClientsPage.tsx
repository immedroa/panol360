import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Eye, Plus, Search } from 'lucide-react';
import { StatusTag, type StatusTone } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { FieldLabel, Input, Select } from '../components/ui/input';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import { calculateQuoteTotals, validateRucPeru } from '../domain/calculations';
import { canManageClients } from '../domain/permissions';
import { formatDatePE, formatPEN } from '../lib/utils';
import type { ClientCompany, ClientSector } from '../types/domain';

const SECTORS: ClientSector[] = ['Minería', 'Construcción', 'Metalmecánica', 'Energía', 'Agroindustria'];

const CLIENT_STATUS_TONES: Record<ClientCompany['status'], StatusTone> = {
  Activo: 'success',
  'En revisión': 'warning',
  Inactivo: 'neutral',
};

export function ClientsPage() {
  const { user, dataset, isLoading, errorMessage, retryLoad, addClient, selectedClientId, navigate } = useAppData();
  const allowClientWrite = canManageClients(user?.role);

  const [query, setQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState<string>('Todos');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [activeClient, setActiveClient] = useState<ClientCompany | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // New client form
  const [ruc, setRuc] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [sector, setSector] = useState<ClientSector>('Construcción');
  const [city, setCity] = useState('Lima');
  const [address, setAddress] = useState('');
  const [creditLimitPEN, setCreditLimitPEN] = useState('100000');
  const [paymentTerms, setPaymentTerms] = useState('Crédito 30 días');
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);

  useEffect(() => {
    if (selectedClientId) {
      const found = dataset.clients.find((c) => c.id === selectedClientId);
      if (found) setActiveClient(found);
    }
  }, [dataset.clients, selectedClientId]);

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.clients.filter((c) => {
      if (sectorFilter !== 'Todos' && c.sector !== sectorFilter) return false;
      if (statusFilter !== 'Todos' && c.status !== statusFilter) return false;
      if (
        q &&
        !c.ruc.includes(q) &&
        !c.businessName.toLowerCase().includes(q) &&
        !c.tradeName.toLowerCase().includes(q) &&
        !c.city.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [dataset.clients, query, sectorFilter, statusFilter]);

  const clientStatsMap = useMemo(() => {
    const map = new Map<string, { ordersCount: number; billedPEN: number; quotesCount: number }>();
    for (const c of dataset.clients) {
      const orders = dataset.orders.filter((o) => o.clientId === c.id && o.status !== 'Cancelado');
      const quotes = dataset.quotes.filter((q) => q.clientId === c.id);
      map.set(c.id, {
        ordersCount: orders.length,
        billedPEN: orders.reduce((acc, o) => acc + o.totalPEN, 0),
        quotesCount: quotes.length,
      });
    }
    return map;
  }, [dataset.clients, dataset.orders, dataset.quotes]);

  const activeClientHistory = useMemo(() => {
    if (!activeClient) return null;
    return {
      orders: dataset.orders.filter((o) => o.clientId === activeClient.id),
      quotes: dataset.quotes.filter((q) => q.clientId === activeClient.id),
      opportunities: dataset.opportunities.filter((op) => op.clientId === activeClient.id),
    };
  }, [activeClient, dataset.opportunities, dataset.orders, dataset.quotes]);

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRuc = ruc.trim();
    if (!validateRucPeru(cleanRuc)) {
      setFormError('Ingresa un RUC peruano válido de 11 dígitos (ej. inicia con 20 o 10).');
      return;
    }
    if (!businessName.trim() || !address.trim()) {
      setFormError('Completa la razón social y dirección fiscal.');
      return;
    }

    setFormBusy(true);
    setFormError(null);
    try {
      await addClient({
        ruc: cleanRuc,
        businessName: businessName.trim(),
        tradeName: tradeName.trim() || businessName.trim(),
        sector,
        city: city.trim() || 'Lima',
        address: address.trim(),
        contactName: 'Área de Compras (Demo)',
        contactRole: 'Contacto Comercial B2B',
        contactEmail: `compras.demo@${cleanRuc}.example`,
        contactPhone: '(01) 555-0100',
        creditLimitPEN: Math.max(0, Number(creditLimitPEN) || 0),
        paymentTerms,
        status: 'Activo',
      });

      setRuc('');
      setBusinessName('');
      setTradeName('');
      setAddress('');
      setCreateOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo registrar la empresa.');
    } finally {
      setFormBusy(false);
    }
  };

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={() => void retryLoad()} />;
  }
  if (isLoading) {
    return <LoadingState rows={6} label="Cargando directorio de clientes..." />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Directorio de Clientes B2B
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Cuentas empresariales industriales, condiciones de crédito e historial comercial integrado
          </p>
        </div>
        {allowClientWrite ? (
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Nuevo cliente
          </Button>
        ) : (
          <StatusTag tone="neutral">Solo lectura · Comercial / Admin</StatusTag>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por RUC, razón social o ciudad..."
                aria-label="Buscar clientes"
                className="pl-9"
              />
            </div>
            <div className="md:col-span-3">
              <Select
                aria-label="Filtrar por sector industrial"
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
              >
                <option value="Todos">Todos los sectores</option>
                {SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-3">
              <Select
                aria-label="Filtrar por estado del cliente"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="Todos">Todo estado</option>
                <option value="Activo">Activo</option>
                <option value="En revisión">En revisión</option>
                <option value="Inactivo">Inactivo</option>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {filteredClients.length === 0 ? (
        <EmptyState
          title="No se encontraron empresas clientes"
          description="Ajusta la búsqueda o limpia los filtros para consultar todo el directorio corporativo."
          actionLabel="Limpiar filtros"
          onAction={() => {
            setQuery('');
            setSectorFilter('Todos');
            setStatusFilter('Todos');
          }}
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[#64748B]">
                  <th className="px-4 py-3 font-medium">RUC</th>
                  <th className="px-4 py-3 font-medium">Empresa</th>
                  <th className="px-4 py-3 font-medium">Sector · Ciudad</th>
                  <th className="px-4 py-3 text-right font-medium">Línea crédito</th>
                  <th className="px-4 py-3 text-right font-medium">Facturación (Demo)</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 text-right font-medium">Ficha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClients.map((client) => {
                  const stats = clientStatsMap.get(client.id);
                  return (
                    <tr key={client.id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-medium text-[#14283F] tabular-nums whitespace-nowrap">
                        {client.ruc}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#0F172A]">{client.businessName}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {client.contactName} · {client.paymentTerms}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">
                        {client.sector} · {client.city}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F172A]">
                        {formatPEN(client.creditLimitPEN, 0)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-[#0F172A]">
                        {formatPEN(stats?.billedPEN ?? 0, 0)}
                        <span className="block text-[11px] font-normal text-[#64748B]">
                          {stats?.ordersCount ?? 0} pedido(s)
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag tone={CLIENT_STATUS_TONES[client.status]}>{client.status}</StatusTag>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setActiveClient(client)}
                          aria-label={`Abrir ficha de ${client.tradeName}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ficha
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

      {/* Client Profile Drawer */}
      <Dialog
        open={Boolean(activeClient)}
        onClose={() => setActiveClient(null)}
        variant="drawer"
        size="lg"
        title={activeClient ? activeClient.businessName : 'Ficha de cliente'}
        description={
          activeClient ? `RUC ${activeClient.ruc} · ${activeClient.sector} · ${activeClient.city}` : undefined
        }
      >
        {activeClient && activeClientHistory && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[#64748B]">Dirección comercial</p>
                <p className="mt-0.5 font-medium text-[#0F172A]">{activeClient.address}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Contacto institucional (ficticio)</p>
                <p className="mt-0.5 font-medium text-[#0F172A]">
                  {activeClient.contactName} · {activeClient.contactRole}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {activeClient.contactEmail} · {activeClient.contactPhone}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Línea de crédito comercial</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                  {formatPEN(activeClient.creditLimitPEN)}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Condición de pago / Registro</p>
                <p className="mt-0.5 font-medium text-[#0F172A]">
                  {activeClient.paymentTerms} · Desde {formatDatePE(activeClient.createdAt)}
                </p>
              </div>
            </div>

            {/* Commercial History: Quotes */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#0F172A]">
                  Cotizaciones asociadas ({activeClientHistory.quotes.length})
                </h3>
                <Button variant="ghost" size="sm" onClick={() => navigate('cotizaciones')}>
                  Ir a Cotizaciones
                </Button>
              </div>
              {activeClientHistory.quotes.length === 0 ? (
                <p className="rounded-md border border-slate-100 p-3 text-xs text-[#64748B]">
                  Sin cotizaciones registradas para este cliente.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                  {activeClientHistory.quotes.map((q) => {
                    const totals = calculateQuoteTotals(q.items, q.globalDiscountPercent, q.taxRate);
                    return (
                      <div key={q.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                        <div>
                          <span className="font-mono font-medium text-[#14283F]">{q.code}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="text-[#64748B]">{formatDatePE(q.createdAt)}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <StatusTag tone={q.status === 'Aceptada' ? 'success' : 'neutral'}>
                            {q.status}
                          </StatusTag>
                          <span className="font-mono font-medium tabular-nums text-[#0F172A]">
                            {formatPEN(totals.totalPEN)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Commercial History: Orders */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#0F172A]">
                  Historial de pedidos ({activeClientHistory.orders.length})
                </h3>
              </div>
              {activeClientHistory.orders.length === 0 ? (
                <p className="rounded-md border border-slate-100 p-3 text-xs text-[#64748B]">
                  Sin pedidos registrados todavía.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                  {activeClientHistory.orders.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setActiveClient(null);
                        navigate('pedidos', { orderId: o.id });
                      }}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs hover:bg-slate-50"
                    >
                      <div>
                        <span className="font-mono font-medium text-[#14283F]">{o.code}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="text-[#64748B]">Prometida {formatDatePE(o.promisedDate)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusTag tone={o.status === 'Entregado' ? 'success' : 'info'}>
                          {o.status}
                        </StatusTag>
                        <span className="font-mono font-medium tabular-nums text-[#0F172A]">
                          {formatPEN(o.totalPEN)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* CRM Opportunities */}
            <div>
              <h3 className="mb-2 text-xs font-semibold text-[#0F172A]">
                Oportunidades CRM ({activeClientHistory.opportunities.length})
              </h3>
              {activeClientHistory.opportunities.length === 0 ? (
                <p className="rounded-md border border-slate-100 p-3 text-xs text-[#64748B]">
                  Sin oportunidades activas en el pipeline.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                  {activeClientHistory.opportunities.map((op) => (
                    <div key={op.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                      <div className="min-w-0 pr-3">
                        <p className="truncate font-medium text-[#0F172A]">{op.title}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {op.code} · {op.ownerName}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <StatusTag tone="navy">{op.stage}</StatusTag>
                        <span className="font-mono font-medium tabular-nums">
                          {formatPEN(op.estimatedValuePEN, 0)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Dialog>

      {/* New Client Modal */}
      <Dialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setFormError(null);
        }}
        title="Registrar empresa cliente B2B"
        description="Utiliza únicamente datos corporativos ficticios de demostración."
      >
        <form onSubmit={handleCreateClient} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="cli-ruc" required>
                RUC (11 dígitos)
              </FieldLabel>
              <Input
                id="cli-ruc"
                value={ruc}
                onChange={(e) => setRuc(e.target.value)}
                placeholder="20609988771"
                maxLength={11}
              />
            </div>
            <div>
              <FieldLabel htmlFor="cli-sector">Sector industrial</FieldLabel>
              <Select
                id="cli-sector"
                value={sector}
                onChange={(e) => setSector(e.target.value as ClientSector)}
              >
                {SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="cli-bname" required>
              Razón social
            </FieldLabel>
            <Input
              id="cli-bname"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Ej. Servicios Industriales Sierra Sur S.A.C."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="cli-tname">Nombre comercial</FieldLabel>
              <Input
                id="cli-tname"
                value={tradeName}
                onChange={(e) => setTradeName(e.target.value)}
                placeholder="Ej. Sierra Sur Industrial"
              />
            </div>
            <div>
              <FieldLabel htmlFor="cli-city">Ciudad</FieldLabel>
              <Input id="cli-city" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="cli-addr" required>
              Dirección de entrega / fiscal
            </FieldLabel>
            <Input
              id="cli-addr"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Av. Industrial 1200, Lima"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="cli-credit">Línea de crédito (PEN)</FieldLabel>
              <Input
                id="cli-credit"
                type="number"
                min="0"
                step="1000"
                value={creditLimitPEN}
                onChange={(e) => setCreditLimitPEN(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="cli-terms">Condición comercial</FieldLabel>
              <Select
                id="cli-terms"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
              >
                <option value="Contado comercial">Contado comercial</option>
                <option value="Crédito 15 días">Crédito 15 días</option>
                <option value="Crédito 30 días">Crédito 30 días</option>
                <option value="Crédito 45 días">Crédito 45 días</option>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={formBusy}>
              <Building2 className="h-3.5 w-3.5" />
              {formBusy ? 'Guardando...' : 'Guardar cliente'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
