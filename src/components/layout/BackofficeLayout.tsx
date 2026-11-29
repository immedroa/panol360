import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Building2,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileText,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  Ship,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { cn, formatPEN } from '../../lib/utils';
import type { AppRoute } from '../../types/domain';
import { Button } from '../ui/button';

interface NavItem {
  route: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const BACKOFFICE_NAV: NavItem[] = [
  { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { route: 'inventario', label: 'Inventario', icon: Package },
  { route: 'clientes', label: 'Clientes', icon: Building2 },
  { route: 'crm', label: 'CRM', icon: Kanban },
  { route: 'cotizaciones', label: 'Cotizaciones', icon: FileText },
  { route: 'pedidos', label: 'Pedidos', icon: ClipboardList },
  { route: 'importaciones', label: 'Importaciones', icon: Ship },
  { route: 'reportes', label: 'Reportes', icon: BarChart3 },
  { route: 'configuracion', label: 'Configuración', icon: Settings },
];

const ROUTE_TITLES: Record<AppRoute, string> = {
  dashboard: 'Dashboard Ejecutivo',
  inventario: 'Inventario',
  clientes: 'Clientes',
  crm: 'CRM Comercial',
  cotizaciones: 'Cotizaciones',
  pedidos: 'Pedidos',
  importaciones: 'Importaciones',
  reportes: 'Reportes e Inteligencia Comercial',
  configuracion: 'Configuración',
  'portal-b2b': 'Portal B2B',
};

export function BackofficeLayout({ children }: { children: React.ReactNode }) {
  const {
    user,
    logout,
    activeRoute,
    navigate,
    dataset,
    unreadNotificationsCount,
    markAllNotificationsRead,
    toast,
    dismissToast,
  } = useAppData();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: { id: string; type: string; title: string; subtitle: string; route: AppRoute; entityId?: string }[] = [];

    for (const p of dataset.products) {
      if (p.sku.toLowerCase().includes(q) || p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q)) {
        results.push({
          id: p.id,
          type: 'Producto',
          title: `${p.sku} · ${p.name}`,
          subtitle: `${p.brand} · ${formatPEN(p.unitPricePEN)}`,
          route: 'inventario',
          entityId: p.id,
        });
      }
    }
    for (const c of dataset.clients) {
      if (c.businessName.toLowerCase().includes(q) || c.ruc.includes(q) || c.tradeName.toLowerCase().includes(q)) {
        results.push({
          id: c.id,
          type: 'Cliente',
          title: c.tradeName,
          subtitle: `RUC ${c.ruc} · ${c.sector}`,
          route: 'clientes',
          entityId: c.id,
        });
      }
    }
    for (const o of dataset.orders) {
      if (o.code.toLowerCase().includes(q)) {
        results.push({
          id: o.id,
          type: 'Pedido',
          title: o.code,
          subtitle: `${o.status} · ${formatPEN(o.totalPEN)}`,
          route: 'pedidos',
          entityId: o.id,
        });
      }
    }
    for (const qt of dataset.quotes) {
      if (qt.code.toLowerCase().includes(q)) {
        results.push({
          id: qt.id,
          type: 'Cotización',
          title: qt.code,
          subtitle: `${qt.status} · ${qt.source}`,
          route: 'cotizaciones',
        });
      }
    }
    return results.slice(0, 7);
  }, [dataset.clients, dataset.orders, dataset.products, dataset.quotes, globalQuery]);

  const handleNavClick = (route: AppRoute) => {
    navigate(route);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-[#14283F] text-white">
      {/* Brand Lockup */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] rounded"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#F97316] text-xs font-bold tracking-tight text-white">
            EP
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold tracking-tight text-white whitespace-nowrap">
              EL PAÑOL 360
            </span>
            <span className="block text-[11px] text-slate-300 whitespace-nowrap">
              El Pañol Herramientas
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar menú lateral"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Navegación principal del backoffice" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {BACKOFFICE_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNavClick(item.route)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]',
                isActive
                  ? 'bg-white/12 text-white'
                  : 'text-slate-300 hover:bg-white/6 hover:text-white'
              )}
            >
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0',
                  isActive ? 'text-[#F97316]' : 'text-slate-400'
                )}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Portal B2B Switch & Academic Prototype Notice */}
      <div className="border-t border-white/10 p-3 space-y-3">
        <button
          type="button"
          onClick={() => handleNavClick('portal-b2b')}
          className="flex w-full items-center justify-between rounded-md border border-white/15 bg-white/8 px-3 py-2.5 text-xs font-medium text-white transition-colors hover:bg-white/14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <ExternalLink className="h-3.5 w-3.5 text-[#F97316]" />
            Abrir Portal B2B Clientes
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
        </button>
        <div className="px-1 text-[11px] leading-relaxed text-slate-400">
          <p className="font-medium text-slate-300">Prototipo académico</p>
          <p>Datos ficticios · PEN · America/Lima</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Fixed Sidebar (248px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/50 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="h-full w-[248px] shadow-xl">{renderSidebarContent()}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-[248px]">
        {/* Top Header (64px) */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
          {/* Left: Mobile trigger + Breadcrumbs */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú de navegación"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav aria-label="Ruta de navegación" className="flex min-w-0 items-center gap-1.5 text-sm">
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="hidden text-[#64748B] hover:text-[#0F172A] sm:inline whitespace-nowrap"
              >
                EL PAÑOL 360
              </button>
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:inline" />
              <span className="truncate font-semibold text-[#0F172A]">
                {ROUTE_TITLES[activeRoute]}
              </span>
            </nav>
          </div>

          {/* Right: Global Search + Notifications + User Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Global Search */}
            <div className="relative hidden md:block w-64 lg:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={globalQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Buscar SKU, RUC, pedido o cotización..."
                aria-label="Búsqueda global en EL PAÑOL 360"
                className="h-9 w-full rounded-md border border-slate-200 bg-[#F8FAFC] pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#C2410C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20"
              />
              {searchOpen && globalQuery.trim().length >= 2 && (
                <div className="absolute right-0 mt-1.5 w-full rounded-md border border-slate-200 bg-white py-1 shadow-lg">
                  {searchResults.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-[#64748B]">
                      Sin coincidencias para "{globalQuery}".
                    </div>
                  ) : (
                    searchResults.map((res) => (
                      <button
                        key={`${res.type}-${res.id}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          navigate(res.route, {
                            productId: res.route === 'inventario' ? res.entityId : undefined,
                            clientId: res.route === 'clientes' ? res.entityId : undefined,
                            orderId: res.route === 'pedidos' ? res.entityId : undefined,
                          });
                          setGlobalQuery('');
                          setSearchOpen(false);
                        }}
                        className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[#0F172A]">{res.title}</p>
                          <p className="truncate text-[11px] text-[#64748B]">{res.subtitle}</p>
                        </div>
                        <span className="shrink-0 text-[11px] font-medium text-[#64748B]">
                          {res.type}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label={`Notificaciones (${unreadNotificationsCount} sin leer)`}
                aria-expanded={notificationsOpen}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]"
              >
                <Bell className="h-4 w-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded bg-[#C2410C] px-1 text-[10px] font-semibold text-white tabular-nums">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-200 bg-white shadow-lg">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                    <span className="text-xs font-semibold text-[#0F172A]">Notificaciones</span>
                    <button
                      type="button"
                      onClick={() => void markAllNotificationsRead()}
                      className="text-xs font-medium text-[#C2410C] hover:underline"
                    >
                      Marcar leídas
                    </button>
                  </div>
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {dataset.notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          navigate(n.targetRoute);
                          setNotificationsOpen(false);
                        }}
                        className={cn(
                          'block w-full px-4 py-3 text-left hover:bg-slate-50',
                          !n.read && 'bg-orange-50/40'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#0F172A]">{n.title}</span>
                          <span className="shrink-0 text-[11px] text-[#64748B]">{n.timeAgo}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#64748B]">{n.message}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotificationsOpen(false);
                }}
                aria-label="Perfil de usuario"
                aria-expanded={profileOpen}
                className="flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]"
              >
                <UserCircle2 className="h-5 w-5 text-[#14283F]" />
                <span className="hidden sm:block leading-tight">
                  <span className="block text-xs font-medium text-[#0F172A] whitespace-nowrap">
                    {user?.fullName ?? 'Dirección Operativa'}
                  </span>
                  <span className="block text-[11px] text-[#64748B] whitespace-nowrap">
                    Rol: {user?.role ?? 'admin'} · Backoffice
                  </span>
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
                  <div className="border-b border-slate-100 px-2.5 py-2">
                    <p className="text-xs font-semibold text-[#0F172A]">{user?.fullName}</p>
                    <p className="text-[11px] text-[#64748B]">{user?.email}</p>
                  </div>
                  <div className="mt-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('portal-b2b');
                      }}
                      className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-xs text-[#0F172A] hover:bg-slate-100"
                    >
                      <span>Cambiar a Portal B2B</span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('configuracion');
                      }}
                      className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-xs text-[#0F172A] hover:bg-slate-100"
                    >
                      <span>Configuración y Supabase</span>
                      <Settings className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        void logout();
                      }}
                      className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                    >
                      <span>Cerrar sesión</span>
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Academic Prototype Context Strip */}
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-1.5 text-xs text-[#64748B] lg:px-6 flex flex-wrap items-center justify-between gap-2">
          <span>
            Prototipo académico complementario a Odoo Enterprise · Repositorio local de demostración listo para Supabase PostgreSQL + RLS.
          </span>
          <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
            PEN (S/) · America/Lima
          </span>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:p-6">
          <div className="mx-auto max-w-[1400px]">{children}</div>
        </main>
      </div>

      {/* Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            'fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border px-4 py-3 text-xs font-medium text-white shadow-lg',
            toast.tone === 'error' ? 'border-red-400 bg-[#DC2626]' : 'border-slate-200 bg-[#14283F]'
          )}
        >
          <span>{toast.message}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={dismissToast}
            className="h-6 px-2 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            Cerrar
          </Button>
        </div>
      )}
    </div>
  );
}
