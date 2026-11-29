const viteEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
export const DERIV_APP_ID = viteEnv.VITE_DERIV_APP_ID || '1089';
export const DERIV_PUBLIC_WS = 'wss://api.derivws.com/trading/v1/options/ws/public';
export const DERIV_LEGACY_WS = `wss://ws.derivws.com/websockets/v3?app_id=${encodeURIComponent(DERIV_APP_ID)}`;

export type DerivMessage = {
  msg_type?: string;
  req_id?: number;
  subscription?: { id?: string };
  error?: { code?: string; message?: string };
  [key: string]: unknown;
};
export type DerivRequest = Record<string, unknown>;
export type Unsubscribe = () => void;
type PendingRequest = { resolve: (value: DerivMessage) => void; reject: (reason: Error) => void; timer: ReturnType<typeof setTimeout> };
type SocketFactory = (url: string) => WebSocket;

/** Browser WebSocket wrapper for Deriv's documented JSON request/response and subscription protocol. */
export class DerivClient {
  private socket: WebSocket | null = null;
  private requestSequence = 0;
  private pending = new Map<number, PendingRequest>();
  private subscriptionHandlers = new Map<string, (message: DerivMessage) => void>();
  private messageHandlers = new Set<(message: DerivMessage) => void>();
  private disconnectHandlers = new Set<() => void>();
  private readonly makeSocket: SocketFactory;
  constructor(private readonly socketUrl: string, makeSocket: SocketFactory = url => new WebSocket(url)) { this.makeSocket = makeSocket; }

  get connected(): boolean { return this.socket?.readyState === 1; }

  connect(): Promise<void> {
    if (this.connected) return Promise.resolve();
    if (this.socket && this.socket.readyState === 0) {
      return new Promise((resolve, reject) => {
        const socket = this.socket!;
        socket.addEventListener('open', () => resolve(), { once: true });
        socket.addEventListener('error', () => reject(new Error('Deriv WebSocket connection failed.')), { once: true });
      });
    }
    return new Promise((resolve, reject) => {
      const socket = this.makeSocket(this.socketUrl);
      this.socket = socket;
      const onOpen = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error('Deriv WebSocket connection failed.')); };
      const cleanup = () => { socket.removeEventListener('open', onOpen); socket.removeEventListener('error', onError); };
      socket.addEventListener('open', onOpen);
      socket.addEventListener('error', onError);
      socket.addEventListener('message', event => this.handleMessage(event.data));
      socket.addEventListener('close', () => {
        this.failPending(new Error('Deriv WebSocket disconnected.'));
        this.subscriptionHandlers.clear();
        this.disconnectHandlers.forEach(handler => handler());
      });
    });
  }

  async request(request: DerivRequest, timeoutMs = 12_000): Promise<DerivMessage> {
    if (!this.connected || !this.socket) throw new Error('Deriv WebSocket is not connected.');
    const reqId = ++this.requestSequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(reqId);
        reject(new Error(`Deriv request timed out (${String(Object.keys(request)[0] ?? 'request')}).`));
      }, timeoutMs);
      this.pending.set(reqId, { resolve, reject, timer });
      try { this.socket!.send(JSON.stringify({ ...request, req_id: reqId })); }
      catch (error) { clearTimeout(timer); this.pending.delete(reqId); reject(error instanceof Error ? error : new Error('Unable to send Deriv request.')); }
    });
  }

  async subscribe(request: DerivRequest, onUpdate: (message: DerivMessage) => void): Promise<Unsubscribe> {
    const response = await this.request({ ...request, subscribe: 1 });
    const subscriptionId = (response.subscription as { id?: string } | undefined)?.id;
    if (!subscriptionId) throw new Error('Deriv did not return a subscription ID.');
    this.subscriptionHandlers.set(subscriptionId, onUpdate);
    onUpdate(response);
    return () => {
      this.subscriptionHandlers.delete(subscriptionId);
      if (this.connected) void this.request({ forget: subscriptionId }).catch(() => undefined);
    };
  }

  onMessage(handler: (message: DerivMessage) => void): Unsubscribe {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onDisconnect(handler: () => void): Unsubscribe {
    this.disconnectHandlers.add(handler);
    return () => this.disconnectHandlers.delete(handler);
  }

  authorize(token: string): Promise<DerivMessage> {
    if (!token.trim()) return Promise.reject(new Error('A Deriv WebSocket session token is required.'));
    return this.request({ authorize: token.trim() });
  }
  activeSymbols(): Promise<DerivMessage> { return this.request({ active_symbols: 'brief' }); }
  ticksHistory(symbol: string, count = 100, style: 'ticks' | 'candles' = 'candles', granularity = 60): Promise<DerivMessage> {
    return this.request({ ticks_history: symbol, count, end: 'latest', style, ...(style === 'candles' ? { granularity } : {}) });
  }
  subscribeTicks(symbol: string, onTick: (message: DerivMessage) => void): Promise<Unsubscribe> {
    return this.subscribe({ ticks: symbol }, onTick);
  }
  balance(onUpdate?: (message: DerivMessage) => void): Promise<DerivMessage | Unsubscribe> {
    return onUpdate ? this.subscribe({ balance: 1 }, onUpdate) : this.request({ balance: 1 });
  }
  portfolio(): Promise<DerivMessage> { return this.request({ portfolio: 1 }); }
  profitTable(input: { limit?: number; offset?: number; sort?: 'ASC' | 'DESC'; description?: 0 | 1 } = {}): Promise<DerivMessage> {
    const limit = Math.min(500, Math.max(0, Math.trunc(input.limit ?? 50)));
    const offset = Math.max(0, Math.trunc(input.offset ?? 0));
    return this.request({ profit_table: 1, description: input.description ?? 1, limit, offset, sort: input.sort ?? 'DESC' });
  }
  statement(input: { limit?: number; offset?: number; actionType?: 'buy' | 'sell' | 'deposit' | 'withdrawal' } = {}): Promise<DerivMessage> {
    const limit = Math.min(999, Math.max(1, Math.trunc(input.limit ?? 100)));
    const offset = Math.max(0, Math.trunc(input.offset ?? 0));
    return this.request({ statement: 1, limit, offset, ...(input.actionType ? { action_type: input.actionType } : {}) });
  }
  transactions(onUpdate: (message: DerivMessage) => void): Promise<Unsubscribe> {
    return this.subscribe({ transaction: 1 }, onUpdate);
  }
  proposal(input: { amount: number; basis: 'stake' | 'payout'; contractType: string; currency: string; duration: number; durationUnit: string; symbol: string }): Promise<DerivMessage> {
    return this.request({ proposal: 1, amount: input.amount, basis: input.basis, contract_type: input.contractType, currency: input.currency, duration: input.duration, duration_unit: input.durationUnit, underlying_symbol: input.symbol });
  }
  buy(proposalId: string, price: number): Promise<DerivMessage> {
    if (!proposalId || !Number.isFinite(price) || price <= 0) return Promise.reject(new Error('A valid proposal ID and maximum price are required.'));
    return this.request({ buy: proposalId, price });
  }
  sell(contractId: number, price = 0): Promise<DerivMessage> {
    if (!Number.isInteger(contractId) || contractId <= 0) return Promise.reject(new Error('A valid open contract ID is required.'));
    return this.request({ sell: contractId, price });
  }
  openContract(contractId: number | undefined, onUpdate: (message: DerivMessage) => void): Promise<Unsubscribe> {
    return this.subscribe({ proposal_open_contract: 1, ...(contractId === undefined ? {} : { contract_id: contractId }) }, onUpdate);
  }

  disconnect(): void {
    for (const id of this.subscriptionHandlers.keys()) if (this.connected) void this.request({ forget: id }).catch(() => undefined);
    this.subscriptionHandlers.clear();
    this.failPending(new Error('Deriv WebSocket client was disconnected.'));
    this.socket?.close(1000, 'Client disconnected');
    this.socket = null;
  }

  private handleMessage(raw: unknown): void {
    let message: DerivMessage;
    try { message = JSON.parse(String(raw)) as DerivMessage; } catch { return; }
    if (message.req_id !== undefined) {
      const pending = this.pending.get(message.req_id);
      if (pending) {
        clearTimeout(pending.timer);
        this.pending.delete(message.req_id);
        if (message.error) pending.reject(new Error(`${message.error.code ?? 'DerivError'}: ${message.error.message ?? 'Request rejected.'}`));
        else pending.resolve(message);
      }
    }
    const subscriptionId = (message.subscription as { id?: string } | undefined)?.id;
    if (subscriptionId) this.subscriptionHandlers.get(subscriptionId)?.(message);
    this.messageHandlers.forEach(handler => handler(message));
  }
  private failPending(error: Error): void {
    this.pending.forEach(pending => { clearTimeout(pending.timer); pending.reject(error); });
    this.pending.clear();
  }
}
