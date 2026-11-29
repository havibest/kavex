import { Link } from 'react-router-dom';
import { getAppName } from '../lib/runtime-config';

export function Brand({ compact = false, to = '/' }: { compact?: boolean; to?: string }) {
  return (
    <Link className={`brand ${compact ? 'brand-compact' : ''}`} to={to} aria-label={`${getAppName()} home`}>
      <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
      {!compact && <span className="brand-word">{getAppName()}</span>}
    </Link>
  );
}
