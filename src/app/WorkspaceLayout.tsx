import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, Bot, ChevronDown, CircleHelp, LayoutDashboard, LineChart, Menu, Search, Settings, Shield, Wallet, X, ArrowDownLeft, ArrowUpRight, Link2 } from 'lucide-react';
import { Brand } from '../components/Brand';
import { useDeriv } from './DerivContext';
import { supabase } from '../lib/supabase';
import { isVirtualAccount } from '../lib/deriv-auth';
import { getAppName } from '../lib/runtime-config';

const groups = [
  { label: 'WORKSPACE', items: [
    { to: '/dashboard', name: 'Overview', icon: LayoutDashboard }, { to: '/markets', name: 'Markets', icon: LineChart }, { to: '/portfolio', name: 'Portfolio', icon: Wallet }, { to: '/ai-trading', name: 'AI strategies', icon: Bot },
  ] },
    { label: 'ACCOUNT', items: [
    { to: '/connect-deriv', name: 'Connect account', icon: Link2 }, { to: '/wallet', name: 'Cashier', icon: ArrowDownLeft }, { to: '/activity', name: 'Activity', icon: Activity }, { to: '/settings', name: 'Settings', icon: Settings },
  ] },
];
export function WorkspaceLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [adminVisible, setAdminVisible] = useState(false);
  const { connected, activeAccount } = useDeriv();
  const navigate = useNavigate();
  const closeMenu = () => setMobileOpen(false);
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    void client.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: roles } = await client.from('user_roles').select('role').eq('user_id', data.user.id);
      if (active) setAdminVisible((roles ?? []).some(({ role }) => ['support', 'finance_admin', 'super_admin'].includes(String(role))));
    }).catch(() => { if (active) setAdminVisible(false); });
    return () => { active = false; };
  }, []);
  return <div className="app-shell">
    {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={closeMenu} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><Brand to="/dashboard" /><button className="mobile-close icon-button" onClick={closeMenu} aria-label="Close menu"><X size={18} /></button></div>
      <div className="workspace-switch"><div className="workspace-avatar">{getAppName().charAt(0).toUpperCase()}</div><div><b>{getAppName()}</b><span>Trading terminal</span></div><ChevronDown size={15} /></div>
      <nav className="side-nav" aria-label="Main navigation">
        {groups.map((group) => <div className="nav-group" key={group.label}><span className="nav-label">{group.label}</span>{group.items.map(({ to, name, icon: Icon }) => <NavLink onClick={closeMenu} to={to} key={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={17} strokeWidth={1.8} /><span>{name}</span>{name === 'AI strategies' && <span className="nav-tag">AI</span>}</NavLink>)}</div>)}
        {adminVisible && <div className="nav-group"><span className="nav-label">ADMINISTRATION</span><NavLink onClick={closeMenu} to="/admin" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Shield size={17} strokeWidth={1.8} /><span>Admin portal</span></NavLink></div>}
      </nav>
      <div className="sidebar-bottom">
        <div className="side-help"><CircleHelp size={16} /><span>Need a hand?</span><NavLink to="/faq">Help center</NavLink></div>
        <div className="profile-menu"><div className="profile-avatar">K</div><div className="profile-label"><b>Account</b><span>{connected ? activeAccount?.account_id : 'Not connected'}</span></div><button className="icon-button profile-more" aria-label="Open account settings" onClick={() => navigate('/settings')}><ChevronDown size={15} /></button></div>
      </div>
    </aside>
    <div className="main-column">
      <header className="topbar"><button className="mobile-menu icon-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19} /></button><div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><b>Markets & account</b></div><div className="top-actions"><div className="market-status"><i /> {connected ? 'Trading account live' : 'Account disconnected'}</div><button className="search-trigger" onClick={() => setSearchOpen(true)}><Search size={15} /><span>Search markets</span><kbd>⌘ K</kbd></button><NavLink className="top-avatar" to="/settings">K</NavLink></div>
      </header>
      <div className="connection-strip"><span className="connection-pulse" /><b>{connected ? `${isVirtualAccount(activeAccount) ? 'VIRTUAL' : 'REAL'} ACCOUNT CONNECTED` : 'ACCOUNT NOT CONNECTED'}</b><span>{connected ? `Connected account ${activeAccount?.account_id ?? ''}; every order requires a fresh proposal and explicit confirmation.` : 'Public market data may be viewed without linking an account.'}</span><button onClick={() => navigate('/connect-deriv')}>Connection settings <ArrowUpRight size={13} /></button></div>
      <main className="page-content"><Outlet /></main>
      <footer className="workspace-footer"><span>© 2026 {getAppName()}</span><span><Shield size={12} /> {getAppName()} does not custody customer funds.</span></footer>
    </div>
    {searchOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSearchOpen(false); }}><section className="search-modal"><div className="search-line"><Search size={18} /><input autoFocus placeholder="Search a market or page…" onKeyDown={(e) => { if (e.key === 'Enter') { navigate('/markets'); setSearchOpen(false); } if (e.key === 'Escape') setSearchOpen(false); }} /><kbd>ESC</kbd><button className="icon-button" onClick={() => setSearchOpen(false)}><X size={17} /></button></div><div className="search-shortcuts"><span>QUICK LINKS</span><button onClick={() => { navigate('/markets'); setSearchOpen(false); }}><LineChart size={15} /> Markets</button><button onClick={() => { navigate('/wallet'); setSearchOpen(false); }}><Wallet size={15} /> Wallet</button><button onClick={() => { navigate('/ai-trading'); setSearchOpen(false); }}><Bot size={15} /> AI strategies</button></div></section></div>}
  </div>;
}
