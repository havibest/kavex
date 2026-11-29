import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowRight, Radio, RefreshCw, Search, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Card, SectionHeader } from './UI';
import { DERIV_LEGACY_WS, DERIV_PUBLIC_WS, DerivClient } from '../lib/deriv';

type MarketSymbol = { symbol: string; display_name?: string; market_display_name?: string; market?: string; submarket?: string; [key: string]: unknown };
type Tick = { quote?: number; symbol?: string; epoch?: number };
type Candle = { epoch?: number; open?: number; high?: number; low?: number; close?: number };
const intervals = [{ label: '1m', value: 60 }, { label: '5m', value: 300 }, { label: '15m', value: 900 }, { label: '1h', value: 3600 }];
const marketGroup = (item: MarketSymbol) => item.market_display_name ?? item.market ?? item.submarket ?? 'Other';
const marketLabel = (item: MarketSymbol) => item.display_name ?? item.symbol;
const priceText = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value)
  ? value.toLocaleString(undefined, { maximumFractionDigits: 6 }) : '—';

async function connectPublicFeed() {
  let lastError: unknown;
  for (const url of [DERIV_PUBLIC_WS, DERIV_LEGACY_WS]) {
    const candidate = new DerivClient(url);
    try {
      await candidate.connect();
      const response = await candidate.activeSymbols();
      const list = response.active_symbols as MarketSymbol[] | undefined;
      if (!Array.isArray(list) || !list.length) throw new Error('The provider returned no active symbols.');
      return { client: candidate, list, legacy: url === DERIV_LEGACY_WS };
    } catch (error) { candidate.disconnect(); lastError = error; }
  }
  throw lastError instanceof Error ? lastError : new Error('Public market feed unavailable.');
}

export function DerivMarketPanel() {
  const [symbols, setSymbols] = useState<MarketSymbol[]>([]);
  const [selected, setSelected] = useState('');
  const [tick, setTick] = useState<Tick | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [granularity, setGranularity] = useState(60);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All markets');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [status, setStatus] = useState('Connecting to the public market feed…');
  const [client, setClient] = useState<DerivClient | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let active = true;
    let next: DerivClient | null = null;
    let removeDisconnectListener: (() => void) | null = null;
    setStatus('Connecting to the public market feed…');
    void connectPublicFeed().then(feed => {
      if (!active) { feed.client.disconnect(); return; }
      next = feed.client;
      removeDisconnectListener = feed.client.onDisconnect(() => {
        if (!active) return;
        setClient(null); setTick(null); setCandles([]);
        setStatus('Public market feed disconnected. Reconnect to refresh live quotes.');
      });
      setSymbols(feed.list);
      setClient(feed.client);
      setStatus(`Connected · ${feed.legacy ? 'legacy v3' : 'current public data'}`);
      const first = feed.list[0]?.symbol;
      if (first) setSelected(current => feed.list.some(item => item.symbol === current) ? current : first);
    }).catch(error => { if (active) setStatus(error instanceof Error ? error.message : 'Public market feed unavailable'); });
    return () => { active = false; removeDisconnectListener?.(); next?.disconnect(); };
  }, [reloadKey]);

  useEffect(() => {
    setTick(null); setCandles([]); unsubscribeRef.current?.(); unsubscribeRef.current = null;
    if (!client || !selected) return;
    let active = true;
    void client.ticksHistory(selected, 80, 'candles', granularity).then(response => {
      if (!active) return;
      const history = response.candles as Candle[] | undefined;
      setCandles(Array.isArray(history) ? history : []);
    }).catch(() => { if (active) setCandles([]); });
    void client.subscribeTicks(selected, message => {
      const update = message.tick as Tick | undefined;
      if (active && update) setTick(update);
    }).then(stop => { if (active) unsubscribeRef.current = stop; else stop(); }).catch(error => { if (active) setStatus(error instanceof Error ? error.message : 'Tick subscription failed'); });
    return () => { active = false; unsubscribeRef.current?.(); unsubscribeRef.current = null; };
  }, [client, selected, granularity]);

  const categories = useMemo(() => ['All markets', ...Array.from(new Set(symbols.map(marketGroup))).sort()], [symbols]);
  const visibleSymbols = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return symbols.filter(item => {
      const matchesQuery = !normalizedQuery || `${item.symbol} ${marketLabel(item)} ${marketGroup(item)}`.toLowerCase().includes(normalizedQuery);
      const matchesCategory = category === 'All markets' || marketGroup(item) === category;
      const matchesFavorites = !favoritesOnly || favorites.includes(item.symbol);
      return matchesQuery && matchesCategory && matchesFavorites;
    }).sort((left, right) => Number(favorites.includes(right.symbol)) - Number(favorites.includes(left.symbol)) || marketLabel(left).localeCompare(marketLabel(right)));
  }, [symbols, query, category, favorites, favoritesOnly]);
  const selectedSymbol = symbols.find(item => item.symbol === selected);
  const chartCandles = useMemo(() => {
    const next = [...candles];
    if (typeof tick?.quote !== 'number' || !Number.isFinite(tick.quote)) return next.slice(-72);
    const epoch = Math.floor((tick.epoch ?? Date.now() / 1000) / granularity) * granularity;
    const last = next.at(-1);
    if (last && last.epoch === epoch) {
      next[next.length - 1] = { ...last, high: Math.max(last.high ?? tick.quote, tick.quote), low: Math.min(last.low ?? tick.quote, tick.quote), close: tick.quote };
    } else if (!last || epoch > (last.epoch ?? 0)) {
      next.push({ epoch, open: typeof last?.close === 'number' ? last.close : tick.quote, high: tick.quote, low: tick.quote, close: tick.quote });
    }
    return next.slice(-72);
  }, [candles, tick, granularity]);
  const validCandles = chartCandles.filter((item): item is Candle & { open: number; high: number; low: number; close: number } =>
    [item.open, item.high, item.low, item.close].every(value => typeof value === 'number' && Number.isFinite(value)));
  const priceValues = validCandles.flatMap(item => [item.high, item.low]);
  const minimum = priceValues.length ? Math.min(...priceValues) : 0;
  const maximum = priceValues.length ? Math.max(...priceValues) : 1;
  const range = maximum - minimum || Math.abs(maximum || minimum || 1) * 0.001;
  const y = (value: number) => 218 - ((value - minimum) / range) * 194;
  const previousClose = validCandles.length > 1 ? validCandles[validCandles.length - 2].close : undefined;
  const liveChange = typeof tick?.quote === 'number' && typeof previousClose === 'number' && previousClose !== 0
    ? ((tick.quote - previousClose) / previousClose) * 100 : null;
  const isConnected = status.startsWith('Connected');

  const toggleFavorite = (symbol: string) => setFavorites(current => current.includes(symbol) ? current.filter(item => item !== symbol) : [...current, symbol]);

  return <Card className="markets-card market-explorer">
    <div className="market-toolbar">
      <label className="search-field"><Search size={15}/><input aria-label="Search live markets" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search markets or symbols" /></label>
      <select aria-label="Filter market group" className="market-category-select" value={category} onChange={event => setCategory(event.target.value)}>
        {categories.map(item => <option value={item} key={item}>{item}</option>)}
      </select>
      <button className={`market-favorites-toggle ${favoritesOnly ? 'selected' : ''}`} onClick={() => setFavoritesOnly(value => !value)} aria-pressed={favoritesOnly}><Star size={14} /> Watchlist</button>
      <Badge tone={isConnected ? 'green' : 'amber'}>{isConnected ? 'Live feed' : 'Unavailable'}</Badge>
      {!isConnected && <button className="icon-button" aria-label="Reconnect market feed" onClick={() => setReloadKey(value => value + 1)}><RefreshCw size={14}/></button>}
    </div>

    <div className="market-terminal-grid">
      <section className="market-chart-column" aria-label="Live market chart">
        <div className="chart-toolbar"><div className="market-selected-title"><span className="eyebrow">SELECTED INSTRUMENT</span><b>{marketLabel(selectedSymbol ?? { symbol: selected || '—' })}</b><small className="mono">{selected || 'Choose a market'} · {marketGroup(selectedSymbol ?? { symbol: selected || '' })}</small></div>
          <div className="interval-tabs" aria-label="Chart interval">{intervals.map(item => <button key={item.value} className={granularity === item.value ? 'selected' : ''} aria-pressed={granularity === item.value} onClick={() => setGranularity(item.value)}>{item.label}</button>)}</div>
        </div>
        <div className="market-live-kpis"><div><span>LIVE PRICE</span><b className="mono">{priceText(tick?.quote)}</b></div><div><span>CHANGE VS PRIOR CANDLE</span><b className={`mono ${liveChange === null ? '' : liveChange >= 0 ? 'positive' : 'negative'}`}>{liveChange === null ? '—' : `${liveChange >= 0 ? '+' : ''}${liveChange.toFixed(2)}%`}</b></div><div><span>DATA STATUS</span><b>{status}</b></div></div>
        {validCandles.length ? <svg className="market-candle-chart" viewBox="0 0 800 250" preserveAspectRatio="none" role="img" aria-label={`${marketLabel(selectedSymbol ?? { symbol: selected })} live ${intervals.find(item => item.value === granularity)?.label} candlestick chart`}>
          {[24, 72, 120, 168, 218].map(line => <line key={line} x1="12" x2="788" y1={line} y2={line} stroke="#263441" strokeWidth="1" strokeDasharray="3 5"/>)}
          {validCandles.map((item, index) => {
            const step = 776 / validCandles.length;
            const center = 12 + step * (index + 0.5);
            const rising = item.close >= item.open;
            const color = rising ? '#43d39a' : '#f17883';
            const top = y(Math.max(item.open, item.close));
            const height = Math.max(1.5, Math.abs(y(item.open) - y(item.close)));
            return <g key={`${item.epoch ?? 'candle'}-${index}`}>
              <title>{`${item.epoch ? new Date(item.epoch * 1000).toLocaleString() : 'Candle'} · O ${priceText(item.open)} · H ${priceText(item.high)} · L ${priceText(item.low)} · C ${priceText(item.close)}`}</title>
              <line x1={center} x2={center} y1={y(item.high)} y2={y(item.low)} stroke={color} strokeWidth="1.2"/>
              <rect x={center - Math.max(1.5, Math.min(7, step * 0.32))} y={top} width={Math.max(3, Math.min(14, step * 0.64))} height={height} rx="1" fill={color}/>
            </g>;
          })}
        </svg> : <div className="market-chart-empty"><Activity size={19}/><b>{isConnected ? 'Loading Deriv candles…' : 'Live market data unavailable'}</b><span>{isConnected ? 'The chart will appear when the selected market returns historical candles.' : status}</span></div>}
        <div className="chart-footer"><span><i className="legend-dot cyan-legend"/> Candles and prices are supplied by Deriv</span><span>{validCandles.length} candles · {intervals.find(item => item.value === granularity)?.label}</span>{selected && <Link className="text-link" to={`/trade/${encodeURIComponent(selected)}`}>Open trade ticket <ArrowRight size={13}/></Link>}</div>
      </section>

      <aside className="market-watchlist" aria-label="Available instruments">
        <div className="section-header"><SectionHeader title="Markets" action={<Badge>{visibleSymbols.length}</Badge>}/></div>
        <div className="market-instrument-list">
          {visibleSymbols.slice(0, 60).map(item => <div className={`market-instrument-row ${selected === item.symbol ? 'active' : ''}`} key={item.symbol}>
            <button className={`market-star ${favorites.includes(item.symbol) ? 'favorite' : ''}`} aria-label={`${favorites.includes(item.symbol) ? 'Remove' : 'Add'} ${marketLabel(item)} ${favorites.includes(item.symbol) ? 'from' : 'to'} watchlist`} aria-pressed={favorites.includes(item.symbol)} onClick={() => toggleFavorite(item.symbol)}><Star size={13}/></button>
            <button className="market-instrument-select" onClick={() => setSelected(item.symbol)}><b>{marketLabel(item)}</b><small className="mono">{item.symbol} · {marketGroup(item)}</small></button>
            <Link className="market-trade-link" to={`/trade/${encodeURIComponent(item.symbol)}`} aria-label={`Trade ${marketLabel(item)}`}>Trade</Link>
          </div>)}
          {!visibleSymbols.length && <div className="market-chart-empty"><b>No matching markets</b><span>Adjust the search or group filter.</span></div>}
          {visibleSymbols.length > 60 && <small className="market-list-limit">Showing 60 of {visibleSymbols.length} matches. Refine your search to see more.</small>}
        </div>
      </aside>
    </div>
    <div className="table-note"><span><Radio size={13}/> {isConnected ? status : 'Reconnect when the public feed is available.'}</span><span>Market data stays in this browser and is not stored by KAVEX.</span></div>
  </Card>;
}
