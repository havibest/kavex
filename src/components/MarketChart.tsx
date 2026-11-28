import { useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartSeries } from '../lib/data';

type Props = { height?: number; compact?: boolean; color?: string };
export function MarketChart({ height = 290, compact = false, color = '#27d7e7' }: Props) {
  const series = useMemo(() => chartSeries, []);
  return (
    <div className="chart-wrap" style={{ height }} aria-label="Sample price history chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={series} margin={{ top: 12, right: 8, left: -16, bottom: 0 }}>
          <defs><linearGradient id="priceGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.24} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient></defs>
          {!compact && <CartesianGrid stroke="#1c2835" strokeDasharray="4 5" vertical={false} />}
          <XAxis dataKey="time" tick={{ fill: '#657585', fontSize: 10 }} tickLine={false} axisLine={false} interval={compact ? 12 : 7} />
          {!compact && <YAxis orientation="right" tick={{ fill: '#657585', fontSize: 10 }} tickLine={false} axisLine={false} domain={['dataMin - 2', 'dataMax + 2']} tickFormatter={(v: number) => `$${v.toFixed(0)}`} />}
          <Tooltip contentStyle={{ background: '#111a26', border: '1px solid #293748', borderRadius: 10, color: '#e9f0f7', fontSize: 12 }} labelStyle={{ color: '#91a1b2' }} formatter={(v) => [`$${Number(v).toFixed(2)}`, 'Sample price']} />
          <Area type="monotone" dataKey="price" stroke={color} strokeWidth={2} fill="url(#priceGlow)" activeDot={{ r: 4, fill: color, stroke: '#0a111a', strokeWidth: 2 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
