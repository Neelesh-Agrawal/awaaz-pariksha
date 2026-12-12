// Picks where data lives: Supabase when it is configured, otherwise this device only.
import { createLocalStore } from './local.js';
import { isDemo } from '../demoMode.js';

let storePromise = null;

export function getStore() {
  if (!storePromise) {
    const url = import.meta.env?.VITE_SUPABASE_URL;
    const key = import.meta.env?.VITE_SUPABASE_ANON_KEY;
    storePromise = url && key && !isDemo()
      ? import('./supabase.js').then((m) => m.createSupabaseStore(url, key))
      : Promise.resolve(createLocalStore());
  }
  return storePromise;
}
