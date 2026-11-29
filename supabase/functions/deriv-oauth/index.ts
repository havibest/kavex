import "jsr:@supabase/functions-js/edge-runtime.d.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// Deriv requires the registered App ID on every REST call made with a Personal Access Token (PAT).
const DERIV_APP_ID = Deno.env.get('DERIV_APP_ID') ?? Deno.env.get('DERIV_OAUTH_CLIENT_ID') ?? '';
const SESSION_DAYS = 90;
const ENCRYPTION_KEY = Deno.env.get('DERIV_TOKEN_ENCRYPTION_KEY')!;
const ALLOWED_ORIGINS = (Deno.env.get('DERIV_ALLOWED_ORIGINS') ?? 'https://kavex-658.pages.dev,http://localhost:5173,http://127.0.0.1:5173').split(',').map(value => value.trim()).filter(Boolean);
const JSON_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

function respond(status: number, body: unknown, origin: string) {
  const allowed = ALLOWED_ORIGINS.indexOf(origin) !== -1 ? origin : ALLOWED_ORIGINS[0];
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, 'Access-Control-Allow-Origin': allowed, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' } });
}
function base64(bytes: Uint8Array) {
  let binary = '';
  for (let index = 0; index < bytes.length; index++) binary += String.fromCharCode(bytes[index]);
  return btoa(binary);
}
function unbase64(value: string) { return Uint8Array.from(atob(value), char => char.charCodeAt(0)); }
async function encryptionKey() {
  const raw = unbase64(ENCRYPTION_KEY);
  if (raw.length !== 32) throw new Error('DERIV_TOKEN_ENCRYPTION_KEY must be base64-encoded 32 bytes.');
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
async function encryptToken(token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await encryptionKey();
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(token));
  return { ciphertext: base64(new Uint8Array(encrypted)), iv: base64(iv) };
}
async function decryptToken(ciphertext: string, iv: string) {
  const key = await encryptionKey();
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unbase64(iv) }, key, unbase64(ciphertext));
  return new TextDecoder().decode(decrypted);
}
async function currentUserId(req: Request) {
  const auth = req.headers.get('Authorization');
  if (!auth || auth.slice(0, 7) !== 'Bearer ') throw new Error('KAVEX sign-in is required.');
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: auth } });
  if (!response.ok) throw new Error('KAVEX authentication could not be verified.');
  const user = await response.json();
  if (typeof user?.id !== 'string') throw new Error('KAVEX user identity is missing.');
  return user.id as string;
}
async function dbRequest(path: string, init: RequestInit = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  if (!response.ok) throw new Error(`Secure session storage failed (${response.status}).`);
  return response.status === 204 ? null : await response.json();
}
async function derivRequest(path: string, token: string, init: RequestInit = {}) {
  if (!DERIV_APP_ID) throw new Error('Server is missing DERIV_APP_ID.');
  const response = await fetch(`https://api.derivws.com${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Deriv-App-ID': DERIV_APP_ID, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof body?.errors?.[0]?.message === 'string' ? ` ${body.errors[0].message}` : '';
    if (response.status === 401) throw new HttpError(401, `Deriv rejected the token or App ID.${detail}`);
    if (response.status === 403) throw new HttpError(403, `The token is missing a required scope (enable Trade and Read when creating it).${detail}`);
    throw new HttpError(502, `Deriv API request failed (${response.status}).${detail}`);
  }
  return body;
}
class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
const PAT_PATTERN = /^pat_[A-Za-z0-9]{16,128}$/;
function safeAccounts(raw: unknown) {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  return list.filter((a: { account_id?: unknown }) => typeof a?.account_id === 'string').map((a: { account_id: string; account_type?: unknown; currency?: unknown; status?: unknown }) => ({
    account_id: a.account_id,
    account_type: typeof a.account_type === 'string' ? a.account_type : undefined,
    currency: typeof a.currency === 'string' ? a.currency : undefined,
    status: typeof a.status === 'string' ? a.status : undefined,
  }));
}
async function loadToken(userId: string) {
  const rows = await dbRequest(`deriv_oauth_sessions?user_id=eq.${encodeURIComponent(userId)}&select=encrypted_access_token,encryption_iv,expires_at&limit=1`);
  const session = Array.isArray(rows) ? rows[0] : null;
  if (!session || new Date(session.expires_at).getTime() <= Date.now()) return null;
  return decryptToken(session.encrypted_access_token, session.encryption_iv);
}

Deno.serve(async req => {
  const origin = req.headers.get('Origin') ?? '';
  if (req.method === 'OPTIONS') return respond(204, {}, origin);
  if (ALLOWED_ORIGINS.indexOf(origin) === -1) return respond(403, { error: 'Origin is not allowed.' }, origin);
  if (req.method !== 'POST') return respond(405, { error: 'Method not allowed.' }, origin);
  try {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SERVICE_ROLE_KEY) throw new Error('Supabase function secrets are missing.');
    const userId = await currentUserId(req);
    const body = await req.json();
    if (body.action === 'connect_token') {
      if (!ENCRYPTION_KEY) throw new Error('Server is missing DERIV_TOKEN_ENCRYPTION_KEY.');
      const token = typeof body.token === 'string' ? body.token.trim() : '';
      if (!PAT_PATTERN.test(token)) return respond(400, { error: 'That does not look like a Deriv API token (it should start with pat_).' }, origin);
      const accountResponse = await derivRequest('/trading/v1/options/accounts', token);
      const accounts = safeAccounts(accountResponse?.data);
      const encrypted = await encryptToken(token);
      await dbRequest('deriv_oauth_sessions?on_conflict=user_id', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ user_id: userId, encrypted_access_token: encrypted.ciphertext, encryption_iv: encrypted.iv, expires_at: new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString(), updated_at: new Date().toISOString() }),
      });
      return respond(200, { accounts }, origin);
    }
    if (body.action === 'accounts') {
      const token = await loadToken(userId);
      if (!token) return respond(200, { accounts: [] }, origin);
      const accountResponse = await derivRequest('/trading/v1/options/accounts', token);
      return respond(200, { accounts: safeAccounts(accountResponse?.data) }, origin);
    }
    if (body.action === 'create_demo') {
      const token = await loadToken(userId);
      if (!token) return respond(401, { error: 'Connect your Deriv token first.' }, origin);
      await derivRequest('/trading/v1/options/accounts', token, { method: 'POST', body: JSON.stringify({ currency: 'USD', group: 'row', account_type: 'demo' }) });
      const accountResponse = await derivRequest('/trading/v1/options/accounts', token);
      return respond(200, { accounts: safeAccounts(accountResponse?.data) }, origin);
    }
    if (body.action === 'otp') {
      if (typeof body.account_id !== 'string') return respond(400, { error: 'A Deriv account ID is required.' }, origin);
      const token = await loadToken(userId);
      if (!token) return respond(401, { error: 'Deriv token missing or expired. Paste your token again.' }, origin);
      const accountResponse = await derivRequest('/trading/v1/options/accounts', token);
      if (!safeAccounts(accountResponse?.data).some(account => account.account_id === body.account_id)) return respond(403, { error: 'That account is not available for this token.' }, origin);
      const result = await derivRequest(`/trading/v1/options/accounts/${encodeURIComponent(body.account_id)}/otp`, token, { method: 'POST', body: '{}' });
      const wsUrl = result?.data?.url;
      const otpPrefix = 'wss://api.derivws.com/trading/v1/options/ws/';
      if (typeof wsUrl !== 'string' || wsUrl.slice(0, otpPrefix.length) !== otpPrefix) return respond(502, { error: 'Deriv returned an invalid WebSocket session URL.' }, origin);
      return respond(200, { url: wsUrl }, origin);
    }
    if (body.action === 'disconnect') {
      await dbRequest(`deriv_oauth_sessions?user_id=eq.${encodeURIComponent(userId)}`, { method: 'DELETE' });
      return respond(200, { disconnected: true }, origin);
    }
    return respond(400, { error: 'Unsupported action.' }, origin);
  } catch (error) {
    if (error instanceof HttpError) return respond(error.status, { error: error.message }, origin);
    return respond(500, { error: error instanceof Error ? error.message : 'Unexpected server error.' }, origin);
  }
});
