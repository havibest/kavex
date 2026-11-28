import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/deriv-oauth-state.ts', import.meta.url), 'utf8');
const tempDir = await mkdtemp(join(tmpdir(), 'kavex-oauth-test-'));
const modulePath = join(tempDir, 'state.mjs');
await writeFile(modulePath, ts.transpile(source, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 }));
const { validateDerivOAuthCallback } = await import(pathToFileURL(modulePath).href);
test.after(async () => rm(tempDir, { recursive: true, force: true }));

test('OAuth callback accepts only matching state with a code and PKCE verifier', () => {
  assert.deepEqual(validateDerivOAuthCallback(new URL('https://app.test/deriv/callback?code=auth-code&state=nonce'), 'nonce', 'verifier'), { code: 'auth-code', verifier: 'verifier' });
});

test('OAuth callback rejects mismatched or missing state, code, and verifier', () => {
  const valid = new URL('https://app.test/deriv/callback?code=auth-code&state=nonce');
  assert.throws(() => validateDerivOAuthCallback(valid, 'other', 'verifier'), /state check failed/i);
  assert.throws(() => validateDerivOAuthCallback(new URL('https://app.test/deriv/callback?code=auth-code'), 'nonce', 'verifier'), /state check failed/i);
  assert.throws(() => validateDerivOAuthCallback(new URL('https://app.test/deriv/callback?state=nonce'), 'nonce', 'verifier'), /state check failed/i);
  assert.throws(() => validateDerivOAuthCallback(valid, 'nonce', null), /state check failed/i);
});

test('OAuth provider errors never proceed to code exchange', () => {
  assert.throws(() => validateDerivOAuthCallback(new URL('https://app.test/deriv/callback?error=access_denied&state=nonce'), 'nonce', 'verifier'), /access_denied/i);
});
