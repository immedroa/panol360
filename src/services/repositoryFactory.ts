import { ApiRepository } from './apiRepository';
import type { AppRepository } from './repository';
import { getSupabasePublicConfig } from './supabaseClient';
import { SupabaseRepository } from './supabaseRepository';

export function createAppRepository(): AppRepository {
  const mode = String(import.meta.env.VITE_DATA_PROVIDER ?? '').trim().toLowerCase();
  const hasSupabaseCfg = getSupabasePublicConfig() !== null;

  if (mode === 'supabase' || (mode !== 'api' && hasSupabaseCfg)) {
    return new SupabaseRepository();
  }
  return new ApiRepository();
}

export const appRepository: AppRepository = createAppRepository();
