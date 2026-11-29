import { supabase } from './supabase';

export type DerivAccount = { account_id: string; account_type?: string; currency?: string; status?: string; [key: string]: unknown };

const FUNCTION = 'deriv-oauth'; // Edge Function name (it now handles API-token connections; name kept for the deployed slug).

async function readFunctionError(error: unknown, fallback: string): Promise<string> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context instanceof Response) {
    try { const body = await context.clone().json(); if (typeof body?.error === 'string') return body.error; } catch { /* fall through */ }
  }
  const message = (error as { message?: string } | null)?.message;
  return message && !/non-2xx/i.test(message) ? message : fallback;
}

async function call<T>(body: Record<string, unknown>, fallback: string): Promise<T> {
  if (!supabase) throw new Error('KAVEX authentication is not configured.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to KAVEX before connecting Deriv.');
  const { data, error } = await supabase.functions.invoke(FUNCTION, { body });
  if (error) throw new Error(await readFunctionError(error, fallback));
  return data as T;
}

const toAccounts = (data: { accounts?: unknown } | null) => Array.isArray(data?.accounts) ? data!.accounts as DerivAccount[] : [];

/** Validates a Deriv API token (PAT) server-side, stores it encrypted and returns the accounts it can access. The token is never kept in the browser. */
export async function connectDerivToken(token: string): Promise<DerivAccount[]> {
  return toAccounts(await call<{ accounts?: unknown }>({ action: 'connect_token', token: token.trim() }, 'Could not verify that Deriv token.'));
}
/** Re-lists accounts for a token connected earlier (so a page refresh does not force re-pasting). */
export async function listDerivAccounts(): Promise<DerivAccount[]> {
  return toAccounts(await call<{ accounts?: unknown }>({ action: 'accounts' }, 'Could not load Deriv accounts.'));
}
export async function createDerivDemoAccount(): Promise<DerivAccount[]> {
  return toAccounts(await call<{ accounts?: unknown }>({ action: 'create_demo' }, 'Could not create a Deriv demo account.'));
}
export async function getDerivOtp(accountId: string): Promise<string> {
  const data = await call<{ url?: unknown }>({ action: 'otp', account_id: accountId }, 'Could not start the Deriv WebSocket session.');
  if (typeof data?.url !== 'string' || !data.url.startsWith('wss://')) throw new Error('Deriv returned an invalid WebSocket URL.');
  return data.url;
}
export async function disconnectDeriv(): Promise<void> {
  await call({ action: 'disconnect' }, 'Could not disconnect the Deriv session.');
}

/** Deriv reports account_type "demo" | "real"; demo IDs look like DOT9000… and legacy virtual IDs like VRTC…. Unknown => treated as REAL (safer). */
export const isVirtualAccount = (account: Pick<DerivAccount, 'account_id' | 'account_type'> | null | undefined): boolean =>
  !!account && (/demo|virtual/i.test(account.account_type ?? '') || /^(VRTC|VR|DOT)/i.test(account.account_id));
