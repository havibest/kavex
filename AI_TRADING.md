# AI Trading

The interface includes trend/momentum, mean-reversion, DCA, and hybrid strategy concepts; signal cards with confidence and rationale; bot allocation and risk control summaries; pause/resume and kill-switch interaction previews; and sample backtest metrics.

Every signal, bot result, and chart is sample-only. The toggles update interface state but do not start a worker or submit trades. No market data or model provider is connected. Confidence is not a probability guarantee, and sample returns/win rates do not predict future results.

A production runner must consume trusted market data, pin strategy/model versions, limit capital and per-trade size, enforce stop/take-profit and daily loss caps server-side, avoid duplicate execution with idempotency, record every decision, stop on stale data or loss of service, and provide a user-controlled kill switch. Deployment should begin in an independently reconciled sandbox and undergo security, model-risk, and operational review before any live-order permission.
