import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('route manifest includes the core trading and account workflows', async () => {
  const manifest = JSON.parse(await read('public/manus-routes.json'));
  const paths = new Set(manifest.routes.map((route) => route.path));
  for (const path of ['/dashboard', '/markets', '/trade/:symbol', '/portfolio', '/ai-trading', '/wallet', '/activity', '/settings', '/admin', '/connect-deriv', '/deriv/callback']) {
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

test('demo trading copy makes disconnected execution explicit', async () => {
  const source = await read('src/pages/WorkspacePages.tsx');
  assert.match(source, /will not reach a broker/i);
  assert.match(source, /No real balance is checked or changed/i);
  assert.match(source, /No wallet debit, 2FA verification, or payout occurred/i);
});
