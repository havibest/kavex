import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** Only the public anon/publishable key belongs in a browser bundle; never use a service-role key here. */
export const supabase = url && publishableKey ? createClient(url, publishableKey) : null;
export const supabaseConfigured = Boolean(supabase);
export const dataMode = supabaseConfigured ? 'Supabase connected' : 'Not configured';
