import { Link } from 'react-router-dom';

export function Brand({ compact = false, to = '/' }: { compact?: boolean; to?: string }) {
  return (
    <Link className={`brand ${compact ? 'brand-compact' : ''}`} to={to} aria-label="KAVEX Trader home">
      <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
      {!compact && <span className="brand-word">KAVEX <span className="brand-dot">TRADER</span></span>}
    </Link>
  );
}
