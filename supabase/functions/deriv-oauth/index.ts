import "jsr:@supabase/functions-js/edge-runtime.d.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ENCRYPTION_KEY = Deno.env.get('DERIV_TOKEN_ENCRYPTION_KEY') ?? '';
const ALLOWED_ORIGINS = (Deno.env.get('DERIV_ALLOWED_ORIGINS') ?? 'https://kavex-658.pages.dev,http://localhost:5173,http://127.0.0.1:5173').split(',').map(value => value.trim()).filter(Boolean);
const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const OAUTH_AUTH_URL = 'https://auth.deriv.com/oauth2/auth';
const OAUTH_TOKEN_URL = 'https://auth.deriv.com/oauth2/token';
const DERIV_API_URL = 'https://api.derivws.com';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function respond(status: number, body: unknown, origin: string) {
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] ?? '';
  const responseBody = status === 204 ? null : JSON.stringify(body);
  return new Response(responseBody, {
    status,
    headers: {
      ...JSON_HEADERS,
      'Access-Control-Allow-Origin': allowedOrigin,
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Vary': 'Origin',
    },
  });
}

function base64(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function base64Url(bytes: Uint8Array) {
  return base64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function unbase64(value: string) { return Uint8Array.from(atob(value), char => char.charCodeAt(0)); }
function randomHex(byteCount: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(byteCount)), byte => byte.toString(16).padStart(2, '0')).join('');
}
async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
async function encryptionKey() {
  if (!ENCRYPTION_KEY) throw new Error('Secure Deriv credential storage is not configured.');
  const raw = unbase64(ENCRYPTION_KEY);
  if (raw.length !== 32) throw new Error('Secure Deriv credential storage is not configured.');
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
async function encryptValue(value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encryptionKey(), new TextEncoder().encode(value));
  return { ciphertext: base64(new Uint8Array(encrypted)), iv: base64(iv) };
}
async function decryptValue(ciphertext: string, iv: string) {
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unbase64(iv) }, await encryptionKey(), unbase64(ciphertext));
  return new TextDecoder().decode(decrypted);
}

async function currentUserId(req: Request) {
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) throw new HttpError(401, 'Sign in to KAVEX before connecting Deriv.');
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: authorization },
  });
  if (!response.ok) throw new HttpError(401, 'KAVEX sign-in could not be verified. Sign in again and retry.');
  const user = await response.json();
  if (typeof user?.id !== 'string') throw new HttpError(401, 'KAVEX user identity is missing.');
  return user.id as string;
}

async function dbRequest(path: string, init: RequestInit = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) throw new Error(`Secure connection storage failed (${response.status}).`);
  const text = await response.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

async function derivRequest(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(`${DERIV_API_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof body?.errors?.[0]?.message === 'string' ? ` ${body.errors[0].message}` : '';
    if (response.status === 401) throw new HttpError(401, `Deriv authorization expired or was revoked.${detail}`);
    if (response.status === 403) throw new HttpError(403, `This Deriv account did not grant the Trade permission.${detail}`);
    throw new HttpError(502, `Deriv API request failed (${response.status}).${detail}`);
  }
  return body;
}

function safeAccounts(raw: unknown) {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  return list.filter((account: { account_id?: unknown }) => typeof account?.account_id === 'string').map((account: { account_id: string; account_type?: unknown; currency?: unknown; status?: unknown }) => ({
    account_id: account.account_id,
    account_type: typeof account.account_type === 'string' ? account.account_type : undefined,
    currency: typeof account.currency === 'string' ? account.currency : undefined,
    status: typeof account.status === 'string' ? account.status : undefined,
  }));
}

async function oauthConfig(origin: string) {
  let config: Record<string, unknown>;
  try {
    const response = await fetch(new URL('/api/config', origin), { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!response.ok) throw new Error('Runtime config unavailable');
    config = await response.json();
  } catch {
    throw new HttpError(503, 'KAVEX OAuth settings are unavailable. Please try again later.');
  }
  const clientId = typeof config.DERIV_OAUTH_CLIENT_ID === 'string' ? config.DERIV_OAUTH_CLIENT_ID.trim() : '';
  const redirectValue = typeof config.DERIV_OAUTH_REDIRECT_URI === 'string' ? config.DERIV_OAUTH_REDIRECT_URI.trim() : '';
  if (!/^[A-Za-z0-9._-]{1,200}$/.test(clientId) || !redirectValue) throw new HttpError(503, 'Deriv OAuth is not configured yet.');
  let redirect: URL;
  try { redirect = new URL(redirectValue); } catch { throw new HttpError(503, 'Deriv OAuth is not configured yet.'); }
  if (redirect.protocol !== 'https:' || redirect.origin !== origin || redirect.pathname !== '/deriv/callback' || redirect.search || redirect.hash) {
    throw new HttpError(503, 'Deriv OAuth callback configuration does not match this KAVEX site.');
  }

  let partnerToken = '';
  const partnerLink = typeof config.DERIV_PARTNER_LINK === 'string' ? config.DERIV_PARTNER_LINK : '';
  if (partnerLink) {
    try {
      const link = new URL(partnerLink);
      const tokens = link.searchParams.getAll('t');
      if (link.protocol === 'https:' && link.hostname === 't.deriv.link' && tokens.length === 1 && /^[A-Za-z0-9_-]{1,128}$/.test(tokens[0])) partnerToken = tokens[0];
    } catch { /* The optional referral link does not prevent ordinary sign-in. */ }
  }
  const safeTrackingValue = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9._-]{1,128}$/.test(value) ? value : '';
  return {
    clientId,
    redirectUri: redirect.toString(),
    partnerToken,
    affiliateId: safeTrackingValue(config.DERIV_AFFILIATE_ID),
    utmMedium: safeTrackingValue(config.DERIV_UTM_MEDIUM),
    utmCampaign: safeTrackingValue(config.DERIV_UTM_CAMPAIGN),
  };
}

async function startOAuth(userId: string, flow: unknown, origin: string) {
  if (flow !== 'login' && flow !== 'signup') throw new HttpError(400, 'Choose Deriv sign-in or sign-up.');
  const { clientId, redirectUri, partnerToken, affiliateId, utmMedium, utmCampaign } = await oauthConfig(origin);
  await encryptionKey();

  const state = randomHex(32);
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const encryptedVerifier = await encryptValue(verifier);
  await dbRequest('deriv_oauth_states', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      state_hash: await sha256Hex(state),
      user_id: userId,
      encrypted_code_verifier: encryptedVerifier.ciphertext,
      encryption_iv: encryptedVerifier.iv,
      expires_at: new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString(),
    }),
  });

  const authorizationUrl = new URL(OAUTH_AUTH_URL);
  authorizationUrl.searchParams.set('response_type', 'code');
  authorizationUrl.searchParams.set('client_id', clientId);
  authorizationUrl.searchParams.set('redirect_uri', redirectUri);
  authorizationUrl.searchParams.set('scope', 'trade');
  authorizationUrl.searchParams.set('state', state);
  authorizationUrl.searchParams.set('code_challenge', challenge);
  authorizationUrl.searchParams.set('code_challenge_method', 'S256');
  if (flow === 'signup') {
    authorizationUrl.searchParams.set('prompt', 'registration');
    if (partnerToken) authorizationUrl.searchParams.set('t', partnerToken);
    if (affiliateId) authorizationUrl.searchParams.set('utm_source', affiliateId);
    if (utmMedium) authorizationUrl.searchParams.set('utm_medium', utmMedium);
    if (utmCampaign) authorizationUrl.searchParams.set('utm_campaign', utmCampaign);
  }
  return authorizationUrl.toString();
}

async function consumeOAuthState(userId: string, state: string) {
  if (!/^[a-f0-9]{64}$/.test(state)) throw new HttpError(400, 'Deriv authorization state is invalid. Start the connection again.');
  const expiry = encodeURIComponent(new Date().toISOString());
  const rows = await dbRequest(`deriv_oauth_states?state_hash=eq.${await sha256Hex(state)}&user_id=eq.${encodeURIComponent(userId)}&expires_at=gt.${expiry}&select=encrypted_code_verifier,encryption_iv&limit=1`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  const transaction = Array.isArray(rows) ? rows[0] : null;
  if (!transaction || typeof transaction.encrypted_code_verifier !== 'string' || typeof transaction.encryption_iv !== 'string') {
    throw new HttpError(400, 'Deriv authorization expired or was already used. Start the connection again.');
  }
  return decryptValue(transaction.encrypted_code_verifier, transaction.encryption_iv);
}

async function saveAccessToken(userId: string, token: string, expiresInSeconds: number) {
  const encrypted = await encryptValue(token);
  await dbRequest('deriv_oauth_sessions?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      user_id: userId,
      credential_type: 'oauth',
      encrypted_access_token: encrypted.ciphertext,
      encryption_iv: encrypted.iv,
      expires_at: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }),
  });
}

async function exchangeOAuthCode(userId: string, code: unknown, state: unknown, origin: string) {
  if (typeof code !== 'string' || code.length < 8 || code.length > 4096 || typeof state !== 'string') {
    throw new HttpError(400, 'Deriv authorization response is incomplete. Start the connection again.');
  }
  const { clientId, redirectUri } = await oauthConfig(origin);
  const verifier = await consumeOAuthState(userId, state);
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri,
  });
  const response = await fetch(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form.toString(),
  });
  const tokenData = await response.json().catch(() => ({}));
  const expiresInSeconds = Number(tokenData?.expires_in);
  if (!response.ok || typeof tokenData?.access_token !== 'string' || !Number.isFinite(expiresInSeconds) || expiresInSeconds <= 0 || expiresInSeconds > 31 * 24 * 60 * 60) {
    throw new HttpError(401, 'Deriv could not complete authorization. Please try connecting again.');
  }

  const accountsResponse = await derivRequest('/trading/v1/options/accounts', tokenData.access_token);
  const accounts = safeAccounts(accountsResponse?.data);
  await saveAccessToken(userId, tokenData.access_token, expiresInSeconds);
  return { accounts, expires_at: new Date(Date.now() + expiresInSeconds * 1000).toISOString() };
}

async function loadAccessToken(userId: string) {
  const rows = await dbRequest(`deriv_oauth_sessions?user_id=eq.${encodeURIComponent(userId)}&select=credential_type,encrypted_access_token,encryption_iv,expires_at&limit=1`);
  const session = Array.isArray(rows) ? rows[0] : null;
  if (!session) return null;
  if (session.credential_type !== 'oauth' || new Date(session.expires_at).getTime() <= Date.now()) {
    // Discard legacy PAT sessions without decrypting or ever sending those credentials to Deriv.
    await dbRequest(`deriv_oauth_sessions?user_id=eq.${encodeURIComponent(userId)}`, { method: 'DELETE' });
    return null;
  }
  return decryptValue(session.encrypted_access_token, session.encryption_iv);
}

async function clearStoredCredentials(userId: string) {
  await dbRequest(`deriv_oauth_sessions?user_id=eq.${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

Deno.serve(async request => {
  const origin = request.headers.get('Origin') ?? '';
  if (request.method === 'OPTIONS') return respond(204, {}, origin);
  if (!ALLOWED_ORIGINS.includes(origin)) return respond(403, { error: 'Origin is not allowed.' }, origin);
  if (request.method !== 'POST') return respond(405, { error: 'Method not allowed.' }, origin);

  try {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SERVICE_ROLE_KEY) throw new HttpError(503, 'Supabase function configuration is incomplete.');
    const userId = await currentUserId(request);
    const body = await request.json();

    if (body.action === 'oauth_start') {
      const authorizationUrl = await startOAuth(userId, body.flow, origin);
      return respond(200, { authorization_url: authorizationUrl }, origin);
    }

    if (body.action === 'oauth_exchange') {
      const result = await exchangeOAuthCode(userId, body.code, body.state, origin);
      return respond(200, result, origin);
    }

    if (body.action === 'accounts') {
      const token = await loadAccessToken(userId);
      if (!token) return respond(200, { accounts: [], requires_reauthorization: true }, origin);
      try {
        const accountResponse = await derivRequest('/trading/v1/options/accounts', token);
        return respond(200, { accounts: safeAccounts(accountResponse?.data) }, origin);
      } catch (error) {
        if (error instanceof HttpError && error.status === 401) {
          await clearStoredCredentials(userId);
          return respond(200, { accounts: [], requires_reauthorization: true }, origin);
        }
        throw error;
      }
    }

    if (body.action === 'otp') {
      if (typeof body.account_id !== 'string' || body.account_id.length > 128) return respond(400, { error: 'A valid Deriv account is required.' }, origin);
      const token = await loadAccessToken(userId);
      if (!token) return respond(401, { error: 'Your Deriv connection has expired. Reconnect to continue.' }, origin);
      const accountResponse = await derivRequest('/trading/v1/options/accounts', token);
      if (!safeAccounts(accountResponse?.data).some(account => account.account_id === body.account_id)) return respond(403, { error: 'That account is not available to this Deriv connection.' }, origin);
      const result = await derivRequest(`/trading/v1/options/accounts/${encodeURIComponent(body.account_id)}/otp`, token, { method: 'POST', body: '{}' });
      const wsUrl = result?.data?.url;
      const otpPrefix = 'wss://api.derivws.com/trading/v1/options/ws/';
      if (typeof wsUrl !== 'string' || !wsUrl.startsWith(otpPrefix)) return respond(502, { error: 'Deriv returned an invalid WebSocket session URL.' }, origin);
      return respond(200, { url: wsUrl }, origin);
    }

    if (body.action === 'disconnect') {
      await clearStoredCredentials(userId);
      await dbRequest(`deriv_oauth_states?user_id=eq.${encodeURIComponent(userId)}`, { method: 'DELETE' });
      return respond(200, { disconnected: true }, origin);
    }

    return respond(400, { error: 'Unsupported action.' }, origin);
  } catch (error) {
    if (error instanceof HttpError) return respond(error.status, { error: error.message }, origin);
    return respond(500, { error: 'The Deriv connection could not be completed. Please try again.' }, origin);
  }
});
