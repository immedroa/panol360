import React from 'react';
import { BackofficeLayout } from './components/layout/BackofficeLayout';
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

function AppShell() {
  const { activeRoute } = useAppData();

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
