import { getSupabasePublicConfig } from './supabaseClient';

export interface SupabaseReadinessStatus {
  configured: boolean;
  providerMode: 'Motor Transaccional Local (Express + SQLite)' | 'Supabase PostgreSQL (Activo)';
  urlConfigured: boolean;
  publicKeyConfigured: boolean;
  rlsRequiredTables: string[];
}

export function getSupabaseReadinessStatus(): SupabaseReadinessStatus {
  const cfg = getSupabasePublicConfig();
  const urlConfigured = Boolean(String(import.meta.env.VITE_SUPABASE_URL ?? '').trim());
  const publicKeyConfigured = Boolean(
    String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()
  );
  const configured = cfg !== null;

  return {
    configured,
    providerMode: configured
      ? 'Supabase PostgreSQL (Activo)'
      : 'Motor Transaccional Local (Express + SQLite)',
    urlConfigured,
    publicKeyConfigured,
    rlsRequiredTables: [
      'clients',
      'profiles',
      'products',
      'crm_opportunities',
      'quotes',
      'quote_items',
      'orders',
      'order_items',
      'order_timeline_events',
      'inventory_movements',
      'import_shipments',
      'audit_logs',
      'notifications',
    ],
  };
}
