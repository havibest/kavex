import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, LoaderCircle, ShieldCheck, Unplug, Wallet } from 'lucide-react';
import { Badge, Button, Card, PageHeading } from '../components/UI';
import { useDeriv } from '../app/DerivContext';
import { beginDerivOAuth, completeDerivOAuth, type DerivAccount } from '../lib/deriv-auth';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { useNotice } from '../app/Notice';

const formatBalance = (message: Record<string, unknown> | null) => {
  const balance = message?.balance as { balance?: number; currency?: string } | undefined;
  if (!balance || typeof balance.balance !== 'number') return '—';
  return `${balance.currency ?? 'USD'} ${balance.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const accountMode = (account: DerivAccount) => /VRTC|virtual|demo/i.test(`${account.account_id} ${account.account_type ?? ''} ${account.status ?? ''}`) ? 'VIRTUAL' : 'REAL';
const supportedUsdAccount = (account: DerivAccount) => account.currency === 'USD' && /^(VRTC|CR)/i.test(account.account_id);

export function DerivConnectPage() {
  const { accounts, activeAccount, connected, balance, connectAccount, disconnect } = useDeriv();
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const notify = useNotice();
  const [kesPerUsd, setKesPerUsd] = useState('129.45');
  const balanceValue = (balance?.balance as { balance?: number } | undefined)?.balance;
  const start = async () => { setBusy(true); setError(''); try { await beginDerivOAuth(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not start Deriv OAuth.'); setBusy(false); } };
  const connect = async (account: DerivAccount) => { setBusy(true); setError(''); try { await connectAccount(account); notify('Connected to Deriv account using a short-lived WebSocket OTP.'); } catch (e) { setError(e instanceof Error ? e.message : 'Deriv connection failed.'); } finally { setBusy(false); } };
  const signOut = async () => { setBusy(true); try { await disconnect(); } catch (e) { setError(e instanceof Error ? e.message : 'Disconnect failed.'); } finally { setBusy(false); } };
  return <><PageHeading eyebrow="DERIV ACCOUNT LINK" title="Connect Deriv" subtitle="Connect a Deriv virtual account first. KAVEX never receives or holds your Deriv funds." action={<Badge tone={connected ? 'green' : 'amber'}>{connected ? 'WebSocket connected' : 'Not connected'}</Badge>} />
    <div className="warning-box"><ShieldCheck size={17}/><span>OAuth needs a Deriv-registered client ID and an exactly allowlisted HTTPS callback. Connection provides account access only; it does not authorize KAVEX to trade without explicit controls.</span></div>
    {!supabaseConfigured && <div className="warning-box"><span>Supabase browser configuration is missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then sign in before connecting.</span></div>}
    {error && <div className="warning-box" role="alert"><span>{error}</span></div>}
    <div className="portfolio-grid"><Card className="cashier-card"><div className="cashier-form"><div className="cashier-intro"><span className="cashier-icon"><ExternalLink size={18}/></span><div><h2>Authorize through Deriv</h2><p>KAVEX redirects you to Deriv's official sign-in and consent page. Your Deriv password is never entered on KAVEX.</p></div></div><Button onClick={start} disabled={busy || !supabaseConfigured}>{busy ? 'Connecting…' : 'Connect Deriv with OAuth'}</Button><p className="form-disclaimer"><ShieldCheck size={13}/> KAVEX uses the registered OAuth scope `trade`; access token exchange and OTP creation are handled server-side.</p><Link to="/settings" className="text-link"><ArrowLeft size={13}/> Back to settings</Link></div></Card>
      <Card className="wallet-side"><div className="panel-top"><h2>Deriv accounts</h2><Badge tone="amber">Choose virtual first</Badge></div>{activeAccount && connected ? <><div className="balance-total"><div className="balance-symbol"><Wallet size={18}/></div><div><span>{accountMode(activeAccount)} · {activeAccount.currency ?? 'Account currency'}</span><b>{formatBalance(balance)}</b><small>{activeAccount.account_id}</small></div><Button variant="secondary" onClick={signOut} disabled={busy}><Unplug size={14}/> Disconnect</Button></div><div className="conversion-card"><div className="conversion-row"><span>Editable KES/USD estimate</span><b>{Number(kesPerUsd) > 0 && typeof balanceValue === 'number' ? `KSh ${(balanceValue * Number(kesPerUsd)).toLocaleString('en-KE', { maximumFractionDigits: 2 })}` : '—'}</b></div><label className="form-label">KES PER USD · NOT A LIVE FX QUOTE</label><div className="input-with-suffix"><input type="number" min="0.01" step="0.01" value={kesPerUsd} onChange={event => setKesPerUsd(event.target.value)}/><span>KES/USD</span></div><small className="input-hint">Enter a rate yourself. KAVEX does not provide exchange rates or execute conversion.</small></div></> : accounts.length ? <div className="integration-list">{accounts.map(account => <div className="integration-row" key={account.account_id}><span className={`integration-light ${accountMode(account) === 'VIRTUAL' ? 'green' : 'amber'}`}/><div><b>{accountMode(account)} · {account.currency ?? '—'}</b><small>{account.account_id}{!supportedUsdAccount(account) ? ' · KAVEX supports USD VRTC/CR accounts only' : ''}</small></div><Button variant="secondary" onClick={() => void connect(account)} disabled={busy || !supportedUsdAccount(account)}>{busy ? <LoaderCircle size={14}/> : 'Connect'}</Button></div>)}</div> : <div className="empty-state"><Wallet size={20}/><b>No Deriv account linked</b><span>Complete OAuth to list the accounts Deriv authorizes for this app.</span></div>}</Card></div>
    <div className="table-note"><span>KAVEX does not handle deposits, withdrawals, or KES conversion. Funding and payout options depend on your Deriv account and location.</span><a className="text-link" href="https://app.deriv.com/cashier" target="_blank" rel="noreferrer">Open Deriv's official cashier <ExternalLink size={13}/></a></div>
  </>;
}

export function DerivCallbackPage() {
  const { setAccounts } = useDeriv(); const navigate = useNavigate(); const [message, setMessage] = useState('Checking OAuth response…');
  useEffect(() => {
    let cancelled = false;
    void completeDerivOAuth().then(accounts => {
      if (cancelled) return;
      setAccounts(accounts);
      window.history.replaceState({}, document.title, '/deriv/callback');
      setMessage(accounts.length ? 'Deriv connected. Select an account to open its market-data WebSocket.' : 'OAuth succeeded but no authorized accounts were returned.');
      window.setTimeout(() => navigate('/connect-deriv', { replace: true }), 1200);
    }).catch(error => { if (!cancelled) setMessage(error instanceof Error ? error.message : 'Deriv OAuth failed.'); });
    return () => { cancelled = true; };
  }, [navigate, setAccounts]);
  return <div className="auth-page"><Card className="auth-card"><span className="eyebrow">DERIV OAUTH CALLBACK</span><h1>{message}</h1><p>OAuth state is validated before the code is exchanged by the server.</p>{!supabase && <Link to="/sign-in" className="text-link">Sign in to KAVEX and retry</Link>}</Card></div>;
}
