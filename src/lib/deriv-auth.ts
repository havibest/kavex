import { supabase } from './supabase';
import { validateDerivOAuthCallback } from './deriv-oauth-state';

const STATE_KEY = 'kavex.deriv.oauth.state';
const VERIFIER_KEY = 'kavex.deriv.oauth.verifier';
export type DerivAccount = { account_id: string; account_type?: string; currency?: string; status?: string; [key: string]: unknown };

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const randomVerifier = () => { const value = crypto.getRandomValues(new Uint8Array(32)); return base64Url(value); };
const challenge = async (verifier: string) => base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
// Deriv's OAuth `client_id` is the App ID issued for the registered OAuth app.
const getClientId = () => import.meta.env.VITE_DERIV_OAUTH_CLIENT_ID?.trim() || '01a223ec-5a29-7a08-b29d-2960fdb99291';
export const derivRedirectUri = () => `${window.location.origin}/deriv/callback`;

export async function beginDerivOAuth(): Promise<void> {
  if (!supabase) throw new Error('KAVEX authentication is not configured.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to KAVEX before connecting Deriv.');
  if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') throw new Error('Deriv OAuth requires HTTPS.');
  const verifier = randomVerifier();
  const state = base64Url(crypto.getRandomValues(new Uint8Array(24)));
  sessionStorage.setItem(STATE_KEY, state);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  const authUrl = new URL('https://auth.deriv.com/oauth2/auth');
  authUrl.search = new URLSearchParams({
    response_type: 'code', client_id: getClientId(), redirect_uri: derivRedirectUri(),
    scope: 'trade', state, code_challenge: await challenge(verifier), code_challenge_method: 'S256',
  }).toString();
  window.location.assign(authUrl.toString());
}

export async function completeDerivOAuth(url = new URL(window.location.href)): Promise<DerivAccount[]> {
  if (url.origin === window.location.origin && url.pathname === window.location.pathname) {
    window.history.replaceState({}, document.title, url.pathname);
  }
  if (!supabase) throw new Error('KAVEX authentication is not configured.');
  const expectedState = sessionStorage.getItem(STATE_KEY);
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  const { code, verifier: validVerifier } = validateDerivOAuthCallback(url, expectedState, verifier);
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Your KAVEX session ended. Sign in and reconnect Deriv.');
  const { data, error } = await supabase.functions.invoke('deriv-oauth', {
    body: { action: 'exchange', code, code_verifier: validVerifier, redirect_uri: derivRedirectUri() },
  });
  if (error) throw new Error(error.message || 'Deriv token exchange failed.');
  return Array.isArray(data?.accounts) ? data.accounts as DerivAccount[] : [];
}

export async function getDerivOtp(accountId: string): Promise<string> {
  if (!supabase) throw new Error('KAVEX authentication is not configured.');
  const { data, error } = await supabase.functions.invoke('deriv-oauth', { body: { action: 'otp', account_id: accountId } });
  if (error) throw new Error(error.message || 'Could not start the Deriv WebSocket session.');
  if (typeof data?.url !== 'string' || !data.url.startsWith('wss://')) throw new Error('Deriv returned an invalid WebSocket URL.');
  return data.url;
}

export async function disconnectDeriv(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.functions.invoke('deriv-oauth', { body: { action: 'disconnect' } });
  if (error) throw new Error(error.message || 'Could not disconnect the Deriv session.');
}
