import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/deriv.ts', import.meta.url), 'utf8');
const tempDir = await mkdtemp(join(tmpdir(), 'kavex-deriv-test-'));
const modulePath = join(tempDir, 'deriv.mjs');
await writeFile(modulePath, ts.transpile(source, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 }));
const { DerivClient, DERIV_APP_ID } = await import(pathToFileURL(modulePath).href);

test.after(async () => rm(tempDir, { recursive: true, force: true }));

class FakeSocket {
  readyState = 0;
  listeners = new Map();
  sent = [];
  constructor() { queueMicrotask(() => { this.readyState = 1; this.emit('open', {}); }); }
  addEventListener(type, callback) { const list = this.listeners.get(type) ?? []; list.push(callback); this.listeners.set(type, list); }
  removeEventListener(type, callback) { this.listeners.set(type, (this.listeners.get(type) ?? []).filter(item => item !== callback)); }
  emit(type, data) { for (const callback of this.listeners.get(type) ?? []) callback(data); }
  send(text) { this.sent.push(JSON.parse(text)); }
  receive(message) { this.emit('message', { data: JSON.stringify(message) }); }
  close() { this.readyState = 3; this.emit('close', {}); }
}
async function connectedClient() {
  const socket = new FakeSocket();
  const client = new DerivClient('wss://test.invalid', () => socket);
  await client.connect();
  return { client, socket };
}

test('request IDs correlate out-of-order Deriv responses to the correct callers', async () => {
  const { client, socket } = await connectedClient();
  const first = client.request({ ticks: 'R_100' });
  const second = client.request({ active_symbols: 'brief' });
  assert.equal(socket.sent.length, 2);
  assert.notEqual(socket.sent[0].req_id, socket.sent[1].req_id);
  socket.receive({ req_id: socket.sent[1].req_id, msg_type: 'active_symbols', active_symbols: [{ symbol: 'R_100' }] });
  socket.receive({ req_id: socket.sent[0].req_id, msg_type: 'tick', tick: { quote: 123.45 } });
  assert.equal((await first).tick.quote, 123.45);
  assert.equal((await second).active_symbols[0].symbol, 'R_100');
  client.disconnect();
});

test('subscription callback receives updates and unsubscribe sends forget', async () => {
  const { client, socket } = await connectedClient();
  const updates = [];
  const subscription = client.subscribeTicks('R_100', message => updates.push(message.tick.quote));
  const request = socket.sent[0];
  socket.receive({ req_id: request.req_id, msg_type: 'tick', tick: { quote: 100 }, subscription: { id: 'sub-test' } });
  const stop = await subscription;
  socket.receive({ msg_type: 'tick', tick: { quote: 101 }, subscription: { id: 'sub-test' } });
  assert.deepEqual(updates, [100, 101]);
  const forgetting = stop();
  const forgetRequest = socket.sent.at(-1);
  assert.deepEqual({ forget: forgetRequest.forget }, { forget: 'sub-test' });
  socket.receive({ req_id: forgetRequest.req_id, msg_type: 'forget' });
  await forgetting;
  socket.receive({ msg_type: 'tick', tick: { quote: 102 }, subscription: { id: 'sub-test' } });
  assert.deepEqual(updates, [100, 101]);
  client.disconnect();
});

test('socket close rejects pending requests, clears subscriptions, and notifies listeners', async () => {
  const { client, socket } = await connectedClient();
  const updates = [];
  const subscription = client.subscribeTicks('R_100', message => updates.push(message.tick.quote));
  const subscribeRequest = socket.sent[0];
  socket.receive({ req_id: subscribeRequest.req_id, msg_type: 'tick', tick: { quote: 100 }, subscription: { id: 'close-sub' } });
  await subscription;
  const closed = [];
  client.onDisconnect(() => closed.push(true));
  const pending = client.request({ balance: 1 });
  socket.close();
  await assert.rejects(pending, /WebSocket disconnected/i);
  assert.equal(client.connected, false);
  assert.deepEqual(closed, [true]);
  socket.receive({ msg_type: 'tick', tick: { quote: 101 }, subscription: { id: 'close-sub' } });
  assert.deepEqual(updates, [100]);
});

test('balance and open-contract streams subscribe to the requested account data', async () => {
  const { client, socket } = await connectedClient();
  const balances = [];
  const balanceSubscription = client.balance(message => balances.push(message.balance.balance));
  const balanceRequest = socket.sent[0];
  assert.equal(balanceRequest.balance, 1);
  assert.equal(balanceRequest.subscribe, 1);
  socket.receive({ req_id: balanceRequest.req_id, msg_type: 'balance', balance: { balance: 100, currency: 'USD' }, subscription: { id: 'balance-sub' } });
  const stopBalance = await balanceSubscription;
  socket.receive({ msg_type: 'balance', balance: { balance: 101, currency: 'USD' }, subscription: { id: 'balance-sub' } });
  assert.deepEqual(balances, [100, 101]);

  const contracts = [];
  const contractSubscription = client.openContract(123, message => contracts.push(message.proposal_open_contract.contract_id));
  const contractRequest = socket.sent[1];
  assert.equal(contractRequest.proposal_open_contract, 1);
  assert.equal(contractRequest.contract_id, 123);
  assert.equal(contractRequest.subscribe, 1);
  socket.receive({ req_id: contractRequest.req_id, msg_type: 'proposal_open_contract', proposal_open_contract: { contract_id: 123 }, subscription: { id: 'contract-sub' } });
  const stopContract = await contractSubscription;
  socket.receive({ msg_type: 'proposal_open_contract', proposal_open_contract: { contract_id: 123 }, subscription: { id: 'contract-sub' } });
  assert.deepEqual(contracts, [123, 123]);
  stopBalance(); stopContract(); client.disconnect();
});

test('open-contract stream can subscribe to all positions and wrappers expose portfolio and profit table', async () => {
  const { client, socket } = await connectedClient();
  const allContracts = [];
  const subscription = client.openContract(undefined, message => allContracts.push(message.proposal_open_contract.contract_id));
  const openRequest = socket.sent[0];
  assert.equal(openRequest.proposal_open_contract, 1);
  assert.equal(openRequest.subscribe, 1);
  assert.equal('contract_id' in openRequest, false);
  socket.receive({ req_id: openRequest.req_id, msg_type: 'proposal_open_contract', proposal_open_contract: { contract_id: 321 }, subscription: { id: 'all-open' } });
  const stop = await subscription;
  assert.deepEqual(allContracts, [321]);

  const portfolio = client.portfolio();
  const profit = client.profitTable({ limit: 50, offset: 0, description: 1, sort: 'DESC' });
  socket.receive({ req_id: socket.sent[1].req_id, msg_type: 'portfolio', portfolio: { contracts: [] } });
  socket.receive({ req_id: socket.sent[2].req_id, msg_type: 'profit_table', profit_table: { transactions: [] } });
  await Promise.all([portfolio, profit]);
  assert.deepEqual(socket.sent.slice(1).map(({ req_id, ...request }) => request), [
    { portfolio: 1 },
    { profit_table: 1, description: 1, limit: 50, offset: 0, sort: 'DESC' },
  ]);
  stop(); client.disconnect();
});

test('statement requests are read-only and transaction notifications include funding actions', async () => {
  const { client, socket } = await connectedClient();
  const statement = client.statement({ limit: 25, offset: 5, actionType: 'withdrawal' });
  const statementRequest = socket.sent[0];
  const { req_id: statementReqId, ...statementPayload } = statementRequest;
  assert.equal(typeof statementReqId, 'number');
  assert.deepEqual(statementPayload, { statement: 1, limit: 25, offset: 5, action_type: 'withdrawal' });
  socket.receive({ req_id: statementRequest.req_id, msg_type: 'statement', statement: { transactions: [{ action_type: 'withdrawal', amount: -10, balance_after: 90, transaction_id: 17 }] } });
  const result = await statement;
  assert.deepEqual(result.statement.transactions[0], { action_type: 'withdrawal', amount: -10, balance_after: 90, transaction_id: 17 });

  const updates = [];
  const subscription = client.transactions(message => updates.push(message.transaction.action));
  const transactionRequest = socket.sent[1];
  const { req_id: transactionReqId, ...transactionPayload } = transactionRequest;
  assert.equal(typeof transactionReqId, 'number');
  assert.deepEqual(transactionPayload, { transaction: 1, subscribe: 1 });
  socket.receive({ req_id: transactionRequest.req_id, msg_type: 'transaction', transaction: { action: 'deposit', amount: 20, balance: 110, currency: 'USD' }, subscription: { id: 'transaction-sub' } });
  const stop = await subscription;
  socket.receive({ msg_type: 'transaction', transaction: { action: 'withdrawal', amount: -5, balance: 105, currency: 'USD' }, subscription: { id: 'transaction-sub' } });
  assert.deepEqual(updates, ['deposit', 'withdrawal']);
  const stopping = stop();
  const forget = socket.sent.at(-1);
  const { req_id: forgetReqId, ...forgetPayload } = forget;
  assert.equal(typeof forgetReqId, 'number');
  assert.deepEqual(forgetPayload, { forget: 'transaction-sub' });
  socket.receive({ req_id: forget.req_id, msg_type: 'forget' });
  await stopping;
  assert.deepEqual(socket.sent.slice(0, 2).map(({ req_id, ...request }) => request), [
    { statement: 1, limit: 25, offset: 5, action_type: 'withdrawal' },
    { transaction: 1, subscribe: 1 },
  ]);
  client.disconnect();
});

test('wrappers build documented authorization, market, proposal, order, and contract requests', async () => {
  const { client, socket } = await connectedClient();
  const wrappers = [
    client.authorize('token'), client.activeSymbols(), client.ticksHistory('R_100', 50, 'candles', 60),
    client.proposal({ amount: 1, basis: 'stake', contractType: 'CALL', currency: 'USD', duration: 5, durationUnit: 'm', symbol: 'R_100' }),
    client.buy('proposal-1', 1), client.sell(123), client.request({ balance: 1 }),
  ];
  for (const request of socket.sent) socket.receive({ req_id: request.req_id, msg_type: 'ok', proposal: { id: 'p' } });
  await Promise.all(wrappers);
  assert.deepEqual(socket.sent.map(({ req_id, ...request }) => request), [
    { authorize: 'token' }, { active_symbols: 'brief' },
    { ticks_history: 'R_100', count: 50, end: 'latest', style: 'candles', granularity: 60 },
    { proposal: 1, amount: 1, basis: 'stake', contract_type: 'CALL', currency: 'USD', duration: 5, duration_unit: 'm', underlying_symbol: 'R_100' },
    { buy: 'proposal-1', price: 1 }, { sell: 123, price: 0 }, { balance: 1 },
  ]);
  assert.equal(DERIV_APP_ID, '1089');
  client.disconnect();
});

test('invalid token and invalid buy requests fail before sending anything', async () => {
  const { client, socket } = await connectedClient();
  await assert.rejects(client.authorize('  '), /token is required/i);
  await assert.rejects(client.buy('', 0), /proposal ID/i);
  assert.equal(socket.sent.length, 0);
  client.disconnect();
});
