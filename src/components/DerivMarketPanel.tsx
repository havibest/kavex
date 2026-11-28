import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Radio } from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { DERIV_LEGACY_WS, DERIV_PUBLIC_WS, DerivClient } from '../lib/deriv';

type MarketSymbol = { symbol: string; display_name?: string; market_display_name?: string; market?: string; [key: string]: unknown };
type Tick = { quote?: number; symbol?: string; epoch?: number };
type Candle = { epoch?: number; open?: number; high?: number; low?: number; close?: number };
async function connectPublicFeed() {
  let lastError: unknown;
  for (const url of [DERIV_PUBLIC_WS, DERIV_LEGACY_WS]) {
    const candidate = new DerivClient(url);
    try {
      await candidate.connect();
      const response = await candidate.activeSymbols();
      const list = response.active_symbols as MarketSymbol[] | undefined;
      if (!Array.isArray(list) || !list.length) throw new Error('Deriv returned no active symbols.');
      return { client: candidate, list, legacy: url === DERIV_LEGACY_WS };
    } catch (error) { candidate.disconnect(); lastError = error; }
  }
  throw lastError instanceof Error ? lastError : new Error('Deriv public feed unavailable.');
}
export function DerivMarketPanel() {
  const [symbols, setSymbols] = useState<MarketSymbol[]>([]);
  const [selected, setSelected] = useState('');
  const [tick, setTick] = useState<Tick | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState('Connecting to Deriv public feed…');
  const [client, setClient] = useState<DerivClient | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let active = true;
    let next: DerivClient | null = null;
    let removeDisconnectListener: (() => void) | null = null;
    void connectPublicFeed().then(feed => {
      if (!active) { feed.client.disconnect(); return; }
      next = feed.client;
      removeDisconnectListener = feed.client.onDisconnect(() => {
        if (!active) return;
        setClient(null); setTick(null); setCandles([]);
        setStatus('Deriv public feed disconnected. Reconnect to refresh live quotes.');
      });
      setSymbols(feed.list);
      setClient(feed.client);
      setStatus(`Connected · ${feed.legacy ? 'legacy v3' : 'current Deriv public data'}`);
      const first = feed.list[0]?.symbol;
      if (first) setSelected(first);
    }).catch(error => { if (active) setStatus(error instanceof Error ? error.message : 'Deriv public feed unavailable'); });
    return () => { active = false; removeDisconnectListener?.(); next?.disconnect(); };
  }, []);

  useEffect(() => {
    setTick(null); setCandles([]); unsubscribeRef.current?.(); unsubscribeRef.current = null;
    if (!client || !selected) return;
    let active = true;
    void client.ticksHistory(selected, 100, 'candles', 60).then(response => {
      if (!active) return;
      const history = response.candles as Candle[] | undefined;
      setCandles(Array.isArray(history) ? history : []);
    }).catch(() => { if (active) setCandles([]); });
    void client.subscribeTicks(selected, message => {
      const update = message.tick as Tick | undefined;
      if (active && update) setTick(update);
    }).then(stop => { if (active) unsubscribeRef.current = stop; else stop(); }).catch(error => { if (active) setStatus(error instanceof Error ? error.message : 'Tick subscription failed'); });
    return () => { active = false; unsubscribeRef.current?.(); unsubscribeRef.current = null; };
  }, [client, selected]);

  const view = useMemo(() => symbols.slice(0, 8), [symbols]);
  return <Card className="markets-card"><div className="panel-top"><SectionHeader title="Deriv live market data" action={<Badge tone={status.startsWith('Connected') ? 'green' : 'amber'}>{status.startsWith('Connected') ? 'Live feed' : 'Unavailable'}</Badge>} /></div>
    <div className="market-toolbar"><div className="search-field"><Radio size={16}/><select aria-label="Select Deriv instrument" value={selected} onChange={event => setSelected(event.target.value)} disabled={!symbols.length}><option value="">Select a Deriv instrument</option>{symbols.map(item => <option value={item.symbol} key={item.symbol}>{item.display_name ?? item.symbol} · {item.symbol}</option>)}</select></div><div className="filter-tabs">{view.map(item => <button key={item.symbol} className={selected === item.symbol ? 'selected' : ''} onClick={() => setSelected(item.symbol)}>{item.symbol}</button>)}</div></div>
    <div className="metrics-grid three"><div className="metric"><span>Selected symbol</span><b>{selected || '—'}</b></div><div className="metric"><span>Latest tick</span><b className="mono">{typeof tick?.quote === 'number' ? tick.quote.toLocaleString(undefined, { maximumFractionDigits: 6 }) : 'Waiting…'}</b></div><div className="metric"><span>Local candles</span><b>{candles.length || '—'}</b></div></div>
    {candles.length > 0 && <div className="table-scroll"><table><thead><tr><th>TIME</th><th>OPEN</th><th>HIGH</th><th>LOW</th><th>CLOSE</th></tr></thead><tbody>{candles.slice(-5).reverse().map((candle, index) => <tr key={`${candle.epoch ?? 'candle'}-${index}`}><td>{candle.epoch ? new Date(candle.epoch * 1000).toLocaleTimeString() : '—'}</td>{[candle.open, candle.high, candle.low, candle.close].map((value, column) => <td className="mono" key={column}>{typeof value === 'number' ? value.toLocaleString(undefined, { maximumFractionDigits: 6 }) : '—'}</td>)}</tr>)}</tbody></table></div>}
    <div className="table-note"><span><Activity size={13}/> Market data is transient in this browser and not written to Supabase.</span><span>{tick?.epoch ? new Date(tick.epoch * 1000).toLocaleTimeString() : status}</span></div>
  </Card>;
}
