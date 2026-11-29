import { supabase } from './supabase';

export type DerivAccount = { account_id: string; account_type?: string; currency?: string; status?: string; [key: string]: unknown };
export type DerivOAuthFlow = 'login' | 'signup';

const FUNCTION = 'deriv-oauth';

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

const toAccounts = (data: { accounts?: unknown } | null) => Array.isArray(data?.accounts) ? data.accounts as DerivAccount[] : [];

/** Starts a per-user OAuth Authorization Code + PKCE flow; the browser receives only the authorization URL. */
export async function beginDerivOAuth(flow: DerivOAuthFlow): Promise<string> {
  const data = await call<{ authorization_url?: unknown }>({ action: 'oauth_start', flow }, 'Could not start secure Deriv sign-in.');
  if (typeof data?.authorization_url !== 'string') throw new Error('Deriv did not return an authorization URL.');
  const url = new URL(data.authorization_url);
  if (url.origin !== 'https://auth.deriv.com') throw new Error('Deriv returned an unexpected authorization URL.');
  return url.toString();
}

/** Sends the one-time code and state to the Edge Function for server-side exchange and encrypted storage. */
export async function completeDerivOAuth(code: string, state: string): Promise<DerivAccount[]> {
  return toAccounts(await call<{ accounts?: unknown }>({ action: 'oauth_exchange', code, state }, 'Could not finish Deriv authorization.'));
}

/** Re-lists accounts from the encrypted server-side OAuth connection after a refresh. */
export async function listDerivAccounts(): Promise<DerivAccount[]> {
  return toAccounts(await call<{ accounts?: unknown }>({ action: 'accounts' }, 'Could not load Deriv accounts.'));
}

export async function getDerivOtp(accountId: string): Promise<string> {
  const data = await call<{ url?: unknown }>({ action: 'otp', account_id: accountId }, 'Could not start the Deriv WebSocket session.');
  if (typeof data?.url !== 'string' || !data.url.startsWith('wss://')) throw new Error('Deriv returned an invalid WebSocket URL.');
  return data.url;
}

export async function disconnectDeriv(): Promise<void> {
  await call({ action: 'disconnect' }, 'Could not disconnect the Deriv session.');
}

/** Deriv reports account_type "demo" | "real"; unknown account types are treated as REAL (safer). */
export const isVirtualAccount = (account: Pick<DerivAccount, 'account_id' | 'account_type'> | null | undefined): boolean =>
  !!account && (/demo|virtual/i.test(account.account_type ?? '') || /^(VRTC|VR|DOT)/i.test(account.account_id));
