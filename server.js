// SolScout — zero-dependency Node server.
// Serves the web app and a small JSON API:
//   GET /api/markets            CoinGecko Solana-ecosystem markets (cached)
//   GET /api/brief              plain-language daily brief + movers
//   GET /api/alerts             threshold alerts from the latest snapshot
//   GET /api/explain/:coinId    one token, explained simply
//   GET /api/wallet/:address    Solana balance + recent activity (read-only)
//   GET /api/tx/:signature      one transaction, summarised
//   GET /api/health             service + cluster status
// Query param ?network=mainnet|devnet applies to the Solana endpoints.

import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import { getSolanaMarkets } from "./lib/coingecko.js";
import { buildBrief, buildAlerts, explainToken } from "./lib/scout.js";
import { getWalletInfo, getTxSummary, getSlot } from "./lib/solana.js";

// Minimal .env loader (no dependency): KEY=VALUE lines.
try {
  const envText = await readFile(new URL("./.env", import.meta.url), "utf8");
  for (const line of envText.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {
  /* no .env file — defaults are fine */
}

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = join(fileURLToPath(new URL(".", import.meta.url)), "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]
  try {
    if (parts[1] === "health") {
      let slot = null;
      try {
        slot = await getSlot("mainnet");
      } catch {
        /* cluster unreachable — report degraded, don't crash */
      }
      return sendJSON(res, 200, {
        ok: true,
        service: "solana-scout",
        solanaMainnetSlot: slot,
        time: new Date().toISOString(),
      });
    }

    if (parts[1] === "markets") {
      const { tokens, fetchedAt, stale } = await getSolanaMarkets();
      return sendJSON(res, 200, { tokens, fetchedAt, stale, source: "CoinGecko" });
    }

    if (parts[1] === "brief") {
      const { tokens, fetchedAt, stale } = await getSolanaMarkets();
      return sendJSON(res, 200, { ...buildBrief(tokens), fetchedAt, stale });
    }

    if (parts[1] === "alerts") {
      const { tokens, fetchedAt, stale } = await getSolanaMarkets();
      return sendJSON(res, 200, { alerts: buildAlerts(tokens), fetchedAt, stale });
    }

    if (parts[1] === "explain" && parts[2]) {
      const { tokens } = await getSolanaMarkets();
      const token = tokens.find((t) => t.id === parts[2]);
      if (!token) return sendJSON(res, 404, { error: "Token not in the tracked Solana list." });
      return sendJSON(res, 200, { token, explain: explainToken(token) });
    }

    if (parts[1] === "wallet" && parts[2]) {
      const network = url.searchParams.get("network") || "mainnet";
      const info = await getWalletInfo(decodeURIComponent(parts[2]), network);
      return sendJSON(res, 200, info);
    }

    if (parts[1] === "tx" && parts[2]) {
      const network = url.searchParams.get("network") || "mainnet";
      const info = await getTxSummary(decodeURIComponent(parts[2]), network);
      return sendJSON(res, 200, info);
    }

    return sendJSON(res, 404, { error: "Unknown API route." });
  } catch (err) {
    return sendJSON(res, err.status || 502, { error: err.message });
  }
}

async function handleStatic(res, url) {
  let path = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = normalize(join(PUBLIC_DIR, path));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { "content-type": MIME[extname(filePath)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith("/api/")) return handleApi(req, res, url);
  return handleStatic(res, url);
});

server.listen(PORT, () => {
  console.log(`SolScout running at http://localhost:${PORT}`);
});
