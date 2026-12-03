// CoinGecko data layer.
// Uses the free public API by default; if COINGECKO_API_KEY is set it is
// sent as a Demo/Analyst key header for higher rate limits.
// Responses are cached in memory so we stay well inside the free tier
// (and so the UI stays fast). On upstream errors we serve the last good
// snapshot and flag it as stale instead of failing.

const BASE = "https://api.coingecko.com/api/v3";
const CACHE_TTL_MS = 60_000;

let cache = { at: 0, data: null };

function headers() {
  const h = { accept: "application/json" };
  if (process.env.COINGECKO_API_KEY) {
    h["x-cg-demo-api-key"] = process.env.COINGECKO_API_KEY;
  }
  return h;
}

async function fetchJSON(url) {
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`CoinGecko ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

/**
 * Top Solana-ecosystem tokens by market cap, with 24h change and volume.
 * Returns { tokens, fetchedAt, stale }.
 */
export async function getSolanaMarkets(perPage = 50) {
  const now = Date.now();
  if (cache.data && now - cache.at < CACHE_TTL_MS) {
    return { tokens: cache.data, fetchedAt: cache.at, stale: false };
  }
  const url =
    `${BASE}/coins/markets?vs_currency=usd&category=solana-ecosystem` +
    `&order=market_cap_desc&per_page=${perPage}&page=1` +
    `&price_change_percentage=24h&sparkline=false`;
  try {
    const raw = await fetchJSON(url);
    const tokens = raw.map(normalizeToken);
    cache = { at: now, data: tokens };
    return { tokens, fetchedAt: now, stale: false };
  } catch (err) {
    if (cache.data) {
      return { tokens: cache.data, fetchedAt: cache.at, stale: true };
    }
    throw err;
  }
}

function normalizeToken(t) {
  return {
    id: t.id,
    symbol: (t.symbol || "").toUpperCase(),
    name: t.name,
    image: t.image,
    price: t.current_price,
    change24h: t.price_change_percentage_24h ?? null,
    volume24h: t.total_volume,
    marketCap: t.market_cap,
    marketCapRank: t.market_cap_rank,
    high24h: t.high_24h,
    low24h: t.low_24h,
    ath: t.ath,
    athChangePct: t.ath_change_percentage,
    lastUpdated: t.last_updated,
  };
}
