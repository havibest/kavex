import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, LoaderCircle, ShieldCheck, Unplug, Wallet } from 'lucide-react';
import { Badge, Button, Card, PageHeading } from '../components/UI';
import { useDeriv } from '../app/DerivContext';
import { beginDerivOAuth, completeDerivOAuth, isVirtualAccount, listDerivAccounts, type DerivAccount, type DerivOAuthFlow } from '../lib/deriv-auth';
import { getRuntimeConfig } from '../lib/runtime-config';
import { supabaseConfigured } from '../lib/supabase';

const CASHIER_URL = 'https://app.deriv.com/cashier';
const formatBalance = (message: Record<string, unknown> | null) => {
  const balance = message?.balance as { balance?: number; currency?: string } | undefined;
  if (!balance || typeof balance.balance !== 'number') return '—';
  return `${balance.currency ?? 'USD'} ${balance.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const accountMode = (account: DerivAccount) => isVirtualAccount(account) ? 'VIRTUAL' : 'REAL';
const supportedAccount = (account: DerivAccount) => (account.currency ?? 'USD') === 'USD' && (account.status ?? 'active') === 'active';
const accountToAutoConnect = (list: DerivAccount[]) => {
  const usable = list.filter(supportedAccount);
  const virtual = usable.filter(account => accountMode(account) === 'VIRTUAL');
  return usable.length === 1 ? usable[0] : virtual.length === 1 ? virtual[0] : null;
};

export function DerivConnectPage() {
  const { accounts, activeAccount, connected, balance, connectAccount, disconnect, setAccounts } = useDeriv();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [kesPerUsd, setKesPerUsd] = useState('129.45');
  const restored = useRef(false);
  const popupRef = useRef<Window | null>(null);
  const popupMonitorRef = useRef<number | null>(null);
  const expectedStateRef = useRef('');
  const balanceValue = (balance?.balance as { balance?: number } | undefined)?.balance;
  const runtimeConfig = getRuntimeConfig();
  const hasPartnerReferral = Boolean(runtimeConfig.DERIV_PARTNER_LINK);
  const derivOAuthConfigured = Boolean(runtimeConfig.DERIV_OAUTH_CLIENT_ID && runtimeConfig.DERIV_OAUTH_REDIRECT_URI);

  const connect = useCallback(async (account: DerivAccount) => {
    setBusy(true); setError('');
    try { await connectAccount(account); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Deriv connection failed.'); }
    finally { setBusy(false); }
  }, [connectAccount]);

  useEffect(() => {
    if (restored.current || !supabaseConfigured || accounts.length || connected) return;
    restored.current = true;
    void listDerivAccounts().then(async list => {
      if (!list.length) return;
      setAccounts(list);
      const pick = accountToAutoConnect(list);
      if (pick) {
        try { await connectAccount(pick); } catch { /* Keep the linked account visible so the customer can retry. */ }
      }
    }).catch(() => undefined);
  }, [accounts.length, connected, connectAccount, setAccounts]);

  useEffect(() => {
    const handleResult = (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      const result = data as { type?: unknown; state?: unknown; error?: unknown; accounts?: unknown };
      if (result.type !== 'kavex:deriv-oauth' || result.state !== expectedStateRef.current) return;
      if (popupMonitorRef.current !== null) window.clearInterval(popupMonitorRef.current);
      popupMonitorRef.current = null;
      const popup = popupRef.current;
      popupRef.current = null;
      if (popup && !popup.closed) popup.close();
      expectedStateRef.current = '';
      if (typeof result.error === 'string') {
        setError(result.error);
        setBusy(false);
        return;
      }
      const nextAccounts = Array.isArray(result.accounts) ? result.accounts as DerivAccount[] : [];
      setAccounts(nextAccounts);
      const pick = accountToAutoConnect(nextAccounts);
      if (pick) void connect(pick);
      else {
        setError(nextAccounts.length ? 'Deriv authorized access, but no supported USD account was found.' : 'Deriv authorized access but returned no accounts. Check your Deriv account and try again.');
        setBusy(false);
      }
    };
    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== popupRef.current) return;
      handleResult(event.data);
    };
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('kavex-deriv-oauth') : null;
    if (channel) channel.onmessage = event => handleResult(event.data);
    window.addEventListener('message', onWindowMessage);
    return () => {
      window.removeEventListener('message', onWindowMessage);
      channel?.close();
      if (popupMonitorRef.current !== null) window.clearInterval(popupMonitorRef.current);
      popupMonitorRef.current = null;
      if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
      popupRef.current = null;
    };
  }, [connect, setAccounts]);

  const startOAuth = async (flow: DerivOAuthFlow) => {
    setError('');
    const popup = window.open('about:blank', '_blank', 'popup=yes,width=520,height=720');
    if (!popup) {
      setError('Your browser blocked the Deriv sign-in window. Allow popups for KAVEX and try again.');
      return;
    }
    popupRef.current = popup;
    setBusy(true);
    const monitor = window.setInterval(() => {
      if (!popup.closed) return;
      window.clearInterval(monitor);
      if (popupMonitorRef.current === monitor) popupMonitorRef.current = null;
      if (popupRef.current !== popup) return;
      popupRef.current = null;
      expectedStateRef.current = '';
      void listDerivAccounts().then(list => {
        if (!list.length) {
          setError('The Deriv window closed before authorization was completed. Start again when ready.');
          setBusy(false);
          return;
        }
        setAccounts(list);
        const pick = accountToAutoConnect(list);
        if (pick) void connect(pick);
        else setBusy(false);
      }).catch(caught => {
        setError(caught instanceof Error ? caught.message : 'Could not check the Deriv connection.');
        setBusy(false);
      });
    }, 500);
    popupMonitorRef.current = monitor;
    try {
      const url = await beginDerivOAuth(flow);
      expectedStateRef.current = new URL(url).searchParams.get('state') ?? '';
      if (!popup.closed) popup.location.replace(url);
    } catch (caught) {
      window.clearInterval(monitor);
      popupMonitorRef.current = null;
      popupRef.current = null;
      expectedStateRef.current = '';
      if (!popup.closed) popup.close();
      setError(caught instanceof Error ? caught.message : 'Could not start Deriv authorization.');
      setBusy(false);
    }
  };
  const disconnectAccount = async () => {
    setBusy(true); setError('');
    try { await disconnect(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Disconnect failed.'); }
    finally { setBusy(false); }
  };

  return <>
    <PageHeading eyebrow="DERIV ACCOUNT LINK" title="Connect Deriv" subtitle="Sign in or create your account in Deriv’s secure window. This KAVEX tab stays open while you approve Trade access." action={<Badge tone={connected ? 'green' : 'amber'}>{connected ? 'WebSocket connected' : 'Not connected'}</Badge>} />
    <div className="warning-box"><ShieldCheck size={17}/><span>Deriv securely handles your password, sign-up and consent in a separate window; KAVEX never receives your password or a personal API token. KAVEX requests Trade access only. Funding stays in Deriv’s official cashier.</span></div>
    {!supabaseConfigured && <div className="warning-box"><span>KAVEX sign-in is not configured, so account linking is unavailable.</span></div>}
    {supabaseConfigured && !derivOAuthConfigured && <div className="warning-box"><span>Deriv sign-in is being prepared. The Web-based OAuth app client ID must be configured before account linking can start.</span></div>}
    {error && <div className="warning-box" role="alert"><span>{error}</span></div>}
    <div className="portfolio-grid">
      <Card className="cashier-card"><div className="cashier-form">
        <div className="cashier-intro"><span className="cashier-icon"><ShieldCheck size={18}/></span><div><h2>One secure connection</h2><p>Choose an action. Deriv opens in a separate secure window while this KAVEX page remains open.</p></div></div>
        <Button onClick={() => void startOAuth('login')} disabled={busy || !supabaseConfigured || !derivOAuthConfigured}>{busy ? 'Waiting for Deriv…' : 'Sign in with Deriv'}</Button>
        <Button variant="secondary" onClick={() => void startOAuth('signup')} disabled={busy || !supabaseConfigured || !derivOAuthConfigured}>Create a Deriv account</Button>
        {hasPartnerReferral && <p className="form-disclaimer">Affiliate disclosure: creating a Deriv account through this sign-up link may attribute your referral to KAVEX. KAVEX may receive affiliate compensation if referred customers trade. This does not change Deriv’s terms or trading risks.</p>}
        <p className="form-disclaimer"><ShieldCheck size={13}/> KAVEX receives a server-stored OAuth access token; it never receives your Deriv password. Access expires and can require reconnecting.</p>
        {accounts.length > 0 && <a className="text-link" href={CASHIER_URL} target="_blank" rel="noreferrer">Fund your account in Deriv’s official cashier <ExternalLink size={13}/></a>}
        <Link to="/settings" className="text-link"><ArrowLeft size={13}/> Back to settings</Link>
      </div></Card>
      <Card className="wallet-side"><div className="panel-top"><h2>Deriv accounts</h2><Badge tone="amber">Choose virtual first</Badge></div>
        {activeAccount && connected ? <>
          <div className="balance-total"><div className="balance-symbol"><Wallet size={18}/></div><div><span>{accountMode(activeAccount)} · {activeAccount.currency ?? 'Account currency'}</span><b>{formatBalance(balance)}</b><small>{activeAccount.account_id}</small></div><Button variant="secondary" onClick={() => void disconnectAccount()} disabled={busy}><Unplug size={14}/> Disconnect</Button></div>
          <div className="conversion-card"><div className="conversion-row"><span>Editable KES/USD estimate</span><b>{Number(kesPerUsd) > 0 && typeof balanceValue === 'number' ? `KSh ${(balanceValue * Number(kesPerUsd)).toLocaleString('en-KE', { maximumFractionDigits: 2 })}` : '—'}</b></div><label className="form-label">KES PER USD · NOT A LIVE FX QUOTE</label><div className="input-with-suffix"><input type="number" min="0.01" step="0.01" value={kesPerUsd} onChange={event => setKesPerUsd(event.target.value)}/><span>KES/USD</span></div><small className="input-hint">Enter a rate yourself. KAVEX does not provide exchange rates or execute conversion.</small></div>
          <p className="form-disclaimer">Disconnecting removes KAVEX’s stored connection. To revoke provider authorization immediately, manage connected apps in your Deriv account.</p>
        </> : accounts.length ? <div className="integration-list">{accounts.map(account => <div className="integration-row" key={account.account_id}><span className={`integration-light ${accountMode(account) === 'VIRTUAL' ? 'green' : 'amber'}`}/><div><b>{accountMode(account)} · {account.currency ?? '—'}</b><small>{account.account_id}{!supportedAccount(account) ? ' · KAVEX supports active USD accounts only' : ''}</small></div><Button variant="secondary" onClick={() => void connect(account)} disabled={busy || !supportedAccount(account)}>{busy ? <LoaderCircle size={14}/> : 'Connect'}</Button></div>)}</div> : <div className="empty-state"><Wallet size={20}/><b>No Deriv account linked</b><span>Use either button to securely connect or create your Deriv account.</span></div>}
      </Card>
    </div>
    <div className="table-note"><span>KAVEX does not process deposits or withdrawals. You complete and approve any funding directly with Deriv.</span><a className="text-link" href={CASHIER_URL} target="_blank" rel="noreferrer">Open Deriv’s official cashier <ExternalLink size={13}/></a></div>
  </>;
}

export function DerivCallbackPage() {
  const { connectAccount, setAccounts } = useDeriv();
  const navigate = useNavigate();
  const handled = useRef(false);
  const [status, setStatus] = useState('Confirming your Deriv connection…');
  const [error, setError] = useState('');
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const callbackUrl = new URL(window.location.href);
    const code = callbackUrl.searchParams.get('code');
    const state = callbackUrl.searchParams.get('state');
    const providerError = callbackUrl.searchParams.get('error');
    window.history.replaceState({}, document.title, callbackUrl.pathname);

    if (providerError) {
      const message = 'Deriv authorization was cancelled or could not be completed. No account was connected.';
      setError(message);
      if (state && window.opener && window.opener !== window) {
        window.opener.postMessage({ type: 'kavex:deriv-oauth', state, error: message }, window.location.origin);
        window.close();
        return;
      }
      if (state && typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('kavex-deriv-oauth');
        channel.postMessage({ type: 'kavex:deriv-oauth', state, error: message });
        channel.close();
        window.close();
        return;
      }
      setError(message);
      return;
    }
    if (!code || !state) {
      setError('The Deriv response was incomplete. Start the connection again.');
      return;
    }

    const confirmationTimeout = window.setTimeout(() => {
      setError('Deriv is taking longer than expected to confirm. Return to KAVEX and check your account before trying again.');
    }, 20_000);
    void completeDerivOAuth(code, state).then(async list => {
      setError('');
      setCompleted(true);
      setAccounts(list);
      setStatus('Deriv connection confirmed. Return to your KAVEX tab if this window does not close.');
      const result = { type: 'kavex:deriv-oauth', state, accounts: list };
      if (window.opener && window.opener !== window) {
        window.opener.postMessage(result, window.location.origin);
        window.close();
        return;
      }
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('kavex-deriv-oauth');
        channel.postMessage(result);
        channel.close();
        window.close();
        return;
      }
      setAccounts(list);
      const pick = accountToAutoConnect(list);
      if (pick) {
        setStatus('Connection approved. Loading your account dashboard…');
        try { await connectAccount(pick); } catch { /* The customer can select or retry on the connection page. */ }
      }
      navigate('/connect-deriv', { replace: true });
    }).catch(caught => {
      const message = caught instanceof Error ? caught.message : 'Could not complete the Deriv connection.';
      setError(message);
      if (window.opener && window.opener !== window) {
        window.opener.postMessage({ type: 'kavex:deriv-oauth', state, error: message }, window.location.origin);
        window.close();
        return;
      }
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('kavex-deriv-oauth');
        channel.postMessage({ type: 'kavex:deriv-oauth', state, error: message });
        channel.close();
        window.close();
        return;
      }
      setError(message);
    }).finally(() => window.clearTimeout(confirmationTimeout));
  }, [connectAccount, navigate, setAccounts]);

  return <main className="auth-page"><Card className="auth-card"><span className="eyebrow">DERIV CONNECTION</span><h1>{error ? 'Connection not completed' : completed ? 'Deriv connection confirmed' : 'Connecting securely'}</h1><p role={error ? 'alert' : 'status'}>{error || status}</p>{(error || completed) && <Link to="/connect-deriv" className="text-link">{error ? 'Return to Connect Deriv' : 'Continue in KAVEX'}</Link>}</Card></main>;
}
