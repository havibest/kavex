import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Activity, ArrowDownLeft, ArrowRight, Bot, ExternalLink, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { Badge, Button, Card, Metric, PageHeading, SectionHeader } from '../components/UI';
import { DerivMarketPanel } from '../components/DerivMarketPanel';
import { useDeriv } from '../app/DerivContext';
import { DERIV_PUBLIC_WS, DerivClient, type DerivMessage } from '../lib/deriv';
import { isVirtualAccount, type DerivAccount } from '../lib/deriv-auth';

const CASHIER_URL = 'https://app.deriv.com/cashier';
type Row = Record<string, unknown>;
type SymbolRow = { symbol: string; display_name?: string; market?: string; submarket?: string; currency?: string };
type ProposalData = { id?: string; ask_price?: number; payout?: number; longcode?: string; spot?: number; display_value?: number };
const balanceNumber = (message: DerivMessage | null) => {
  const value = (message?.balance as { balance?: unknown } | undefined)?.balance;
  return typeof value === 'number' ? value : null;
};
const currencyOf = (message: DerivMessage | null) => {
  const value = (message?.balance as { currency?: unknown } | undefined)?.currency;
  return typeof value === 'string' ? value : 'USD';
};
const money = (value: unknown, currency = 'USD') => typeof value === 'number' && Number.isFinite(value)
  ? `${currency} ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';
const accountMode = (account: DerivAccount | null) => isVirtualAccount(account) ? 'VIRTUAL' : 'REAL';
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Trading-account request failed.';
const contractsFrom = (message: DerivMessage | null): Row[] => {
  const portfolio = message?.portfolio as { contracts?: unknown } | undefined;
  return Array.isArray(portfolio?.contracts) ? portfolio.contracts as Row[] : [];
};
const identity = (row: Row) => {
  const id = Number(row.contract_id);
  return Number.isFinite(id) ? id : 0;
};
const transactionAction = (row: Row) => String(row.action ?? row.action_type ?? '').toLowerCase();
const transactionIdentity = (row: Row) => String(row.transaction_id ?? row.id ?? `${transactionAction(row)}-${row.transaction_time ?? ''}-${row.amount ?? ''}`);

export function LiveDashboardPage() {
  const { activeAccount, connected, balance } = useDeriv();
  const amount = balanceNumber(balance);
  const currency = currencyOf(balance);
  return <>
    <PageHeading eyebrow="ACCOUNT OVERVIEW" title="KAVEX Trader" subtitle="Account information comes from your connected trading account. KAVEX does not hold your funds." action={<Link to={connected ? '/trade/R_100' : '/connect-deriv'} className="btn btn-primary">{connected ? 'Open trade ticket' : 'Connect account'} <ArrowRight size={14}/></Link>} />
    <div className="metrics-grid three">
      <Metric label="Account balance" value={amount === null ? '—' : money(amount, currency)} detail={connected ? `${accountMode(activeAccount)} account · live stream` : 'Not connected'} icon={<Wallet size={17}/>} />
      <Metric label="Account connection" value={connected ? 'Connected' : 'Disconnected'} detail={activeAccount?.account_id ?? 'Connect a trading account to load private data'} icon={<Activity size={17}/>} tone={connected ? 'green' : 'amber'} />
      <Metric label="Automated trading" value="Disabled" detail="No background strategy execution" icon={<Bot size={17}/>} tone="violet" />
    </div>
    {!connected && <div className="warning-box"><ShieldCheck size={17}/><span>Connect a supported virtual account first. The dashboard will not substitute sample balances or positions.</span></div>}
    {connected && <Card><SectionHeader title="Connected account"/><div className="table-note"><span>{accountMode(activeAccount)} · {activeAccount?.currency ?? currency} · account {activeAccount?.account_id}</span><Link to="/portfolio" className="text-link">View positions and history <ArrowRight size={13}/></Link></div></Card>}
    <DerivMarketPanel />
    <div className="quick-actions">
      <Link to="/markets" className="quick-action"><span className="quick-icon cyan-bg"><Activity size={18}/></span><div><b>Live markets</b><small>Public market symbols, quotes and candles</small></div><ArrowRight size={15}/></Link>
      <Link to="/portfolio" className="quick-action"><span className="quick-icon violet-bg"><Wallet size={18}/></span><div><b>Portfolio and trade history</b><small>Read-only live account views</small></div><ArrowRight size={15}/></Link>
      <Link to="/ai-trading" className="quick-action"><span className="quick-icon green-bg"><Bot size={18}/></span><div><b>AI and risk controls</b><small>Automation remains disabled</small></div><ArrowRight size={15}/></Link>
    </div>
  </>;
}

export function LiveMarketsPage() {
  return <><PageHeading eyebrow="LIVE MARKETS" title="Markets" subtitle="Live public market data. Availability depends on the selected instrument and provider service." action={<Badge tone="cyan">Public feed</Badge>}/><DerivMarketPanel/><Card><SectionHeader title="Market data handling"/><p className="table-note">Quotes and candles are held temporarily in this browser session only. KAVEX does not save market data, account values, contracts or derived signals to Supabase.</p></Card></>;
}

export function LiveTradingPage() {
  const { symbol: routeSymbol } = useParams();
  const { client, connected, activeAccount, balance } = useDeriv();
  const [symbols, setSymbols] = useState<SymbolRow[]>([]);
  const [symbol, setSymbol] = useState(routeSymbol ? decodeURIComponent(routeSymbol) : '');
  const [contractType, setContractType] = useState<'CALL' | 'PUT'>('CALL');
  const [duration, setDuration] = useState('1');
  const [amount, setAmount] = useState('1');
  const [maxStake, setMaxStake] = useState('1');
  const [dailyLossLimit, setDailyLossLimit] = useState('10');
  const [proposal, setProposal] = useState<ProposalData | null>(null);
  const [proposalExpiry, setProposalExpiry] = useState(0);
  const [realConfirmation, setRealConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isReal = accountMode(activeAccount) === 'REAL';
  const stake = Number(amount);
  const cap = Number(maxStake);
  const balanceValue = balanceNumber(balance);

  useEffect(() => {
    let active = true;
    const publicClient = new DerivClient(DERIV_PUBLIC_WS);
    void publicClient.connect().then(() => publicClient.activeSymbols()).then(message => {
      const list = message.active_symbols;
      if (!active || !Array.isArray(list)) return;
      const next = (list as SymbolRow[]).filter(item => typeof item.symbol === 'string');
      setSymbols(next);
      setSymbol(current => next.some(item => item.symbol === current) ? current : (next[0]?.symbol ?? ''));
    }).catch(() => { if (active) setError('Could not load instruments. Try again when the public feed is available.'); });
    return () => { active = false; publicClient.disconnect(); };
  }, []);

  const selected = useMemo(() => symbols.find(item => item.symbol === symbol), [symbols, symbol]);
  const requestProposal = async () => {
    setError(''); setNotice(''); setProposal(null); setRealConfirmation('');
    if (!client || !connected) { setError('Connect a trading account before requesting a proposal.'); return; }
    if (!symbol || !Number.isFinite(stake) || stake <= 0 || !Number.isFinite(cap) || cap <= 0) { setError('Enter a valid stake and a positive per-trade cap.'); return; }
    if (stake > cap) { setError('Stake exceeds the per-trade cap entered on this screen.'); return; }
    if (balanceValue !== null && stake > balanceValue) { setError('Stake exceeds the latest displayed account balance.'); return; }
    setBusy(true);
    try {
      const response = await client.proposal({ amount: stake, basis: 'stake', contractType, currency: activeAccount?.currency ?? 'USD', duration: Number(duration), durationUnit: 'm', symbol });
      const data = response.proposal as ProposalData | undefined;
      if (!data?.id || typeof data.ask_price !== 'number') throw new Error('The account provider did not return a usable price proposal.');
      setProposal(data); setProposalExpiry(Date.now() + 30_000);
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusy(false); }
  };
  const executeBuy = async () => {
    if (!client || !proposal?.id || typeof proposal.ask_price !== 'number') return;
    if (Date.now() > proposalExpiry) { setProposal(null); setError('Proposal expired. Request a fresh price before buying.'); return; }
    if (isReal && realConfirmation.trim() !== 'BUY') { setError('Type BUY to confirm a real-money order.'); return; }
    const message = `Place ${contractType === 'CALL' ? 'Rise' : 'Fall'} on ${symbol} for ${money(stake, activeAccount?.currency ?? 'USD')} using the ${accountMode(activeAccount)} account? The maximum stake at risk is the full stake.`;
    if (!window.confirm(message)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await client.buy(proposal.id, proposal.ask_price);
      const buy = response.buy as { contract_id?: number; buy_price?: number; payout?: number } | undefined;
      setNotice(`Order accepted${buy?.contract_id ? ` · contract ${buy.contract_id}` : ''}. Open the portfolio to monitor it.`);
      setProposal(null); setRealConfirmation('');
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusy(false); }
  };

  return <>
    <PageHeading eyebrow="OPTIONS · MANUAL ORDER" title="Trade" subtitle="Request a live proposal, review the contract terms, then explicitly confirm. KAVEX never places orders automatically." action={<Badge tone={connected ? (isReal ? 'amber' : 'green') : 'neutral'}>{connected ? `${accountMode(activeAccount)} · ${activeAccount?.currency ?? 'USD'}` : 'Not connected'}</Badge>}/>
    {!connected && <div className="warning-box"><ShieldCheck size={17}/><span>Live trading requires an authorized account session. <Link className="text-link" to="/connect-deriv">Connect account</Link> before continuing.</span></div>}
    {isReal && connected && <div className="warning-box"><ShieldCheck size={17}/><span>REAL account selected. Contracts can lose the entire stake. Verify every term and account before confirming.</span></div>}
    <div className="terminal-layout"><div className="terminal-main">
      <Card className="order-ticket"><SectionHeader title="Contract proposal" action={<Badge tone="cyan">Live price</Badge>}/>
        <label className="form-label" htmlFor="deriv-symbol">MARKET</label><select id="deriv-symbol" className="form-input" value={symbol} onChange={event => { setSymbol(event.target.value); setProposal(null); }} disabled={!symbols.length}><option value="">{symbols.length ? 'Select instrument' : 'Loading instruments…'}</option>{symbols.map(item => <option key={item.symbol} value={item.symbol}>{item.display_name ?? item.symbol} · {item.symbol}</option>)}</select>
        <label className="form-label" htmlFor="deriv-direction">DIRECTION</label><select id="deriv-direction" className="form-input" value={contractType} onChange={event => { setContractType(event.target.value as 'CALL' | 'PUT'); setProposal(null); }}><option value="CALL">Rise (CALL)</option><option value="PUT">Fall (PUT)</option></select>
        <label className="form-label" htmlFor="deriv-duration">DURATION</label><select id="deriv-duration" className="form-input" value={duration} onChange={event => { setDuration(event.target.value); setProposal(null); }}><option value="1">1 minute</option><option value="2">2 minutes</option><option value="5">5 minutes</option><option value="10">10 minutes</option></select>
        <label className="form-label" htmlFor="deriv-stake">STAKE · MAX LOSS</label><input id="deriv-stake" className="form-input" type="number" min="0.01" step="0.01" value={amount} onChange={event => { setAmount(event.target.value); setProposal(null); }}/>
        <label className="form-label" htmlFor="deriv-max-stake">APP-LEVEL MAX STAKE PER TRADE</label><input id="deriv-max-stake" className="form-input" type="number" min="0.01" step="0.01" value={maxStake} onChange={event => setMaxStake(event.target.value)}/>
        <label className="form-label" htmlFor="deriv-daily-limit">DAILY LOSS LIMIT · APP DISPLAY ONLY</label><input id="deriv-daily-limit" className="form-input" type="number" min="0.01" step="0.01" value={dailyLossLimit} onChange={event => setDailyLossLimit(event.target.value)}/><small className="input-hint">Configured display threshold: {dailyLossLimit || '—'} {activeAccount?.currency ?? 'USD'} · not enforced against account losses.</small>
        <p className="form-disclaimer">Stake-cap and daily-limit values are browser-side preflight only, are not saved or server-enforced, and do not control other connected clients. Automated trading is disabled.</p>
        <Button onClick={() => void requestProposal()} disabled={busy || !connected || !selected || !Number.isFinite(stake) || stake <= 0}>{busy ? 'Requesting proposal…' : 'Get live proposal'}</Button>
      </Card>
      {proposal && <Card className="review-summary"><SectionHeader title="Review proposal" action={<Badge tone="amber">Expires in 30 sec</Badge>}/><div><span>Contract</span><b>{proposal.longcode ?? `${contractType} · ${selected?.display_name ?? symbol}`}</b></div><div><span>Stake at risk</span><b>{money(proposal.ask_price, activeAccount?.currency ?? 'USD')}</b></div><div><span>Potential payout</span><b>{money(proposal.payout, activeAccount?.currency ?? 'USD')}</b></div><div><span>Potential profit</span><b>{money(typeof proposal.payout === 'number' && typeof proposal.ask_price === 'number' ? proposal.payout - proposal.ask_price : undefined, activeAccount?.currency ?? 'USD')}</b></div><div><span>Account</span><b>{accountMode(activeAccount)} · {activeAccount?.account_id}</b></div>
        {isReal && <><label className="form-label" htmlFor="real-order-confirm">Type BUY to enable this real-money order</label><input id="real-order-confirm" className="form-input" value={realConfirmation} onChange={event => setRealConfirmation(event.target.value)}/></>}
        <div className="modal-actions"><Button variant="secondary" onClick={() => setProposal(null)}>Cancel proposal</Button><Button variant={isReal ? 'danger' : 'primary'} disabled={busy || (isReal && realConfirmation.trim() !== 'BUY')} onClick={() => void executeBuy()}>{busy ? 'Submitting…' : `Confirm ${isReal ? 'real' : 'virtual'} ${contractType === 'CALL' ? 'Rise' : 'Fall'} order`}</Button></div>
      </Card>}
      {error && <div className="warning-box" role="alert"><span>{error}</span></div>}{notice && <div className="card-note"><ShieldCheck size={14}/><span>{notice}</span></div>}
    </div><aside className="terminal-side"><Card><SectionHeader title="Connected account"/><div className="balance-total"><div className="balance-symbol"><Wallet size={18}/></div><div><span>{connected ? accountMode(activeAccount) : 'DISCONNECTED'} · {activeAccount?.currency ?? 'USD'}</span><b>{balance === null ? '—' : money(balanceValue, currencyOf(balance))}</b><small>{activeAccount?.account_id ?? 'No active account'}</small></div></div><Link to="/portfolio" className="text-link">Open portfolio <ArrowRight size={13}/></Link></Card>
      <Card><SectionHeader title="Risk and execution"/><p className="form-disclaimer">A binary contract's maximum loss is its stake. KAVEX does not provide a server-enforced daily-loss stop. You remain responsible for monitoring positions and can sell early only when the account provider offers that action.</p><Link to="/ai-trading" className="text-link">Risk controls and automation status <ArrowRight size={13}/></Link></Card>
      <Card><SectionHeader title="Funding"/><p className="form-disclaimer">Funding options are provided by your account provider, not KAVEX.</p><a className="text-link" href={CASHIER_URL} target="_blank" rel="noreferrer">Open official cashier <ExternalLink size={13}/></a></Card></aside></div>
  </>;
}

export function LivePortfolioPage() {
  const { client, connected, activeAccount } = useDeriv();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [refreshCount, setRefreshCount] = useState(0);
  const refresh = useCallback(() => setRefreshCount(value => value + 1), []);
  useEffect(() => {
    if (!client || !connected) { setRows([]); setLoading(false); setError(''); return; }
    let active = true;
    let stopStream: (() => void) | null = null;
    setLoading(true); setError('');
    void client.portfolio().then(message => {
      if (active) setRows(contractsFrom(message));
    }).catch(reason => { if (active) setError(errorText(reason)); }).finally(() => { if (active) setLoading(false); });
    void client.openContract(undefined, message => {
      if (!active) return;
      const contract = message.proposal_open_contract as Row | undefined;
      const id = contract ? identity(contract) : 0;
      if (!contract || !id) return;
      setRows(current => {
        if (contract.is_sold === 1 || contract.is_sold === true) return current.filter(row => identity(row) !== id);
        return current.some(row => identity(row) === id) ? current.map(row => identity(row) === id ? { ...row, ...contract } : row) : [...current, contract];
      });
    }).then(stop => { if (!active) stop(); else stopStream = stop; }).catch(reason => { if (active) setError(errorText(reason)); });
    return () => { active = false; stopStream?.(); };
  }, [client, connected, refreshCount]);
  const sell = async (row: Row) => {
    if (!client) return;
    const id = identity(row);
    if (!id || !window.confirm(`Sell open contract ${id} now? The account provider will return the current sell value, which may be less than the purchase price.`)) return;
    setError(''); setStatus('');
    try {
      const response = await client.sell(id, 0);
      const sold = response.sell as { sold_for?: number } | undefined;
      setStatus(`Sell request accepted for contract ${id}${typeof sold?.sold_for === 'number' ? ` · proceeds ${money(sold.sold_for, activeAccount?.currency ?? 'USD')}` : ''}.`);
      refresh();
    } catch (reason) { setError(errorText(reason)); }
  };
  return <><PageHeading eyebrow="ACCOUNT DATA" title="Portfolio" subtitle="Open positions are retrieved from your linked trading account and streamed while this page is open." action={<Button variant="secondary" onClick={refresh} disabled={!connected || loading}><RefreshCw size={14}/> Refresh</Button>}/>
    {!connected && <div className="warning-box"><span>Connect an account to load live positions. No sample holdings are displayed.</span><Link className="text-link" to="/connect-deriv">Connect account</Link></div>}
    <Card className="positions-card"><div className="panel-top"><SectionHeader title="Open contracts"/><Badge tone={connected ? 'green' : 'neutral'}>{connected ? 'Live account' : 'Disconnected'}</Badge></div>
      {error && <div className="warning-box" role="alert">{error}</div>}{status && <div className="card-note"><ShieldCheck size={14}/>{status}</div>}
      <div className="table-scroll"><table><thead><tr><th>CONTRACT</th><th>MARKET</th><th>TYPE</th><th>BUY PRICE</th><th>PAYOUT</th><th>PROFIT</th><th>STATUS</th><th/></tr></thead><tbody>{rows.map(row => <tr key={identity(row)}><td className="mono">{identity(row) || '—'}</td><td>{String(row.underlying ?? row.symbol ?? '—')}</td><td>{String(row.contract_type ?? '—')}</td><td className="mono">{money(row.buy_price, activeAccount?.currency ?? 'USD')}</td><td className="mono">{money(row.payout, activeAccount?.currency ?? 'USD')}</td><td className="mono">{money(row.profit, activeAccount?.currency ?? 'USD')}</td><td><Badge tone="cyan">{String(row.status ?? 'Open')}</Badge></td><td><Button variant="secondary" onClick={() => void sell(row)}>Sell</Button></td></tr>)}</tbody></table></div>
      {loading && <div className="table-note">Loading positions…</div>}{!loading && connected && rows.length === 0 && <div className="empty-state"><Wallet size={20}/><b>No open contracts</b><span>New positions on the connected account will appear here while the session is active.</span></div>}
      <div className="table-note"><span>Account content is displayed transiently and not saved to KAVEX storage.</span><span>{activeAccount?.account_id ?? '—'}</span></div>
    </Card>
  </>;
}

export function LiveActivityPage() {
  const { client, connected, activeAccount } = useDeriv();
  const [rows, setRows] = useState<Row[]>([]);
  const [accountRows, setAccountRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [accountLoading, setAccountLoading] = useState(false);
  const [error, setError] = useState('');
  const [accountError, setAccountError] = useState('');
  const [refreshCount, setRefreshCount] = useState(0);
  const [view, setView] = useState<'trades' | 'account'>('trades');
  const [filter, setFilter] = useState<'all' | 'funding' | 'trading'>('all');
  useEffect(() => {
    if (!client || !connected) { setRows([]); setLoading(false); setError(''); return; }
    let active = true;
    setLoading(true); setError('');
    void client.profitTable({ description: 1, limit: 50, offset: 0, sort: 'DESC' }).then(message => {
      const result = message.profit_table as { transactions?: unknown } | undefined;
      if (active) setRows(Array.isArray(result?.transactions) ? result.transactions as Row[] : []);
    }).catch(reason => { if (active) setError(errorText(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [client, connected, refreshCount]);
  useEffect(() => {
    if (!client || !connected) { setAccountRows([]); setAccountLoading(false); setAccountError(''); return; }
    let active = true;
    let stopStream: (() => void) | null = null;
    setAccountLoading(true); setAccountError('');
    void client.statement({ limit: 100, offset: 0 }).then(message => {
      const result = message.statement as { transactions?: unknown } | undefined;
      if (!active) return;
      const snapshot = Array.isArray(result?.transactions) ? result.transactions as Row[] : [];
      setAccountRows(current => {
        const seen = new Set(snapshot.map(transactionIdentity));
        return [...snapshot, ...current.filter(row => !seen.has(transactionIdentity(row)))].slice(0, 100);
      });
    }).catch(reason => { if (active) setAccountError(errorText(reason)); }).finally(() => { if (active) setAccountLoading(false); });
    void client.transactions(message => {
      const transaction = message.transaction as Row | undefined;
      if (!active || !transaction || !transactionAction(transaction)) return;
      setAccountRows(current => [transaction, ...current.filter(row => transactionIdentity(row) !== transactionIdentity(transaction))].slice(0, 100));
    }).then(stop => { if (!active) stop(); else stopStream = stop; }).catch(reason => { if (active) setAccountError(errorText(reason)); });
    return () => { active = false; stopStream?.(); };
  }, [client, connected, refreshCount]);
  const filteredAccountRows = useMemo(() => accountRows.filter(row => {
    const action = transactionAction(row);
    return filter === 'all' || (filter === 'funding' ? action === 'deposit' || action === 'withdrawal' : action === 'buy' || action === 'sell');
  }), [accountRows, filter]);
  const accountTime = (row: Row) => {
    const timestamp = Number(row.transaction_time ?? row.purchase_time ?? row.date);
    return Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp * 1000).toLocaleString() : '—';
  };
  return <><PageHeading eyebrow="ACCOUNT ACTIVITY" title="Activity" subtitle="Review closed trade results and read-only account transactions supplied by Deriv. No account history is stored by KAVEX." action={<Button variant="secondary" onClick={() => setRefreshCount(value => value + 1)} disabled={!connected || loading || accountLoading}><RefreshCw size={14}/> Refresh</Button>}/>
    {!connected && <div className="warning-box"><span>Connect an account to load trade and funding activity. No sample records are displayed.</span><Link className="text-link" to="/connect-deriv">Connect account</Link></div>}
    <div className="tabs-heading" role="tablist" aria-label="Account history view"><button role="tab" aria-selected={view === 'trades'} className={view === 'trades' ? 'selected' : ''} onClick={() => setView('trades')}>Trade results</button><button role="tab" aria-selected={view === 'account'} className={view === 'account' ? 'selected' : ''} onClick={() => setView('account')}>All account transactions <span>Funding included</span></button></div>
    {view === 'trades' ? <Card className="activity-table-card"><div className="panel-top"><SectionHeader title="Latest results"/><Badge>{activeAccount?.currency ?? 'USD'}</Badge></div>{error && <div className="warning-box" role="alert">{error}</div>}
      <div className="table-scroll"><table><thead><tr><th>CONTRACT</th><th>MARKET</th><th>TYPE</th><th>BUY PRICE</th><th>SELL PRICE</th><th>PROFIT</th><th>STATUS</th><th>TIME</th></tr></thead><tbody>{rows.map((row, index) => <tr key={String(row.contract_id ?? index)}><td className="mono">{String(row.contract_id ?? '—')}</td><td>{String(row.underlying_symbol ?? row.symbol ?? '—')}</td><td>{String(row.contract_type ?? '—')}</td><td className="mono">{money(row.buy_price, activeAccount?.currency ?? 'USD')}</td><td className="mono">{money(row.sell_price, activeAccount?.currency ?? 'USD')}</td><td className={`mono ${typeof row.profit === 'number' && row.profit >= 0 ? 'positive' : 'negative'}`}>{money(row.profit, activeAccount?.currency ?? 'USD')}</td><td>{String(row.status ?? (row.is_sold ? 'Closed' : '—'))}</td><td>{typeof row.purchase_time === 'number' ? new Date(row.purchase_time * 1000).toLocaleString() : '—'}</td></tr>)}</tbody></table></div>
      {loading && <div className="table-note">Loading account history…</div>}{!loading && connected && rows.length === 0 && <div className="empty-state"><Activity size={20}/><b>No closed contracts in this result</b><span>No recent contract-history records were returned.</span></div>}
      <div className="table-note"><span>Showing the latest 50 records available from your connected account.</span><span>{rows.length} records</span></div>
    </Card> : <Card className="activity-table-card"><div className="panel-top"><SectionHeader title="Deriv account statement"/><Badge tone={connected ? 'green' : 'neutral'}>{connected ? 'Read only' : 'Disconnected'}</Badge></div>
      <p className="table-note account-activity-note">Deposits and withdrawals shown here are account records supplied by Deriv. To move funds, use Deriv’s official cashier; KAVEX does not submit payment instructions.</p>
      <div className="activity-filter-row"><div className="filter-tabs" role="group" aria-label="Filter account transactions">{([{ id: 'all', label: 'All activity' }, { id: 'funding', label: 'Deposits and withdrawals' }, { id: 'trading', label: 'Buys and sells' }] as const).map(item => <button key={item.id} className={filter === item.id ? 'selected' : ''} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>)}</div><Button variant="secondary" onClick={() => setRefreshCount(value => value + 1)} disabled={!connected || accountLoading}><RefreshCw size={13}/> Refresh</Button></div>
      {accountError && <div className="warning-box" role="alert">{accountError}</div>}
      <div className="table-scroll"><table><thead><tr><th>ACTION</th><th>MARKET / REFERENCE</th><th>AMOUNT</th><th>BALANCE AFTER</th><th>CURRENCY</th><th>TIME</th></tr></thead><tbody>{filteredAccountRows.map(row => {
        const action = transactionAction(row) || '—';
        const currency = typeof row.currency === 'string' ? row.currency : activeAccount?.currency ?? 'USD';
        const reference = String(row.underlying_symbol ?? row.symbol ?? row.shortcode ?? row.contract_id ?? row.longcode ?? (action === 'deposit' || action === 'withdrawal' ? 'Deriv cashier' : '—'));
        return <tr key={transactionIdentity(row)}><td><Badge tone={action === 'deposit' ? 'green' : action === 'withdrawal' ? 'amber' : 'cyan'}>{action.toUpperCase()}</Badge></td><td>{reference}</td><td className="mono">{money(row.amount, currency)}</td><td className="mono">{money(row.balance_after ?? row.balance, currency)}</td><td>{currency}</td><td>{accountTime(row)}</td></tr>;
      })}</tbody></table></div>
      {accountLoading && <div className="table-note">Loading Deriv account transactions…</div>}{!accountLoading && connected && filteredAccountRows.length === 0 && <div className="empty-state"><Activity size={20}/><b>No matching account transactions</b><span>Try another filter or refresh the Deriv statement.</span></div>}
      <div className="table-note"><span>Showing up to 100 recent records from Deriv. New transactions appear while this page is open.</span><span>{filteredAccountRows.length} shown · {accountRows.length} loaded</span></div>
    </Card>}
  </>;
}

export function LiveCashierPage() {
  const { connected, activeAccount, balance } = useDeriv();
  const currentBalance = balanceNumber(balance);
  const [rate, setRate] = useState('');
  const kesEstimate = Number(rate) > 0 && currentBalance !== null ? currentBalance * Number(rate) : null;
  return <><PageHeading eyebrow="EXTERNAL CASHIER" title="Funding and withdrawals" subtitle="KAVEX does not accept deposits, hold a wallet, convert funds, or process payouts." action={<a className="btn btn-primary" href={CASHIER_URL} target="_blank" rel="noreferrer">Open official cashier <ExternalLink size={14}/></a>}/>
    <div className="metrics-grid three"><Metric label="Connected account balance" value={currentBalance === null ? '—' : money(currentBalance, currencyOf(balance))} detail={connected ? `${accountMode(activeAccount)} · ${activeAccount?.currency ?? 'USD'}` : 'Connect account for balance'} icon={<Wallet size={17}/>} /><Metric label="KES conversion" value="Not provided" detail="No KAVEX FX quote or conversion" icon={<ArrowRight size={17}/>} tone="violet"/><Metric label="Cashier access" value="Broker-hosted" detail="Options depend on your region and account" icon={<ExternalLink size={17}/>} tone="green"/></div>
    <div className="portfolio-grid"><Card className="cashier-card"><SectionHeader title="Continue to cashier"/><p>Your funding and withdrawal methods, available currencies, fees and processing times depend on your account and location. Continue only on the official cashier hosted by your account provider.</p><a className="btn btn-primary" href={CASHIER_URL} target="_blank" rel="noreferrer">Go to official cashier <ExternalLink size={14}/></a><p className="form-disclaimer">KAVEX will not ask for payment credentials and does not initiate a deposit, withdrawal or conversion.</p><Link className="text-link cashier-history-link" to="/activity">View deposits, withdrawals and trade activity <ArrowRight size={13}/></Link></Card>
      <Card className="wallet-side"><SectionHeader title="Optional personal estimate"/><label className="form-label" htmlFor="manual-fx-rate">YOUR OWN KES PER USD ESTIMATE</label><input id="manual-fx-rate" className="form-input" type="number" min="0.01" step="0.01" value={rate} onChange={event => setRate(event.target.value)} placeholder="Enter a rate you already have"/><div className="conversion-card"><div className="conversion-row"><span>Current connected balance</span><b>{currentBalance === null ? '—' : money(currentBalance, currencyOf(balance))}</b></div><div className="conversion-row"><span>Estimated KES equivalent</span><b>{kesEstimate === null ? '—' : `KSh ${kesEstimate.toLocaleString('en-KE', { maximumFractionDigits: 2 })}`}</b></div></div><p className="form-disclaimer">This is arithmetic using the rate you enter. It is not a live quote, exchange order, payout estimate or commitment.</p></Card></div>
    <div className="table-note"><span><ArrowDownLeft size={13}/> No wallet transactions or ledger entries are created in KAVEX.</span></div>
  </>;
}

export function LiveAIPage() {
  const { connected, activeAccount } = useDeriv();
  const [maxStake, setMaxStake] = useState('1');
  const [dailyLoss, setDailyLoss] = useState('10');
  return <><PageHeading eyebrow="AUTOMATION STATUS" title="AI trading" subtitle="There are no simulated bots, sample signals, or generated performance figures on this page." action={<Badge tone="amber">Live automation disabled</Badge>}/>
    <div className="warning-box"><ShieldCheck size={17}/><span>Automated execution is off. KAVEX currently has no always-on worker or server-enforced risk engine. A browser-only app cannot reliably enforce a daily loss limit or keep a kill switch active after the browser closes.</span></div>
    <div className="metrics-grid three"><Metric label="Trading account connection" value={connected ? 'Connected' : 'Not connected'} detail={activeAccount ? `${accountMode(activeAccount)} · ${activeAccount.currency}` : 'No selected account'} icon={<Activity size={17}/>} tone={connected ? 'green' : 'amber'}/><Metric label="Order automation" value="Off" detail="No background orders are submitted" icon={<Bot size={17}/>} tone="violet"/><Metric label="Signal source" value="Not active" detail="No AI provider or sample feed" icon={<ShieldCheck size={17}/>} tone="amber"/></div>
    <div className="portfolio-grid"><Card className="risk-controls"><SectionHeader title="Manual order preflight values"/><label className="form-label" htmlFor="ai-max-stake">MAX STAKE PER ORDER · USD</label><input id="ai-max-stake" className="form-input" type="number" min="0.01" step="0.01" value={maxStake} onChange={event => setMaxStake(event.target.value)}/><label className="form-label" htmlFor="ai-daily-loss">DAILY LOSS THRESHOLD · USD</label><input id="ai-daily-loss" className="form-input" type="number" min="0.01" step="0.01" value={dailyLoss} onChange={event => setDailyLoss(event.target.value)}/><p className="form-disclaimer">These values only exist in this page's memory and are not saved or enforced. The manual trade ticket separately checks its own per-order cap. No stop-loss or take-profit order is submitted for these contracts.</p><Link className="btn btn-secondary" to="/trade/R_100">Use manual order ticket <ArrowRight size={14}/></Link></Card>
      <Card><SectionHeader title="Why automation is unavailable"/><p>To enable unattended trading safely, KAVEX needs server-side controls that validate each proposed stake and account loss, serialize orders, and stop execution independently of the browser. Those controls are not deployed or verified. Until that blocker is resolved, this interface will not claim that AI trading is active.</p><p className="form-disclaimer">Do not treat a locally displayed threshold as a guarantee. Use your account provider’s official platform to monitor or manage account risk.</p></Card></div>
  </>;
}


export function LiveSettingsPage() {
  const { connected, activeAccount, disconnect } = useDeriv();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const unlink = async () => {
    if (!window.confirm('Disconnect this trading-account session from KAVEX? This removes the encrypted account session stored for your KAVEX user. It does not close any open positions.')) return;
    setBusy(true); setMessage('');
    try { await disconnect(); setMessage('Account disconnected. Existing positions, if any, remain with your broker.'); }
    catch (error) { setMessage(errorText(error)); }
    finally { setBusy(false); }
  };
  return <><PageHeading eyebrow="ACCOUNT SETTINGS" title="Settings" subtitle="Manage the linked trading account. Your funds remain with your broker."/>
    <div className="portfolio-grid"><Card><SectionHeader title="Linked account" action={<Badge tone={connected ? 'green' : 'amber'}>{connected ? 'Connected' : 'Not connected'}</Badge>}/>{connected ? <><div className="balance-total"><div className="balance-symbol"><Wallet size={18}/></div><div><span>{accountMode(activeAccount)} · {activeAccount?.currency ?? 'USD'}</span><b>{activeAccount?.account_id}</b><small>Current WebSocket session · in memory</small></div></div><Button variant="danger" onClick={() => void unlink()} disabled={busy}>{busy ? 'Disconnecting…' : 'Disconnect account'}</Button></> : <><p>Link your account through Deriv’s hosted OAuth login or sign-up. KAVEX never receives your Deriv password or personal API token.</p><Link className="btn btn-primary" to="/connect-deriv">Connect account</Link></>}</Card>
      <Card><SectionHeader title="KAVEX account access"/><p>Use your KAVEX sign-in before linking the trading account. Server-side authorization and temporary session setup require the Supabase Edge Function to be deployed with verified secrets.</p><Link className="text-link" to="/sign-in">Open sign-in <ArrowRight size={13}/></Link><p className="form-disclaimer">KAVEX does not store account IDs, balances, contracts, market data or API-derived signals.</p></Card></div>
    {message && <div className="card-note"><ShieldCheck size={14}/>{message}</div>}
  </>;
}
