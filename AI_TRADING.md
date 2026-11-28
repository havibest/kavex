# AI Trading

## Current behavior

The AI Trading page does not display sample strategies, fictional signals, or fabricated performance. It reports that automation is disabled and explains the remaining controls. The manual Deriv trade ticket contains a user-entered per-order stake cap and daily-loss threshold for display/preflight only; those values are browser-memory state, are not persisted, and are not server-enforced.

KAVEX does not currently run an AI model, strategy worker, automated order loop, live signal-generation pipeline, or kill switch. It does not claim stop-loss/take-profit enforcement. Those controls remain disabled because the static browser cannot independently guarantee they remain active when a user closes the browser, changes devices, calls the Deriv API elsewhere, or modifies client code.

## Deriv API data and storage

Market, account, contract and history responses are retrieved directly from Deriv and kept transiently in browser memory. KAVEX does not save Deriv ticks, candles, positions, balances, trade records, API-derived signals or backtest results to Supabase. A future strategy configuration feature may persist user-authored settings in the RLS-protected `ai_bot_configs` table, but must not store Deriv-derived analytics without explicit permission from Deriv.

## Blockers before automation

Any unattended execution requires a separately deployed and reviewed service that checks the authorized account, limits stake and cumulative daily loss on every order, safely handles duplicate/retried requests, stops when prices are stale or connectivity is lost, and independently enforces the kill switch. Stop-loss and take-profit semantics must match the specific Deriv contract type rather than being assumed. The service also needs logs that avoid retaining restricted Deriv API content, monitoring, secret rotation, abuse protection and independent reconciliation.

Until those controls are built and tested, no AI or background process may place trades. A user remains responsible for monitoring their Deriv account and each contract's full stake-at-risk.
