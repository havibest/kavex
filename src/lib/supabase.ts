import { createClient } from '@supabase/supabase-js';

import type { SupabaseClient } from '@supabase/supabase-js';

/** Only the public anon/publishable key belongs in a browser bundle; never use a service-role key here. */
export let supabase: SupabaseClient | null = null;
export let supabaseConfigured = false;
export let dataMode = 'Not configured';

export function initializeSupabase(url: string, publishableKey: string): void {
  const safeUrl = url.trim();
  const safeKey = publishableKey.trim();
  try {
    if (!safeUrl.startsWith('https://') || !safeKey) throw new Error('Missing public Supabase configuration.');
    new URL(safeUrl);
    supabase = createClient(safeUrl, safeKey);
  } catch {
    supabase = null;
  }
  supabaseConfigured = Boolean(supabase);
  dataMode = supabaseConfigured ? 'Supabase connected' : 'Not configured';
}
