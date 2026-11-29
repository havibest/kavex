import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, KeyRound, LoaderCircle, ShieldCheck, Unplug, Wallet } from 'lucide-react';
import { Badge, Button, Card, PageHeading } from '../components/UI';
import { useDeriv } from '../app/DerivContext';
import { connectDerivToken, createDerivDemoAccount, isVirtualAccount, listDerivAccounts, type DerivAccount } from '../lib/deriv-auth';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { useNotice } from '../app/Notice';

const formatBalance = (message: Record<string, unknown> | null) => {
  const balance = message?.balance as { balance?: number; currency?: string } | undefined;
  if (!balance || typeof balance.balance !== 'number') return '—';
  return `${balance.currency ?? 'USD'} ${balance.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
// Deriv reports account_type as "demo" | "real"; demo IDs look like DOT9000…, legacy virtual IDs like VRTC….
const accountMode = (account: DerivAccount) => isVirtualAccount(account) ? 'VIRTUAL' : 'REAL';
const supportedAccount = (account: DerivAccount) => (account.currency ?? 'USD') === 'USD' && (account.status ?? 'active') === 'active';
const TOKEN_SHAPE = /^pat_[A-Za-z0-9]{16,128}$/;

export function DerivConnectPage() {
  const { accounts, activeAccount, connected, balance, connectAccount, disconnect, setAccounts } = useDeriv();
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const notify = useNotice();
  const [token, setToken] = useState('');
  const [kesPerUsd, setKesPerUsd] = useState('129.45');
  const restored = useRef(false);
  const balanceValue = (balance?.balance as { balance?: number } | undefined)?.balance;

  const connect = useCallback(async (account: DerivAccount) => {
    setBusy(true); setError('');
    try { await connectAccount(account); notify(`Connected ${accountMode(account) === 'VIRTUAL' ? 'virtual' : 'real'} account ${account.account_id}.`); }
    catch (e) { setError(e instanceof Error ? e.message : 'Deriv connection failed.'); }
    finally { setBusy(false); }
  }, [connectAccount, notify]);

  // After a token is accepted, connect straight away when the choice is obvious (a single usable account, or one virtual account).
  const autoConnect = useCallback(async (list: DerivAccount[]) => {
    const usable = list.filter(supportedAccount);
    const virtual = usable.filter(account => accountMode(account) === 'VIRTUAL');
    const pick = usable.length === 1 ? usable[0] : virtual.length === 1 ? virtual[0] : null;
    if (pick) await connect(pick);
  }, [connect]);

  // Restore the account list after a refresh if a token was connected earlier (token stays server-side).
  useEffect(() => {
    if (restored.current || !supabase || accounts.length || connected) return;
    restored.current = true;
    void listDerivAccounts().then(list => { if (list.length) setAccounts(list); }).catch(() => undefined);
  }, [accounts.length, connected, setAccounts]);

  const submitToken = async () => {
    const value = token.trim();
    if (!TOKEN_SHAPE.test(value)) { setError('Paste the full Deriv API token. It starts with pat_.'); return; }
    setBusy(true); setError('');
    try {
      const list = await connectDerivToken(value);
      setToken('');
      setAccounts(list);
      if (!list.length) { setError('The token is valid but has no trading accounts yet. Create a demo account below.'); return; }
      notify('Deriv token accepted.');
      await autoConnect(list);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not verify that Deriv token.'); }
    finally { setBusy(false); }
  };
  const makeDemo = async () => {
    setBusy(true); setError('');
    try { const list = await createDerivDemoAccount(); setAccounts(list); await autoConnect(list); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not create a demo account.'); }
    finally { setBusy(false); }
  };
  const signOut = async () => { setBusy(true); try { await disconnect(); } catch (e) { setError(e instanceof Error ? e.message : 'Disconnect failed.'); } finally { setBusy(false); } };
  const hasToken = accounts.length > 0;

  return <><PageHeading eyebrow="DERIV ACCOUNT LINK" title="Connect Deriv" subtitle="Authorize inside KAVEX with a Deriv API token. Start with a virtual account. KAVEX never holds your Deriv funds." action={<Badge tone={connected ? 'green' : 'amber'}>{connected ? 'WebSocket connected' : 'Not connected'}</Badge>} />
    <div className="warning-box"><ShieldCheck size={17}/><span>Create the token in your Deriv account (Settings → API token) with the Read and Trade scopes only. Never enable Payments or Admin. You can revoke it in Deriv at any time.</span></div>
    {!supabaseConfigured && <div className="warning-box"><span>Supabase browser configuration is missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then sign in before connecting.</span></div>}
    {error && <div className="warning-box" role="alert"><span>{error}</span></div>}
    <div className="portfolio-grid"><Card className="cashier-card"><div className="cashier-form"><div className="cashier-intro"><span className="cashier-icon"><KeyRound size={18}/></span><div><h2>Paste your Deriv API token</h2><p>The token is checked with Deriv, then stored encrypted on the server. It is never kept in your browser and your Deriv password is never needed.</p></div></div>
      <label className="form-label" htmlFor="deriv-token">DERIV API TOKEN</label>
      <input id="deriv-token" type="password" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="pat_…" value={token} onChange={event => setToken(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !busy) void submitToken(); }} />
      <Button onClick={() => void submitToken()} disabled={busy || !supabaseConfigured || !token.trim()}>{busy ? 'Connecting…' : 'Connect Deriv'}</Button>
      {hasToken && !connected && <Button variant="secondary" onClick={() => void makeDemo()} disabled={busy}>Create a demo account</Button>}
      <p className="form-disclaimer"><ShieldCheck size={13}/> Trading uses a short-lived, single-use WebSocket session issued per account.</p><Link to="/settings" className="text-link"><ArrowLeft size={13}/> Back to settings</Link></div></Card>
      <Card className="wallet-side"><div className="panel-top"><h2>Deriv accounts</h2><Badge tone="amber">Choose virtual first</Badge></div>{activeAccount && connected ? <><div className="balance-total"><div className="balance-symbol"><Wallet size={18}/></div><div><span>{accountMode(activeAccount)} · {activeAccount.currency ?? 'Account currency'}</span><b>{formatBalance(balance)}</b><small>{activeAccount.account_id}</small></div><Button variant="secondary" onClick={() => void signOut()} disabled={busy}><Unplug size={14}/> Disconnect</Button></div><div className="conversion-card"><div className="conversion-row"><span>Editable KES/USD estimate</span><b>{Number(kesPerUsd) > 0 && typeof balanceValue === 'number' ? `KSh ${(balanceValue * Number(kesPerUsd)).toLocaleString('en-KE', { maximumFractionDigits: 2 })}` : '—'}</b></div><label className="form-label">KES PER USD · NOT A LIVE FX QUOTE</label><div className="input-with-suffix"><input type="number" min="0.01" step="0.01" value={kesPerUsd} onChange={event => setKesPerUsd(event.target.value)}/><span>KES/USD</span></div><small className="input-hint">Enter a rate yourself. KAVEX does not provide exchange rates or execute conversion.</small></div></> : accounts.length ? <div className="integration-list">{accounts.map(account => <div className="integration-row" key={account.account_id}><span className={`integration-light ${accountMode(account) === 'VIRTUAL' ? 'green' : 'amber'}`}/><div><b>{accountMode(account)} · {account.currency ?? '—'}</b><small>{account.account_id}{!supportedAccount(account) ? ' · KAVEX supports active USD accounts only' : ''}</small></div><Button variant="secondary" onClick={() => void connect(account)} disabled={busy || !supportedAccount(account)}>{busy ? <LoaderCircle size={14}/> : 'Connect'}</Button></div>)}</div> : <div className="empty-state"><Wallet size={20}/><b>No Deriv account linked</b><span>Paste your Deriv API token to list your accounts.</span></div>}</Card></div>
    <div className="table-note"><span>KAVEX does not handle deposits, withdrawals, or KES conversion. Funding and payout options depend on your Deriv account and location.</span><a className="text-link" href="https://app.deriv.com/cashier" target="_blank" rel="noreferrer">Open Deriv's official cashier <ExternalLink size={13}/></a></div>
  </>;
}

/** Old OAuth callback URL: kept so any bookmarked or registered link lands on the in-app connect page instead of a 404. */
export function DerivCallbackPage() { return <Navigate to="/connect-deriv" replace />; }
