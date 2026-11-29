import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('the supplied Deriv OAuth client ID is distinct from the legacy WebSocket app ID', async () => {
  const env = await read('.env.example');
  const auth = await read('src/lib/deriv-auth.ts');
  assert.match(env, /^VITE_DERIV_OAUTH_CLIENT_ID=01a223ec-5a29-7a08-b29d-2960fdb99291$/m);
  assert.match(env, /^DERIV_OAUTH_CLIENT_ID=01a223ec-5a29-7a08-b29d-2960fdb99291$/m);
  assert.match(env, /^VITE_DERIV_APP_ID=1089$/m);
  assert.match(auth, /VITE_DERIV_OAUTH_CLIENT_ID\?\.trim\(\) \|\| '01a223ec-5a29-7a08-b29d-2960fdb99291'/);
});

test('route manifest includes the core trading and account workflows', async () => {
  const manifest = JSON.parse(await read('public/manus-routes.json'));
  const paths = new Set(manifest.routes.map((route) => route.path));
  for (const path of ['/dashboard', '/markets', '/trade/:symbol', '/portfolio', '/ai-trading', '/wallet', '/activity', '/settings', '/connect-deriv', '/deriv/callback', '/sign-in', '/sign-up']) {
    assert.ok(paths.has(path), `missing route: ${path}`);
  }
  assert.ok(manifest.routes.length >= 15);
});

test('financial migration has RLS and does not grant client financial writes', async () => {
  const sql = (await read('supabase/migrations/20261128194500_initial_kavex_schema.sql')).toLowerCase();
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke insert, update, delete on public\.user_roles/);
  assert.match(sql, /revoke insert, update, delete on public\.profiles/);
  assert.match(sql, /ledger transaction group must balance by currency/);
  assert.doesNotMatch(sql, /drop\s+table/);
});

test('Deriv OAuth tokens are server-only and bot configurations are owner-scoped', async () => {
  const sql = (await read('supabase/migrations/20261128234500_deriv_oauth_and_bot_configs.sql')).toLowerCase();
  assert.match(sql, /alter table public\.deriv_oauth_sessions enable row level security/);
  assert.match(sql, /revoke all on public\.deriv_oauth_sessions from public, anon, authenticated/);
  assert.match(sql, /grant select, insert, update, delete on public\.deriv_oauth_sessions to service_role/);
  assert.match(sql, /create policy ai_bot_configs_own_select .*using \(user_id = auth\.uid\(\)\)/);
  assert.match(sql, /create policy ai_bot_configs_own_insert .*with check \(user_id = auth\.uid\(\)\)/);
  assert.match(sql, /create policy ai_bot_configs_own_update .*using \(user_id = auth\.uid\(\)\) with check \(user_id = auth\.uid\(\)\)/);
  assert.match(sql, /create policy ai_bot_configs_own_delete .*using \(user_id = auth\.uid\(\)\)/);
  assert.doesNotMatch(sql, /market_ticks|account_balances|trade_analytics/);
  const cleanup = (await read('supabase/migrations/20261128235500_remove_deriv_account_id_storage.sql')).toLowerCase();
  assert.match(cleanup, /drop column if exists allowed_account_ids/);
});

test('customer routes use live Deriv pages and no sample workspace page module', async () => {
  const app = await read('src/App.tsx');
  assert.match(app, /LiveTradingPage/);
  assert.match(app, /LivePortfolioPage/);
  assert.match(app, /LiveActivityPage/);
  assert.doesNotMatch(app, /WorkspacePages/);
  await assert.rejects(read('src/pages/WorkspacePages.tsx'));
});

test('an unconfigured Supabase client is never labeled as a demo workspace', async () => {
  const config = await read('src/lib/supabase.ts');
  assert.match(config, /supabaseConfigured \? 'Supabase connected' : 'Not configured'/);
  assert.doesNotMatch(config, /Demo workspace/);
});

test('admin access is server-checked, audited, and cannot expose unconsented broker balances', async () => {
  const app = await read('src/App.tsx');
  assert.match(app, /path="\/admin" element={<AdminPortalPage \/>}/);
  const adminPage = await read('src/pages/AdminPortalPage.tsx');
  assert.match(adminPage, /rpc\('admin_list_users'/);
  assert.match(adminPage, /rpc\(hasRole \? 'admin_revoke_role' : 'admin_grant_role'/);
  assert.match(adminPage, /Broker balances are not shown to administrators/);
  const migration = await read('supabase/migrations/20261129012800_admin_portal_rpcs.sql');
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /Only email-verified accounts can receive administrative roles/);
  assert.match(migration, /Cannot remove the final super-admin/);
  assert.match(migration, /ROLE_GRANTED/);
  assert.match(migration, /ROLE_REVOKED/);
  assert.doesNotMatch(adminPage, /service_role|SUPABASE_SERVICE_ROLE_KEY/i);
});

test('public branding is KAVEX Trader and account linking discloses provider consent', async () => {
  const html = await read('index.html');
  assert.match(html, /<title>KAVEX Trader<\/title>/);
  assert.doesNotMatch(html, /<title>[^<]*Deriv/i);
  const landing = await read('src/pages/PublicPages.tsx');
  assert.match(landing, /KAVEX TRADING WORKSPACE/);
  assert.match(landing, /to="\/sign-up" className="public-login">Create account/);
  assert.match(landing, /Create KAVEX account/);
  const app = await read('src/App.tsx');
  assert.match(app, /path="\/sign-up" element={<SignInPage \/>}/);
  const authPage = await read('src/pages/SignInPage.tsx');
  for (const field of ['Full name', 'Email address', 'Phone number', 'Password', 'Confirm password']) assert.match(authPage, new RegExp(field));
  assert.match(authPage, /full_name: fullName\.trim\(\)/);
  assert.match(authPage, /phone_e164: normalizedPhone/);
  assert.match(authPage, /Deriv login and consent happen on Deriv’s official site/);
  assert.doesNotMatch(landing, /not been deployed to the Cloudflare Pages site/);
  const connection = await read('src/pages/DerivPages.tsx');
  assert.match(connection, /KAVEX redirects you to Deriv's official sign-in and consent page/);
});

test('OAuth callback query is removed from browser history before validation', async () => {
  const auth = await read('src/lib/deriv-auth.ts');
  const scrub = auth.indexOf('window.history.replaceState({}, document.title, url.pathname)');
  const validate = auth.indexOf('validateDerivOAuthCallback(url, expectedState, verifier)');
  assert.ok(scrub >= 0 && validate > scrub, 'remove the callback code and state before validating or exchanging them');
});
