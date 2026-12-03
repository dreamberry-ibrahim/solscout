// SolScout frontend — talks only to our own /api/* endpoints.

const $ = (id) => document.getElementById(id);

const fmtUsd = (n) => {
  if (n == null || isNaN(n)) return "—";
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Number(n).toFixed(n < 1 ? 4 : 2)}`;
};
const fmtPct = (n) =>
  n == null || isNaN(n) ? "—" : `${n >= 0 ? "+" : ""}${Number(n).toFixed(1)}%`;
const cls = (n) => (n == null ? "" : n >= 0 ? "up" : "down");
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

async function api(path) {
  const res = await fetch(path);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

function ago(ts) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  return `${Math.round(s / 60)}m ago`;
}

async function loadHealth() {
  try {
    const h = await api("/api/health");
    $("cluster-dot").className = "dot " + (h.solanaMainnetSlot ? "ok" : "bad");
    $("cluster-status").textContent = h.solanaMainnetSlot
      ? `Solana mainnet · slot ${h.solanaMainnetSlot.toLocaleString()}`
      : "Solana RPC unreachable";
  } catch {
    $("cluster-dot").className = "dot bad";
    $("cluster-status").textContent = "offline";
  }
}

async function loadBrief() {
  const b = await api("/api/brief");
  $("brief-headline").textContent = b.headline;
  $("brief-lines").innerHTML = b.summary.map((l) => `<li>${esc(l)}</li>`).join("");
  $("brief-meta").textContent =
    `Market mood: ${b.mood} · ${b.breadthPct}% green · updated ${ago(b.fetchedAt)}` +
    (b.stale ? " (cached)" : "");
  renderMovers($("gainers"), b.movers.gainers, "change24h");
  renderMovers($("losers"), b.movers.losers, "change24h");
  renderMovers($("by-volume"), b.movers.byVolume, "volume24h");
}

function renderMovers(el, list, key) {
  el.innerHTML = list
    .map(
      (t) => `
    <div class="mover" data-explain="${esc(t.id)}" title="${esc(t.explain)}">
      <img src="${esc(t.image)}" alt="" loading="lazy" />
      <div><div class="sym">${esc(t.symbol)}</div><div class="name">${esc(t.name)}</div></div>
      <div class="vals">
        <div>${fmtUsd(t.price)}</div>
        <div class="${key === "change24h" ? cls(t.change24h) : ""}">${
          key === "change24h" ? fmtPct(t.change24h) : fmtUsd(t.volume24h) + " vol"
        }</div>
      </div>
    </div>`
    )
    .join("");
}

async function loadAlerts() {
  const { alerts } = await api("/api/alerts");
  $("alerts").innerHTML = alerts.length
    ? alerts
        .map(
          (a) => `
      <div class="alert ${esc(a.level)}">
        <div class="alert-title">${a.level === "high" ? "🔴" : "🟡"} ${esc(a.title)}</div>
        <div class="alert-detail">${esc(a.detail)}</div>
      </div>`
        )
        .join("")
    : `<p class="muted">No big moves right now — the Solana market is calm.</p>`;
}

async function loadMarkets() {
  const { tokens, fetchedAt, stale } = await api("/api/markets");
  $("markets-meta").textContent =
    `Live from CoinGecko · updated ${ago(fetchedAt)}` + (stale ? " (cached snapshot)" : "");
  $("markets-body").innerHTML = tokens
    .map(
      (t, i) => `
    <tr data-explain="${esc(t.id)}">
      <td>${t.marketCapRank ?? i + 1}</td>
      <td><div class="token-cell"><img src="${esc(t.image)}" alt="" loading="lazy" /><span><b>${esc(t.symbol)}</b> <span class="muted">${esc(t.name)}</span></span></div></td>
      <td>${fmtUsd(t.price)}</td>
      <td class="${cls(t.change24h)}">${fmtPct(t.change24h)}</td>
      <td>${fmtUsd(t.volume24h)}</td>
      <td>${fmtUsd(t.marketCap)}</td>
      <td><span class="explain-link">Explain →</span></td>
    </tr>`
    )
    .join("");
}

async function showExplain(id) {
  try {
    const { token, explain } = await api(`/api/explain/${encodeURIComponent(id)}`);
    $("modal-title").textContent = `${token.name} (${token.symbol})`;
    $("modal-body").textContent = explain;
    $("modal").classList.remove("hidden");
  } catch (e) {
    $("modal-title").textContent = "Scout";
    $("modal-body").textContent = e.message;
    $("modal").classList.remove("hidden");
  }
}

document.addEventListener("click", (e) => {
  const row = e.target.closest("[data-explain]");
  if (row) showExplain(row.dataset.explain);
});
$("modal-close").addEventListener("click", () => $("modal").classList.add("hidden"));
$("modal").addEventListener("click", (e) => {
  if (e.target === $("modal")) $("modal").classList.add("hidden");
});

$("wallet-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const address = $("wallet-input").value.trim();
  const network = $("wallet-network").value;
  const box = $("wallet-result");
  if (!address) return;
  box.innerHTML = `<p class="muted">Reading the ${network} blockchain…</p>`;
  try {
    const w = await api(`/api/wallet/${encodeURIComponent(address)}?network=${network}`);
    const txs = w.recentTransactions.length
      ? w.recentTransactions
          .map(
            (t) => `
        <div class="tx">
          <span class="pill ${esc(t.status)}">${esc(t.status)}</span>
          <span>${esc(t.signature.slice(0, 20))}…</span>
          <span class="muted">${t.time ? new Date(t.time).toLocaleString() : ""}</span>
          <span class="muted">slot ${t.slot}</span>
        </div>`
          )
          .join("")
      : `<p class="muted">No recent transactions found on ${network}.</p>`;
    box.innerHTML = `
      <div class="wallet-box">
        <div class="muted">Balance on ${esc(w.network)}</div>
        <div class="bal">${w.balanceSol.toFixed(4)} SOL</div>
        <div class="muted" style="margin:10px 0 4px">Recent activity</div>
        ${txs}
      </div>`;
  } catch (err) {
    box.innerHTML = `<p class="error">${esc(err.message)}</p>`;
  }
});

async function refreshAll() {
  await Promise.allSettled([loadHealth(), loadBrief(), loadAlerts(), loadMarkets()]);
}

$("refresh-btn").addEventListener("click", refreshAll);
refreshAll();
setInterval(refreshAll, 120_000);
