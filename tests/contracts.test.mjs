import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('route manifest includes the core trading and account workflows', async () => {
  const manifest = JSON.parse(await read('public/manus-routes.json'));
  const paths = new Set(manifest.routes.map((route) => route.path));
  for (const path of ['/dashboard', '/markets', '/trade/:symbol', '/portfolio', '/ai-trading', '/wallet', '/activity', '/settings', '/admin']) {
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

test('demo trading copy makes disconnected execution explicit', async () => {
  const source = await read('src/pages/WorkspacePages.tsx');
  assert.match(source, /will not reach a broker/i);
  assert.match(source, /No real balance is checked or changed/i);
  assert.match(source, /No wallet debit, 2FA verification, or payout occurred/i);
});
