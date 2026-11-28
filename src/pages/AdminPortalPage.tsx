import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, Clock3, LockKeyhole, RefreshCw, Search, Shield, UserCheck, Users } from 'lucide-react';
import { Button, Card } from '../components/UI';
import { supabase, supabaseConfigured } from '../lib/supabase';

type AdminRole = 'support' | 'finance_admin' | 'super_admin';
type AdminUser = {
  user_id: string;
  email: string | null;
  full_name: string | null;
  phone_e164: string | null;
  account_status: string | null;
  email_confirmed_at: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  roles: string[];
};
type AuditEvent = {
  id: string;
  actor_user_id: string | null;
  subject_user_id: string | null;
  action: string;
  target_id: string | null;
  created_at: string;
};

const roleLabels: Record<AdminRole, string> = {
  support: 'Support administrator',
  finance_admin: 'Finance administrator',
  super_admin: 'Super administrator',
};

export function AdminPortalPage() {
  const navigate = useNavigate();
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'denied' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [draftRoles, setDraftRoles] = useState<Record<string, AdminRole>>({});
  const [search, setSearch] = useState('');
  const [workingUser, setWorkingUser] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabaseConfigured || !supabase) {
        setLoadError('Supabase authentication is not configured.');
        setLoadState('error');
        return;
      }
      setLoadState('loading');
      setLoadError('');
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        navigate('/sign-in', { replace: true });
        return;
      }
      const { data: roleRows, error: roleError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', authData.user.id);
      if (roleError) {
        if (active) {
          setLoadError(roleError.message);
          setLoadState('error');
        }
        return;
      }
      const currentRoles = (roleRows ?? []).map(row => String(row.role));
      if (!currentRoles.some(role => ['support', 'finance_admin', 'super_admin'].includes(role))) {
        if (active) {
          setRoles(currentRoles);
          setLoadState('denied');
        }
        return;
      }
      const { data, error } = await supabase.rpc('admin_list_users', { p_limit: 100, p_offset: 0 });
      if (error) {
        if (active) {
          setLoadError(error.message);
          setLoadState('error');
        }
        return;
      }
      const { data: logRows, error: logError } = await supabase
        .from('audit_logs')
        .select('id,actor_user_id,subject_user_id,action,target_id,created_at')
        .like('action', 'ROLE_%')
        .order('created_at', { ascending: false })
        .limit(8);
      if (!active) return;
      setRoles(currentRoles);
      setUsers((data ?? []) as AdminUser[]);
      setAuditEvents(logError ? [] : (logRows ?? []) as AuditEvent[]);
      setLoadState('ready');
    }
    void load().catch(error => {
      if (active) {
        setLoadError(error instanceof Error ? error.message : 'Unable to load administration data.');
        setLoadState('error');
      }
    });
    return () => { active = false; };
  }, [navigate, refreshVersion]);

  const isSuperAdmin = roles.includes('super_admin');
  const filteredUsers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return users;
    return users.filter(user => [user.full_name, user.email, user.phone_e164, ...user.roles]
      .some(value => value?.toLocaleLowerCase().includes(term)));
  }, [search, users]);
  const verifiedCount = users.filter(user => Boolean(user.email_confirmed_at)).length;
  const adminCount = users.filter(user => user.roles.some(role => ['support', 'finance_admin', 'super_admin'].includes(role))).length;

  async function changeRole(user: AdminUser) {
    if (!supabase || !isSuperAdmin) return;
    const role = draftRoles[user.user_id] ?? 'support';
    if (!user.email_confirmed_at) {
      setActionMessage('Only an email-verified account can be promoted to an administrative role.');
      return;
    }
    const hasRole = user.roles.includes(role);
    setWorkingUser(user.user_id);
    setActionMessage('');
    const { error } = await supabase.rpc(hasRole ? 'admin_revoke_role' : 'admin_grant_role', {
      p_target_user_id: user.user_id,
      p_role: role,
    });
    setWorkingUser('');
    if (error) {
      setActionMessage(error.message);
      return;
    }
    setActionMessage(`${roleLabels[role]} ${hasRole ? 'removed from' : 'granted to'} ${user.email ?? 'the selected account'}.`);
    setRefreshVersion(value => value + 1);
  }

  return (
    <div className="admin-page">
      <div className="page-heading">
        <div><span className="eyebrow">KAVEX CONTROL ROOM</span><h1>Administration</h1><p className="subheading">Account access is checked against Supabase roles on every privileged request.</p></div>
        {loadState === 'ready' && <Button className="btn-secondary" onClick={() => setRefreshVersion(value => value + 1)}><RefreshCw size={14} /> Refresh</Button>}
      </div>

      {loadState === 'loading' && <Card className="admin-state"><RefreshCw size={18} /> Checking your authenticated admin role…</Card>}
      {loadState === 'denied' && <Card className="admin-state"><LockKeyhole size={19} /><div><b>Administrator access required</b><p>Your authenticated account has no administrator role. Contact the KAVEX owner; administrator access cannot be granted from this page.</p><Link to="/dashboard" className="text-link">Return to workspace</Link></div></Card>}
      {loadState === 'error' && <Card className="admin-state admin-error"><AlertTriangle size={19} /><div><b>Administration data unavailable</b><p>{loadError || 'An unexpected error occurred.'}</p><Button className="btn-secondary" onClick={() => setRefreshVersion(value => value + 1)}>Try again</Button></div></Card>}

      {loadState === 'ready' && <>
        <div className="metrics-grid four admin-metrics">
          <Card className="metric-card"><div className="metric-top">REGISTERED ACCOUNTS <Users size={15} /></div><strong>{users.length}</strong><span className="metric-foot">First 100 accounts</span></Card>
          <Card className="metric-card"><div className="metric-top">EMAIL VERIFIED <UserCheck size={15} /></div><strong>{verifiedCount}</strong><span className="metric-foot">Verified of accounts loaded</span></Card>
          <Card className="metric-card"><div className="metric-top">ADMIN-ROLE ACCOUNTS <Shield size={15} /></div><strong>{adminCount}</strong><span className="metric-foot">Support and administrative roles</span></Card>
          <Card className="metric-card"><div className="metric-top">EMAIL CONFIRMATION <LockKeyhole size={15} /></div><strong className="admin-status-on">ON</strong><span className="metric-foot">Last verified in Supabase Auth</span></Card>
        </div>

        <Card className="admin-notice"><LockKeyhole size={17} /><div><b>Email confirmation is currently required</b><p>The project-wide verification policy is read-only here. Changing Supabase Auth settings needs a protected project-management credential; a browser toggle would be unsafe and would not change the live policy.</p></div></Card>
        <Card className="admin-notice"><AlertTriangle size={17} /><div><b>Broker balances are not shown to administrators</b><p>Deriv holds those funds. KAVEX has no consented administrator balance endpoint, and its legacy wallet table is not a verified customer-funds ledger. This portal shows connection-free account records only.</p></div></Card>

        <Card className="admin-users-card">
          <div className="section-header"><div><h2>Trader accounts</h2><p className="subheading">Names, contact details, confirmation state and assigned roles.</p></div><label className="admin-search"><Search size={14} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, email or phone" /></label></div>
          <div className="table-scroll"><table className="admin-users-table"><thead><tr><th>ACCOUNT</th><th>EMAIL CONFIRMATION</th><th>LAST SIGN-IN</th><th>ROLES</th><th>ADMIN ROLE ACTION</th></tr></thead><tbody>
            {filteredUsers.map(user => {
              const selectedRole = draftRoles[user.user_id] ?? 'support';
              const hasRole = user.roles.includes(selectedRole);
              return <tr key={user.user_id}>
                <td><div className="admin-person"><b>{user.full_name || 'Name not provided'}</b><span>{user.email || 'No email on record'}</span><span>{user.phone_e164 || 'Phone not provided'}</span></div></td>
                <td>{user.email_confirmed_at ? <span className="admin-verified"><Check size={13} /> Verified</span> : <span className="admin-pending"><Clock3 size={13} /> Pending</span>}<small className="admin-substatus">{user.account_status ?? 'Unknown status'}</small></td>
                <td>{user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleDateString() : 'Never'}</td>
                <td><div className="admin-role-tags">{user.roles.filter(role => role !== 'user').map(role => <span key={role}>{roleLabels[role as AdminRole] ?? role}</span>)}{user.roles.every(role => role === 'user') && <span>Trader</span>}</div></td>
                <td><div className="admin-action"><select aria-label={`Administrative role for ${user.email ?? user.user_id}`} value={selectedRole} onChange={event => setDraftRoles(values => ({ ...values, [user.user_id]: event.target.value as AdminRole }))} disabled={!isSuperAdmin || workingUser === user.user_id}><option value="support">Support administrator</option><option value="finance_admin">Finance administrator</option><option value="super_admin">Super administrator</option></select><Button className={hasRole ? 'btn-secondary' : 'btn-primary'} disabled={!isSuperAdmin || workingUser === user.user_id || !user.email_confirmed_at} onClick={() => void changeRole(user)}>{workingUser === user.user_id ? 'Saving…' : hasRole ? 'Remove role' : 'Promote'}</Button></div></td>
              </tr>;
            })}
            {filteredUsers.length === 0 && <tr><td colSpan={5} className="admin-empty">No accounts match this search.</td></tr>}
          </tbody></table></div>
          {!isSuperAdmin && <p className="admin-permission-note">Role changes are reserved for an existing super-admin.</p>}
          {actionMessage && <p className="admin-action-message" role="status">{actionMessage}</p>}
        </Card>

        <Card className="admin-audit-card"><div className="section-header"><div><h2>Recent role-change audit</h2><p className="subheading">Role grants and removals are recorded server-side.</p></div></div>
          {auditEvents.length === 0 ? <p className="admin-empty">No role changes recorded.</p> : <div className="admin-audit-list">{auditEvents.map(event => <div key={event.id}><span className="audit-marker"><Shield size={14} /></span><p><b>{event.action === 'ROLE_GRANTED' ? 'Role granted' : 'Role removed'}</b><span>{String(event.target_id || event.subject_user_id || 'Account')} · {new Date(event.created_at).toLocaleString()}</span></p></div>)}</div>}
        </Card>
      </>}
    </div>
  );
}
