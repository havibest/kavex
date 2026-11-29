import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('Deriv OAuth public settings use runtime config and legacy market-data app ID stays separate', async () => {
  const env = await read('.env.example');
  assert.doesNotMatch(env, /^DERIV_OAUTH_CLIENT_ID=/m);
  assert.doesNotMatch(env, /^DERIV_OAUTH_REDIRECT_URI=/m);
  assert.match(env, /^DERIV_TOKEN_ENCRYPTION_KEY=$/m);
  assert.match(env, /^DERIV_ALLOWED_ORIGINS=/m);
  assert.match(env, /^VITE_DERIV_APP_ID=1089$/m);
  assert.doesNotMatch(env, /^DERIV_APP_ID=/m);
  const fn = await read('supabase/functions/deriv-oauth/index.ts');
  assert.match(fn, /DERIV_OAUTH_CLIENT_ID/);
  assert.match(fn, /DERIV_OAUTH_REDIRECT_URI/);
  assert.match(fn, /new URL\('\/api\/config', origin\)/);
  assert.doesNotMatch(fn, /Deno\.env\.get\(['"]DERIV_OAUTH_CLIENT_ID['"]\)/);
  assert.doesNotMatch(fn, /PAT_PATTERN|connect_token|Deriv-App-ID/);
  assert.doesNotMatch(fn, /client_secret|refresh_token/);
});

test('Deriv connection uses hosted login/signup, server-side PKCE exchange, and no pasted token', async () => {
  const auth = await read('src/lib/deriv-auth.ts');
  assert.match(auth, /oauth_start/);
  assert.match(auth, /oauth_exchange/);
  assert.doesNotMatch(auth, /sessionStorage|localStorage|connect_token|pat_/i);
  const page = await read('src/pages/DerivPages.tsx');
  assert.match(page, /window\.open\('about:blank'/);
  assert.match(page, /BroadcastChannel/);
  assert.doesNotMatch(page, /window\.location\.assign/);
  assert.match(page, /Sign in with Deriv/);
  assert.match(page, /Create a Deriv account/);
  assert.match(page, /Affiliate disclosure/);
  assert.match(page, /Deriv sign-in is being prepared/);
  assert.match(page, /!derivOAuthConfigured/);
  assert.match(page, /completeDerivOAuth/);
  assert.match(page, /history\.replaceState/);
  assert.match(page, /setCompleted\(true\)/);
  assert.match(page, /Continue in KAVEX/);
  assert.match(page, /taking longer than expected/);
  assert.doesNotMatch(page, /Paste your Deriv API token|pat_…|type="password"/i);
  const fn = await read('supabase/functions/deriv-oauth/index.ts');
  assert.match(fn, /code_challenge_method.*S256/);
  assert.match(fn, /prompt.*registration/);
  assert.match(fn, /grant_type: 'authorization_code'/);
  assert.match(fn, /application\/x-www-form-urlencoded/);
  assert.match(fn, /consumeOAuthState/);
  assert.match(fn, /credential_type: 'oauth'/);
  assert.match(fn, /scope.*trade/);
  assert.match(fn, /searchParams\.set\('t', partnerToken\)/);
  assert.match(fn, /searchParams\.set\('utm_source', affiliateId\)/);
});

test('OAuth CORS preflight uses a valid empty-body 204 response', async () => {
  const fn = await read('supabase/functions/deriv-oauth/index.ts');
  assert.match(fn, /status === 204 \? null : JSON\.stringify\(body\)/);
  assert.match(fn, /request\.method === 'OPTIONS'\) return respond\(204/);
});

test('public runtime config allowlists OAuth and affiliate settings but never returns private keys', async () => {
  const endpoint = await read('functions/api/config.ts');
  const runtime = await read('src/lib/runtime-config.ts');
  for (const key of ['DERIV_OAUTH_CLIENT_ID', 'DERIV_OAUTH_REDIRECT_URI', 'DERIV_PARTNER_LINK', 'DERIV_AFFILIATE_ID', 'DERIV_UTM_MEDIUM', 'DERIV_UTM_CAMPAIGN']) {
    assert.match(endpoint, new RegExp(key));
    assert.match(runtime, new RegExp(key));
  }
  assert.doesNotMatch(endpoint, /DERIV_TOKEN_ENCRYPTION_KEY|SUPABASE_SERVICE_ROLE_KEY/);
});

test('route manifest includes core trading and account workflows', async () => {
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

test('OAuth credentials and one-time PKCE state are server-only; bot configs remain owner-scoped', async () => {
  const sql = (await read('supabase/migrations/20261128234500_deriv_oauth_and_bot_configs.sql')).toLowerCase();
  assert.match(sql, /alter table public\.deriv_oauth_sessions enable row level security/);
  assert.match(sql, /revoke all on public\.deriv_oauth_sessions from public, anon, authenticated/);
  assert.match(sql, /grant select, insert, update, delete on public\.deriv_oauth_sessions to service_role/);
  assert.match(sql, /create policy ai_bot_configs_own_select .*using \(user_id = auth\.uid\(\)\)/);
  assert.match(sql, /create policy ai_bot_configs_own_insert .*with check \(user_id = auth\.uid\(\)\)/);
  assert.match(sql, /create policy ai_bot_configs_own_update .*using \(user_id = auth\.uid\(\)\) with check \(user_id = auth\.uid\(\)\)/);
  assert.match(sql, /create policy ai_bot_configs_own_delete .*using \(user_id = auth\.uid\(\)\)/);
  assert.doesNotMatch(sql, /market_ticks|account_balances|trade_analytics/);
  const oauthMigration = (await read('supabase/migrations/20261129115000_deriv_oauth_pkce_state.sql')).toLowerCase();
  assert.match(oauthMigration, /credential_type text not null default 'pat'/);
  assert.match(oauthMigration, /create table if not exists public\.deriv_oauth_states/);
  assert.match(oauthMigration, /alter table public\.deriv_oauth_states enable row level security/);
  assert.match(oauthMigration, /revoke all on public\.deriv_oauth_states from public, anon, authenticated/);
  assert.match(oauthMigration, /grant select, insert, delete on public\.deriv_oauth_states to service_role/);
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

test('public branding is runtime-configurable and auth copy never requests a Deriv PAT', async () => {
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
  assert.match(authPage, /Deriv hosts the login or sign-up/);
  assert.doesNotMatch(authPage, /API token you create in your own Deriv account/);
  assert.doesNotMatch(landing, /not been deployed to the Cloudflare Pages site/);
});

test('cashier remains a customer-approved Deriv flow and trades remain separately confirmed', async () => {
  const connect = await read('src/pages/DerivPages.tsx');
  assert.match(connect, /https:\/\/app\.deriv\.com\/cashier/);
  assert.match(connect, /does not process deposits or withdrawals/);
  const trading = await read('src/pages/LiveTradingPages.tsx');
  assert.match(trading, /window\.confirm\(message\)/);
  assert.match(trading, /Automated trading" value="Disabled"/);
  assert.match(trading, /KAVEX never places orders automatically/);
});

test('markets use live Deriv feeds and expose searchable instruments, watchlist, chart intervals, and trade routes', async () => {
  const market = await read('src/components/DerivMarketPanel.tsx');
  assert.match(market, /activeSymbols\(\)/);
  assert.match(market, /ticksHistory\(selected, 80, 'candles', granularity\)/);
  assert.match(market, /subscribeTicks\(selected/);
  assert.match(market, /Search live markets/);
  assert.match(market, /market-favorites-toggle/);
  assert.match(market, /intervals\.map/);
  assert.match(market, /\/trade\/\$\{encodeURIComponent\(item\.symbol\)\}/);
});

test('account activity renders Deriv statement fields and does not initiate customer deposits or withdrawals', async () => {
  const deriv = await read('src/lib/deriv.ts');
  assert.match(deriv, /statement\(input:/);
  assert.match(deriv, /action_type: input\.actionType/);
  assert.match(deriv, /transactions\(onUpdate:/);
  const pages = await read('src/pages/LiveTradingPages.tsx');
  assert.match(pages, /client\.statement\(\{ limit: 100, offset: 0 \}\)/);
  assert.match(pages, /client\.transactions\(message/);
  assert.match(pages, /row\.action_type/);
  assert.match(pages, /row\.balance_after \?\? row\.balance/);
  assert.match(pages, /does not submit payment instructions/);
  assert.match(pages, /Open official cashier/);
  assert.doesNotMatch(pages, /payment-agent|payment_agent|payment_scope/);
});
