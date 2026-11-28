import "jsr:@supabase/functions-js/edge-runtime.d.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const DERIV_CLIENT_ID = Deno.env.get('DERIV_OAUTH_CLIENT_ID')!;
const DERIV_CLIENT_SECRET = Deno.env.get('DERIV_OAUTH_CLIENT_SECRET')!;
const DERIV_REDIRECT_URI = Deno.env.get('DERIV_OAUTH_REDIRECT_URI')!;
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
  const response = await fetch(`https://api.derivws.com${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Deriv API request failed (${response.status}).`);
  return body;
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
    if (body.action === 'exchange') {
      if (!DERIV_CLIENT_ID || !DERIV_CLIENT_SECRET || !DERIV_REDIRECT_URI || !ENCRYPTION_KEY) throw new Error('Deriv OAuth server configuration is incomplete.');
      if (body.redirect_uri !== DERIV_REDIRECT_URI || typeof body.code !== 'string' || typeof body.code_verifier !== 'string') throw new Error('OAuth callback configuration is invalid.');
      const tokenResponse = await fetch('https://auth.deriv.com/oauth2/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: DERIV_CLIENT_ID, client_secret: DERIV_CLIENT_SECRET, code: body.code, redirect_uri: DERIV_REDIRECT_URI, code_verifier: body.code_verifier }),
      });
      const tokenBody = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok || typeof tokenBody.access_token !== 'string' || typeof tokenBody.expires_in !== 'number') return respond(502, { error: 'Deriv token exchange failed. Check the registered app ID, secret, callback, and PKCE values.' }, origin);
      const accountResponse = await derivRequest('/trading/v1/options/accounts', tokenBody.access_token);
      const accounts = Array.isArray(accountResponse?.data) ? accountResponse.data : [];
      const safeAccounts = accounts.filter((account: { account_id?: unknown }) => typeof account.account_id === 'string').map((account: { account_id: string; account_type?: unknown; currency?: unknown; status?: unknown }) => ({
        account_id: account.account_id,
        account_type: typeof account.account_type === 'string' ? account.account_type : undefined,
        currency: typeof account.currency === 'string' ? account.currency : undefined,
        status: typeof account.status === 'string' ? account.status : undefined,
      }));
      const encrypted = await encryptToken(tokenBody.access_token);
      await dbRequest('deriv_oauth_sessions?on_conflict=user_id', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ user_id: userId, encrypted_access_token: encrypted.ciphertext, encryption_iv: encrypted.iv, expires_at: new Date(Date.now() + tokenBody.expires_in * 1000).toISOString(), updated_at: new Date().toISOString() }),
      });
      return respond(200, { accounts: safeAccounts }, origin);
    }
    if (body.action === 'otp') {
      if (typeof body.account_id !== 'string') return respond(400, { error: 'A Deriv account ID is required.' }, origin);
      const rows = await dbRequest(`deriv_oauth_sessions?user_id=eq.${encodeURIComponent(userId)}&select=encrypted_access_token,encryption_iv,expires_at&limit=1`);
      const session = Array.isArray(rows) ? rows[0] : null;
      if (!session || new Date(session.expires_at).getTime() <= Date.now()) return respond(401, { error: 'Deriv authorization expired. Reconnect your account.' }, origin);
      const token = await decryptToken(session.encrypted_access_token, session.encryption_iv);
      const accountResponse = await derivRequest('/trading/v1/options/accounts', token);
      const accounts = Array.isArray(accountResponse?.data) ? accountResponse.data : [];
      if (!accounts.some((account: { account_id?: unknown }) => account.account_id === body.account_id)) return respond(403, { error: 'That account was not authorized for this KAVEX user.' }, origin);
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
    return respond(500, { error: error instanceof Error ? error.message : 'Unexpected server error.' }, origin);
  }
});
