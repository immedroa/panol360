import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { LoginScreen } from './components/auth/LoginScreen';
import { BackofficeLayout } from './components/layout/BackofficeLayout';
import { Button } from './components/ui/button';
import { LoadingState } from './components/ui/states';
import { AppDataProvider, useAppData } from './context/AppDataContext';
import { B2BPortalPage } from './pages/B2BPortalPage';
import { ClientsPage } from './pages/ClientsPage';
import { CrmPage } from './pages/CrmPage';
import { DashboardPage } from './pages/DashboardPage';
import { ImportsPage } from './pages/ImportsPage';
import { InventoryPage } from './pages/InventoryPage';
import { OrdersPage } from './pages/OrdersPage';
import { QuotesPage } from './pages/QuotesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

function UnauthorizedBackofficeView() {
  const { user, navigate, logout } = useAppData();
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
      <div
        role="alert"
        className="max-w-md w-full rounded-lg border border-red-200 bg-white p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 text-[#DC2626]">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <h1 className="text-base font-semibold text-[#0F172A]">Acceso no autorizado</h1>
        </div>
        <p className="text-xs leading-relaxed text-[#64748B]">
          Tu cuenta (<strong className="text-[#0F172A]">{user?.email}</strong>, rol{' '}
          <span className="font-mono">{user?.role}</span>) pertenece al Portal B2B de clientes y no
          tiene permisos para acceder al Backoffice empresarial.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button variant="primary" size="sm" onClick={() => navigate('portal-b2b')}>
            Ir al Portal B2B
          </Button>
          <Button variant="outline" size="sm" onClick={() => void logout()}>
            Cerrar sesión
          </Button>
        </div>
      </div>
    </div>
  );
}

function AppShell() {
  const { user, authLoading, activeRoute } = useAppData();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-lg">
          <LoadingState rows={3} label="Verificando sesión autenticada..." />
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  if (user.role === 'cliente_b2b') {
    if (activeRoute !== 'portal-b2b') {
      return <UnauthorizedBackofficeView />;
    }
    return <B2BPortalPage />;
  }

  if (activeRoute === 'portal-b2b') {
    return <B2BPortalPage />;
  }

  return (
    <BackofficeLayout>
      {activeRoute === 'dashboard' && <DashboardPage />}
      {activeRoute === 'inventario' && <InventoryPage />}
      {activeRoute === 'clientes' && <ClientsPage />}
      {activeRoute === 'crm' && <CrmPage />}
      {activeRoute === 'cotizaciones' && <QuotesPage />}
      {activeRoute === 'pedidos' && <OrdersPage />}
      {activeRoute === 'importaciones' && <ImportsPage />}
      {activeRoute === 'reportes' && <ReportsPage />}
      {activeRoute === 'configuracion' && <SettingsPage />}
    </BackofficeLayout>
  );
}

export default function App() {
  return (
    <AppDataProvider>
      <AppShell />
    </AppDataProvider>
  );
}
