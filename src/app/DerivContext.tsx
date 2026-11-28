import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { DerivClient, type DerivMessage, type Unsubscribe } from '../lib/deriv';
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
  const clientRef = useRef<DerivClient | null>(null);
  const balanceUnsubscribe = useRef<Unsubscribe | null>(null);
  const connectionAttempt = useRef(0);
  const setAccounts = useCallback((next: DerivAccount[]) => setAccountsState(next), []);

  useEffect(() => () => {
    connectionAttempt.current += 1;
    balanceUnsubscribe.current?.();
    balanceUnsubscribe.current = null;
    clientRef.current?.disconnect();
    clientRef.current = null;
  }, []);

  const connectAccount = useCallback(async (account: DerivAccount) => {
    const accountId = String(account.account_id ?? '');
    if (!accountId) throw new Error('Deriv account ID is missing.');
    const attempt = ++connectionAttempt.current;
    balanceUnsubscribe.current?.();
    balanceUnsubscribe.current = null;
    clientRef.current?.disconnect();
    clientRef.current = null;
    setClient(null); setActiveAccount(null);
    setConnected(false); setBalance(null);
    let next: DerivClient | null = null;
    try {
      const url = await getDerivOtp(accountId);
      if (attempt !== connectionAttempt.current) return;
      next = new DerivClient(url);
      await next.connect();
      if (attempt !== connectionAttempt.current) { next.disconnect(); return; }
      const initial = await next.request({ balance: 1 });
      if (attempt !== connectionAttempt.current || !next.connected) { next.disconnect(); return; }
      clientRef.current = next;
      setClient(next); setActiveAccount(account); setBalance(initial); setConnected(true);
      next.onDisconnect(() => {
        if (attempt !== connectionAttempt.current || clientRef.current !== next) return;
        balanceUnsubscribe.current?.();
        balanceUnsubscribe.current = null;
        clientRef.current = null;
        setClient(null); setActiveAccount(null); setBalance(null); setConnected(false);
      });
      void next.balance(message => {
        if (attempt === connectionAttempt.current && clientRef.current === next) setBalance(message);
      }).then(subscription => {
        if (typeof subscription !== 'function') return;
        if (attempt !== connectionAttempt.current || clientRef.current !== next) subscription();
        else balanceUnsubscribe.current = subscription;
      }).catch(() => undefined);
    } catch (error) {
      next?.disconnect();
      if (attempt !== connectionAttempt.current) return;
      clientRef.current = null;
      setClient(null); setActiveAccount(null); setBalance(null); setConnected(false);
      throw error;
    }
  }, []);
  const disconnect = useCallback(async () => {
    connectionAttempt.current += 1;
    balanceUnsubscribe.current?.();
    balanceUnsubscribe.current = null;
    clientRef.current?.disconnect(); clientRef.current = null;
    setClient(null); setActiveAccount(null); setBalance(null); setConnected(false);
    setAccountsState([]);
    await disconnectDeriv();
  }, []);
  const value = useMemo(() => ({ accounts, activeAccount, connected, balance, client, setAccounts, connectAccount, disconnect }), [accounts, activeAccount, connected, balance, client, setAccounts, connectAccount, disconnect]);
  return <DerivContext.Provider value={value}>{children}</DerivContext.Provider>;
}
export function useDeriv() {
  const value = useContext(DerivContext);
  if (!value) throw new Error('useDeriv must be used inside DerivProvider.');
  return value;
}
