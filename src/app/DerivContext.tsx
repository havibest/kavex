import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { DerivClient, type DerivMessage } from '../lib/deriv';
import { disconnectDeriv, getDerivOtp, type DerivAccount } from '../lib/deriv-auth';

type DerivState = {
  accounts: DerivAccount[];
  activeAccount: DerivAccount | null;
  connected: boolean;
  balance: DerivMessage | null;
  client: DerivClient | null;
  setAccounts: (accounts: DerivAccount[]) => void;
  connectAccount: (account: DerivAccount) => Promise<void>;
  disconnect: () => Promise<void>;
};
const DerivContext = createContext<DerivState | null>(null);
export function DerivProvider({ children }: { children: ReactNode }) {
  const [accounts, setAccountsState] = useState<DerivAccount[]>([]);
  const [activeAccount, setActiveAccount] = useState<DerivAccount | null>(null);
  const [client, setClient] = useState<DerivClient | null>(null);
  const [balance, setBalance] = useState<DerivMessage | null>(null);
  const [connected, setConnected] = useState(false);
  const setAccounts = useCallback((next: DerivAccount[]) => setAccountsState(next), []);

  useEffect(() => () => { client?.disconnect(); }, [client]);

  const connectAccount = useCallback(async (account: DerivAccount) => {
    const accountId = String(account.account_id ?? '');
    if (!accountId) throw new Error('Deriv account ID is missing.');
    client?.disconnect();
    setConnected(false); setBalance(null);
    const url = await getDerivOtp(accountId);
    const next = new DerivClient(url);
    await next.connect();
    const initial = await next.request({ balance: 1 });
    setClient(next); setActiveAccount(account); setBalance(initial); setConnected(true);
    void next.balance(message => setBalance(message)).catch(() => undefined);
  }, [client]);
  const disconnect = useCallback(async () => {
    client?.disconnect(); setClient(null); setActiveAccount(null); setBalance(null); setConnected(false);
    setAccountsState([]);
    await disconnectDeriv();
  }, [client]);
  const value = useMemo(() => ({ accounts, activeAccount, connected, balance, client, setAccounts, connectAccount, disconnect }), [accounts, activeAccount, connected, balance, client, setAccounts, connectAccount, disconnect]);
  return <DerivContext.Provider value={value}>{children}</DerivContext.Provider>;
}
export function useDeriv() {
  const value = useContext(DerivContext);
  if (!value) throw new Error('useDeriv must be used inside DerivProvider.');
  return value;
}
