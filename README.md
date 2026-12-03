# 🔭 SolScout — AI Market Scout for Solana

**The Solana market, explained simply.**

SolScout is a web app that watches the Solana ecosystem for you. It pulls live
market data from CoinGecko, reads the Solana blockchain directly, and turns
raw numbers into a plain-language daily brief, smart alerts, and one-tap
explanations — so anyone can answer *"what is Solana doing today, and why
should I care?"* in about ten seconds, without reading a single chart.

Built for the **Long Tail — CoinGecko API Hackathon on Solana** (Superteam Earn).

> 🎥 **Demo video:** _link to be added at submission (≤ 3 min)_
>
> 🌐 **Live demo:** _link to be added at submission_

---

## What it does

| Feature | Description |
|---|---|
| 📋 **Today's Scout Brief** | A headline summary of the whole Solana ecosystem — market mood (risk-on / risk-off), breadth (% of tokens green), SOL's move, biggest gainers/losers and most-traded tokens — written in plain English by SolScout's built-in signal engine. |
| 🚨 **Alerts** | Automatic alerts when a token surges or crashes ≥ 10–20% in 24h, or when trading volume spikes relative to market cap — each with a plain-language explanation attached. |
| 🚀 **Top Movers** | Top gainers, top losers and most-traded Solana tokens at a glance. Click any token and the Scout explains its day in one short paragraph. |
| 👛 **Wallet Lookup** | Paste any Solana address to see its live SOL balance and recent on-chain activity (mainnet or devnet) — read directly from the blockchain, no wallet connection needed. |
| 🌐 **Markets Table** | The top 50 Solana-ecosystem tokens by market cap with live price, 24h change, volume and market cap. |

## Role of the CoinGecko API

CoinGecko is SolScout's market-data backbone. Everything market-related in
the app comes from the CoinGecko API:

- **`GET /coins/markets`** with `category=solana-ecosystem` — live price,
  24h % change, 24h volume, market cap, 24h high/low and ATH distance for
  the top 50 Solana-ecosystem tokens. This feeds the markets table, the
  movers boards, the alert engine and the daily brief.
- Responses are cached server-side for 60 seconds so the app stays fast and
  comfortably inside the free tier; if the API ever rate-limits, the last
  good snapshot is served and clearly flagged as cached.
- An optional `COINGECKO_API_KEY` (Demo/Analyst key, sent as the
  `x-cg-demo-api-key` header) raises rate limits — no key is required to run
  the app.

## How it uses Solana

SolScout reads the Solana blockchain directly over **JSON-RPC** against the
public clusters (`api.mainnet-beta.solana.com` / `api.devnet.solana.com`,
overridable via `SOLANA_RPC_URL`):

- **`getBalance`** — live SOL balance for any address.
- **`getSignaturesForAddress`** — recent transaction history with slot,
  time and success/failure status.
- **`getTransaction`** — a plain summary of any transaction: fee, signer
  balance change and the programs involved.
- **`getSlot`** — cluster health, shown live in the app header.

Everything is **read-only**: no wallet connection, no keys, no signing, no
transactions are ever sent. Solana is both the ecosystem SolScout reports on
and a live data source inside the product.

## The Scout Brain

Summaries and alerts are produced by a built-in, deterministic signal
engine (`lib/scout.js`) — no external AI key required, so the app works for
anyone out of the box. It scores price momentum, volume-to-market-cap
ratios, market breadth and ATH distance, then renders them as natural
sentences ("SOL is edging up +3.2%… trading is very active for its size…").
The engine sits behind a small interface, so an LLM can be dropped in later
for richer narratives without changing the API.

## Tech stack

- **Node.js (≥ 18), zero dependencies** — the whole app runs with a single
  `node server.js`; nothing to install.
- Vanilla HTML/CSS/JS frontend (no build step).
- CoinGecko public API + Solana JSON-RPC.

## Run it

```bash
git clone https://github.com/dreamberry-ibrahim/solscout.git
cd solscout
node server.js
# → http://localhost:3000
```

Optional configuration (copy `.env.example` to `.env`):

| Variable | Purpose |
|---|---|
| `PORT` | Port to serve on (default `3000`) |
| `COINGECKO_API_KEY` | Optional CoinGecko Demo/Analyst key for higher rate limits |
| `SOLANA_RPC_URL` | Optional custom Solana RPC endpoint (defaults to public clusters) |

## Screenshots

| | |
|---|---|
| ![Scout Brief](docs/screenshot-brief.png) _placeholder — Scout Brief & alerts_ | ![Markets](docs/screenshot-markets.png) _placeholder — markets table & movers_ |
| ![Wallet Lookup](docs/screenshot-wallet.png) _placeholder — on-chain wallet lookup_ | ![Explain](docs/screenshot-explain.png) _placeholder — "Scout says" token explanation_ |

## Roadmap

- Price/volume alerts delivered to Telegram/Discord
- LLM-powered deep-dives per token (news + on-chain flows)
- Watchlists and historical brief archive
- New-token discovery feed for the Solana long tail

## License

MIT

---

*Not financial advice. Market data by CoinGecko; on-chain data from the Solana public RPC.*
