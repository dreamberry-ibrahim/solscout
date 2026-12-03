// SolScout "Scout Brain" — a deterministic signal engine that turns raw
// CoinGecko market data into plain-language briefs, per-token explanations
// and alerts. No external LLM key is required, so the app works for anyone
// out of the box; the functions here are deliberately shaped so an LLM can
// be dropped in later behind the same interface.

const STABLE_IDS = new Set([
  "tether",
  "usd-coin",
  "dai",
  "first-digital-usd",
  "paypal-usd",
  "usds",
  "ethena-usde",
  "true-usd",
  "usd1-wlfi",
]);

const fmtUsd = (n) => {
  if (n == null || isNaN(n)) return "—";
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(n < 1 ? 4 : 2)}`;
};

const fmtPct = (n) =>
  n == null || isNaN(n) ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

const isStable = (t) => STABLE_IDS.has(t.id);

function directionWord(change) {
  if (change == null) return "moving sideways";
  if (change >= 15) return "surging";
  if (change >= 7) return "climbing strongly";
  if (change >= 2) return "edging up";
  if (change > -2) return "moving sideways";
  if (change > -7) return "slipping";
  if (change > -15) return "dropping hard";
  return "in freefall";
}

function volumeWord(token) {
  if (!token.volume24h || !token.marketCap) return null;
  const ratio = token.volume24h / token.marketCap;
  if (ratio >= 0.5) return "trading is frenzied for its size";
  if (ratio >= 0.2) return "trading is very active for its size";
  if (ratio >= 0.08) return "trading volume is healthy";
  if (token.volume24h >= 1e9) return "trading volume is deep and steady";
  return "trading is quiet";
}

/** One plain-language sentence explaining a token's last 24 hours. */
export function explainToken(token, rankContext) {
  const bits = [];
  bits.push(
    `${token.name} (${token.symbol}) is ${directionWord(token.change24h)} — ` +
      `${fmtPct(token.change24h)} in the last 24 hours at ${fmtUsd(token.price)}.`
  );
  const vw = volumeWord(token);
  if (vw) bits.push(`It saw ${fmtUsd(token.volume24h)} of trades and ${vw}.`);
  if (token.marketCapRank) {
    bits.push(`It sits at #${token.marketCapRank} by market cap (${fmtUsd(token.marketCap)}).`);
  }
  if (token.athChangePct != null && token.athChangePct > -25 && token.athChangePct < 0) {
    bits.push(`It's within ${Math.abs(token.athChangePct).toFixed(0)}% of its all-time high.`);
  }
  if (rankContext) bits.push(rankContext);
  return bits.join(" ");
}

/** Build alert objects from the market snapshot. */
export function buildAlerts(tokens) {
  const alerts = [];
  for (const t of tokens) {
    if (isStable(t) || t.change24h == null) continue;
    const abs = Math.abs(t.change24h);
    if (abs >= 20) {
      alerts.push({
        level: "high",
        type: t.change24h > 0 ? "big-gain" : "big-drop",
        token: t.symbol,
        title: `${t.symbol} ${t.change24h > 0 ? "surged" : "crashed"} ${fmtPct(t.change24h)} in 24h`,
        detail: explainToken(t),
      });
    } else if (abs >= 10) {
      alerts.push({
        level: "medium",
        type: t.change24h > 0 ? "gain" : "drop",
        token: t.symbol,
        title: `${t.symbol} moved ${fmtPct(t.change24h)} in 24h`,
        detail: explainToken(t),
      });
    }
    if (t.volume24h && t.marketCap && t.volume24h / t.marketCap >= 0.35 && abs < 10) {
      alerts.push({
        level: "medium",
        type: "volume-spike",
        token: t.symbol,
        title: `${t.symbol} volume spike — ${fmtUsd(t.volume24h)} traded (over a third of its market cap)`,
        detail: explainToken(t),
      });
    }
  }
  const order = { high: 0, medium: 1, low: 2 };
  return alerts.sort((a, b) => order[a.level] - order[b.level]).slice(0, 8);
}

/** The headline daily brief: "Solana today, explained simply." */
export function buildBrief(tokens) {
  const live = tokens.filter((t) => !isStable(t));
  const withChange = live.filter((t) => t.change24h != null);
  const gainers = [...withChange].sort((a, b) => b.change24h - a.change24h);
  const up = withChange.filter((t) => t.change24h > 0).length;
  const breadth = withChange.length ? Math.round((up / withChange.length) * 100) : 0;

  const sol = tokens.find((t) => t.id === "solana");
  const topGainer = gainers[0];
  const topLoser = gainers[gainers.length - 1];
  const volumeLeader = [...live].sort((a, b) => (b.volume24h || 0) - (a.volume24h || 0))[0];
  const totalVolume = live.reduce((s, t) => s + (t.volume24h || 0), 0);
  const totalMcap = live.reduce((s, t) => s + (t.marketCap || 0), 0);

  const mood =
    breadth >= 65 ? "risk-on" : breadth >= 50 ? "cautiously positive" : breadth >= 35 ? "mixed" : "risk-off";

  const headline = sol
    ? `Solana ${directionWord(sol.change24h)} (${fmtPct(sol.change24h)}) as ${breadth}% of top ecosystem tokens trade green — market mood: ${mood}.`
    : `Solana ecosystem mood: ${mood} — ${breadth}% of top tokens are green today.`;

  const lines = [];
  if (sol) lines.push(explainToken(sol, "As the ecosystem's anchor asset, SOL sets the tone for everything below it."));
  if (topGainer && topGainer.change24h > 0)
    lines.push(`Biggest mover up: ${explainToken(topGainer)}`);
  if (topLoser && topLoser.change24h < 0)
    lines.push(`Biggest mover down: ${explainToken(topLoser)}`);
  if (volumeLeader)
    lines.push(`Most traded: ${volumeLeader.name} (${volumeLeader.symbol}) with ${fmtUsd(volumeLeader.volume24h)} in 24h volume.`);
  lines.push(
    `Across the top ${live.length} non-stablecoin Solana tokens: ${fmtUsd(totalMcap)} combined market cap and ${fmtUsd(totalVolume)} traded in 24 hours.`
  );

  return {
    headline,
    mood,
    breadthPct: breadth,
    summary: lines,
    movers: {
      gainers: gainers.slice(0, 5).map(pickMover),
      losers: gainers.slice(-5).reverse().map(pickMover),
      byVolume: [...live]
        .sort((a, b) => (b.volume24h || 0) - (a.volume24h || 0))
        .slice(0, 5)
        .map(pickMover),
    },
  };
}

function pickMover(t) {
  return {
    id: t.id,
    symbol: t.symbol,
    name: t.name,
    image: t.image,
    price: t.price,
    change24h: t.change24h,
    volume24h: t.volume24h,
    marketCap: t.marketCap,
    explain: explainToken(t),
  };
}

export { fmtUsd, fmtPct };
