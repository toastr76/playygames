/* Supabase-Client für den Online-Modus.
   Ohne VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY ist supabase null: Die App läuft dann nur im Lokal-Modus,
   die Online-Auswahl zeigt einen Hinweis statt eines Fehlers. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

function makeClient(): SupabaseClient | null {
  if (!url || !anonKey) return null;
  try {
    return createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 20 } },
    });
  } catch (e) {
    console.warn('Supabase konnte nicht initialisiert werden, Online-Modus ist aus.', e);
    return null;
  }
}

export const supabase: SupabaseClient | null = makeClient();
export const isOnlineConfigured: boolean = supabase !== null;
