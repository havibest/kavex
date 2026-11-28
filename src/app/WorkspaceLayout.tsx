import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, Bot, ChevronDown, CircleHelp, LayoutDashboard, LineChart, Menu, Search, Settings, Shield, Wallet, X, Bell, ArrowDownLeft, ArrowUpRight, Link2 } from 'lucide-react';
import { Brand } from '../components/Brand';
import { Badge } from '../components/UI';
import { useNotice } from './Notice';
import { dataMode } from '../lib/supabase';
import { useDeriv } from './DerivContext';

const groups = [
  { label: 'WORKSPACE', items: [
    { to: '/dashboard', name: 'Overview', icon: LayoutDashboard }, { to: '/markets', name: 'Markets', icon: LineChart }, { to: '/portfolio', name: 'Portfolio', icon: Wallet }, { to: '/ai-trading', name: 'AI strategies', icon: Bot },
  ] },
    { label: 'ACCOUNT', items: [
    { to: '/connect-deriv', name: 'Connect Deriv', icon: Link2 }, { to: '/wallet', name: 'Cashier', icon: ArrowDownLeft }, { to: '/activity', name: 'Activity', icon: Activity }, { to: '/settings', name: 'Settings', icon: Settings },
  ] },
];
export function WorkspaceLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const notice = useNotice();
  const { connected, activeAccount } = useDeriv();
  const navigate = useNavigate();
  const closeMenu = () => setMobileOpen(false);
  return <div className="app-shell">
    {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={closeMenu} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><Brand to="/dashboard" /><button className="mobile-close icon-button" onClick={closeMenu} aria-label="Close menu"><X size={18} /></button></div>
      <div className="workspace-switch"><div className="workspace-avatar">K</div><div><b>KAVEX Trader</b><span>Deriv-connected terminal</span></div><ChevronDown size={15} /></div>
      <nav className="side-nav" aria-label="Main navigation">
        {groups.map((group) => <div className="nav-group" key={group.label}><span className="nav-label">{group.label}</span>{group.items.map(({ to, name, icon: Icon }) => <NavLink onClick={closeMenu} to={to} key={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={17} strokeWidth={1.8} /><span>{name}</span>{name === 'AI strategies' && <span className="nav-tag">AI</span>}</NavLink>)}</div>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="side-help"><CircleHelp size={16} /><span>Need a hand?</span><NavLink to="/faq">Help center</NavLink></div>
        <div className="profile-menu"><div className="profile-avatar">KF</div><div className="profile-label"><b>Kioko Fidelis</b><span>Demo account</span></div><button className="icon-button profile-more" aria-label="Profile menu" onClick={() => navigate('/settings')}><ChevronDown size={15} /></button></div>
      </div>
    </aside>
    <div className="main-column">
      <header className="topbar"><button className="mobile-menu icon-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19} /></button><div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><b>Markets & account</b></div><div className="top-actions"><div className="market-status"><i /> Demo data</div><button className="search-trigger" onClick={() => setSearchOpen(true)}><Search size={15} /><span>Search markets</span><kbd>⌘ K</kbd></button><button className="currency-toggle" onClick={() => notice('Display currency preference changed locally. Account settlements remain USD in demo mode.')}>USD <ChevronDown size={13} /></button><button className="icon-button notification-button" aria-label="Notifications" onClick={() => setNoticeOpen(!noticeOpen)}><Bell size={18} /><i /></button><NavLink className="top-avatar" to="/settings">KF</NavLink></div>
        {noticeOpen && <div className="notification-popover"><div className="popover-title">Notifications <Badge tone="cyan">2 new</Badge></div><div className="notice-row"><span className="notice-dot" /><div><b>Paper trading enabled</b><small>No live order routes are connected.</small></div></div><div className="notice-row"><span className="notice-dot amber-dot" /><div><b>Finish account setup</b><small>Security options are available in Settings.</small></div></div></div>}
      </header>
      <div className="connection-strip"><span className="connection-pulse" /><b>{connected ? `${/VRTC|virtual|demo/i.test(`${activeAccount?.account_id ?? ''} ${activeAccount?.account_type ?? ''}`) ? 'VIRTUAL' : 'REAL'} ACCOUNT CONNECTED` : 'DERIV NOT CONNECTED'}</b><span>{connected ? `Deriv account ${activeAccount?.account_id ?? ''}; trading still requires review and confirmation.` : `Connect Deriv to load account-scoped data. ${dataMode} is configured for app profiles.`}</span><button onClick={() => navigate('/connect-deriv')}>Connection settings <ArrowUpRight size={13} /></button></div>
      <main className="page-content"><Outlet /></main>
      <footer className="workspace-footer"><span>© 2026 KAVEX Trader · Deriv integration</span><span><Shield size={12} /> KAVEX does not custody customer funds.</span></footer>
    </div>
    {searchOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSearchOpen(false); }}><section className="search-modal"><div className="search-line"><Search size={18} /><input autoFocus placeholder="Search a market or page…" onKeyDown={(e) => { if (e.key === 'Enter') { navigate('/markets'); setSearchOpen(false); } if (e.key === 'Escape') setSearchOpen(false); }} /><kbd>ESC</kbd><button className="icon-button" onClick={() => setSearchOpen(false)}><X size={17} /></button></div><div className="search-shortcuts"><span>QUICK LINKS</span><button onClick={() => { navigate('/markets'); setSearchOpen(false); }}><LineChart size={15} /> Markets</button><button onClick={() => { navigate('/wallet'); setSearchOpen(false); }}><Wallet size={15} /> Wallet</button><button onClick={() => { navigate('/ai-trading'); setSearchOpen(false); }}><Bot size={15} /> AI strategies</button></div></section></div>}
  </div>;
}
