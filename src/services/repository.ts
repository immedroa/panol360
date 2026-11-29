import type { AppDataset } from '../types/domain';
import { createInitialSeedDataset } from './mockSeedData';

const STORAGE_KEY = 'el_panol_360_demo_dataset_v2';

export interface DataRepository {
  readonly providerName: string;
  loadDataset(): Promise<AppDataset>;
  saveDataset(dataset: AppDataset): Promise<void>;
  resetDataset(): Promise<AppDataset>;
}

/**
 * Repositorio centralizado de demostración con persistencia local ligera.
 * Diseñado bajo contrato DataRepository para sustituirse progresivamente
 * por un adaptador SupabaseRepository (PostgreSQL + Auth + RLS) sin modificar la interfaz.
 */
class LocalDemoRepository implements DataRepository {
  readonly providerName = 'Repositorio Local de Demostración (Listo para Supabase)';

  async loadDataset(): Promise<AppDataset> {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppDataset;
        if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.orders)) {
          return parsed;
        }
      }
    } catch {
      // Fallback silencioso a seed determinista si storage no está disponible
    }
    const seed = createInitialSeedDataset();
    await this.saveDataset(seed);
    return seed;
  }

  async saveDataset(dataset: AppDataset): Promise<void> {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dataset));
    } catch {
      // Ignorar cuota de storage en modo privado
    }
  }

  async resetDataset(): Promise<AppDataset> {
    const seed = createInitialSeedDataset();
    await this.saveDataset(seed);
    return seed;
  }
}

export const appRepository: DataRepository = new LocalDemoRepository();
