export type Asset = { symbol: string; name: string; price: number; change: number; category: 'Stocks' | 'FX' | 'Crypto' | 'Indices' | 'Commodities'; spark: number[] };
export const assets: Asset[] = [
  { symbol: 'NVDA', name: 'NVIDIA Corporation', price: 138.85, change: 2.84, category: 'Stocks', spark: [8, 12, 10, 16, 14, 19, 17, 23, 22, 28, 25, 32] },
  { symbol: 'AAPL', name: 'Apple Inc.', price: 237.49, change: 0.72, category: 'Stocks', spark: [10, 8, 13, 11, 14, 12, 19, 18, 22, 21, 24, 26] },
  { symbol: 'TSLA', name: 'Tesla, Inc.', price: 352.56, change: -1.46, category: 'Stocks', spark: [28, 25, 31, 20, 23, 16, 20, 13, 16, 11, 13, 8] },
  { symbol: 'MSFT', name: 'Microsoft Corp.', price: 428.76, change: 1.12, category: 'Stocks', spark: [8, 11, 10, 15, 14, 19, 17, 21, 20, 24, 23, 28] },
  { symbol: 'EUR/USD', name: 'Euro / US Dollar', price: 1.0842, change: 0.18, category: 'FX', spark: [18, 16, 20, 17, 21, 19, 23, 22, 25, 23, 27, 29] },
  { symbol: 'GBP/USD', name: 'British Pound / US Dollar', price: 1.2714, change: -0.11, category: 'FX', spark: [25, 23, 26, 20, 22, 19, 21, 15, 17, 13, 15, 11] },
  { symbol: 'BTC/USD', name: 'Bitcoin / US Dollar', price: 97_840.22, change: 3.18, category: 'Crypto', spark: [7, 10, 9, 14, 13, 19, 16, 23, 21, 29, 26, 34] },
  { symbol: 'ETH/USD', name: 'Ethereum / US Dollar', price: 3_710.84, change: 1.64, category: 'Crypto', spark: [12, 10, 16, 13, 18, 15, 20, 18, 23, 21, 25, 29] },
  { symbol: 'SPX', name: 'S&P 500 Index', price: 5_982.76, change: 0.46, category: 'Indices', spark: [9, 12, 11, 14, 13, 16, 14, 18, 17, 20, 19, 22] },
  { symbol: 'XAU/USD', name: 'Gold / US Dollar', price: 2_714.20, change: 0.33, category: 'Commodities', spark: [11, 13, 10, 15, 13, 17, 14, 18, 17, 21, 20, 23] },
];
export const positions = [
  { symbol: 'NVDA', name: 'NVIDIA Corporation', qty: '12.5', avg: 132.40, last: 138.85, pnl: 80.63, source: 'Manual' },
  { symbol: 'BTC/USD', name: 'Bitcoin', qty: '0.042', avg: 94_280, last: 97_840.22, pnl: 149.53, source: 'Momentum AI' },
  { symbol: 'AAPL', name: 'Apple Inc.', qty: '8', avg: 231.15, last: 237.49, pnl: 50.72, source: 'Manual' },
];
export const signals = [
  { symbol: 'NVDA', name: 'NVIDIA Corporation', side: 'BUY', confidence: 86, price: '$138.85', strategy: 'Trend momentum', time: '2 min ago', note: 'EMA 20/50 bullish cross; volume confirmation above 20-day average.' },
  { symbol: 'EUR/USD', name: 'Euro / US Dollar', side: 'HOLD', confidence: 72, price: '1.0842', strategy: 'Mean reversion', time: '8 min ago', note: 'RSI neutral at 51; awaiting a clearer volatility expansion.' },
  { symbol: 'BTC/USD', name: 'Bitcoin / US Dollar', side: 'BUY', confidence: 79, price: '$97,840', strategy: 'Hybrid regime', time: '16 min ago', note: 'Positive trend structure with elevated volatility. Size conservatively.' },
];
export const orders = [
  { id: 'KX-840219', symbol: 'NVDA', side: 'BUY', type: 'Limit', size: '12.5', price: '$132.40', status: 'FILLED', time: 'Today, 10:42' },
  { id: 'KX-840214', symbol: 'BTC/USD', side: 'BUY', type: 'Market', size: '0.042', price: '$94,280.00', status: 'FILLED', time: 'Today, 09:18' },
  { id: 'KX-839980', symbol: 'AAPL', side: 'SELL', type: 'Stop loss', size: '3.0', price: '$220.00', status: 'OPEN', time: 'Yesterday' },
];
export const activities = [
  { label: 'Limit buy · NVDA', type: 'Paper trade', amount: '12.5 shares', value: '$1,655.00', status: 'Filled', time: 'Today · 10:42' },
  { label: 'AI bot · Momentum AI', type: 'Strategy action', amount: 'BTC/USD', value: '0.042 BTC', status: 'Simulated', time: 'Today · 09:18' },
  { label: 'FX quote preview', type: 'Cashier', amount: 'KES 25,000', value: 'USD preview', status: 'Expired', time: 'Yesterday · 16:34' },
  { label: 'Price alert · Gold', type: 'Alert', amount: 'XAU/USD', value: '$2,700.00', status: 'Triggered', time: 'Nov 22 · 11:10' },
];
export const chartSeries = Array.from({ length: 48 }, (_, i) => {
  const trend = 132 + i * 0.13;
  const wave = Math.sin(i * 0.62) * 1.35 + Math.sin(i * 0.19) * 2.2;
  const price = trend + wave;
  return { time: `${String(9 + Math.floor((i * 5) / 60)).padStart(2, '0')}:${String((i * 5) % 60).padStart(2, '0')}`, price: Number(price.toFixed(2)), volume: 24 + Math.abs(Math.sin(i * 1.8)) * 90 };
});
export const allocation = [
  { name: 'US equities', amount: '$12,840', pct: 52, color: '#27d7e7' },
  { name: 'Digital assets', amount: '$6,240', pct: 25, color: '#8e7cff' },
  { name: 'Cash / USD', amount: '$4,100', pct: 17, color: '#557084' },
  { name: 'FX / Other', amount: '$1,500', pct: 6, color: '#f2b45c' },
];
