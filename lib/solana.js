// Solana on-chain layer — read-only JSON-RPC against public clusters.
// No wallet, no keys, no signing: balance + activity lookups only.

const CLUSTERS = {
  mainnet: () =>
    process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
  devnet: () => "https://api.devnet.solana.com",
};

export function clusterUrl(network = "mainnet") {
  const fn = CLUSTERS[network] || CLUSTERS.mainnet;
  return fn();
}

let rpcId = 0;
async function rpc(network, method, params) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(clusterUrl(network), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status}`);
    const json = await res.json();
    if (json.error) throw new Error(`Solana RPC: ${json.error.message}`);
    return json.result;
  } finally {
    clearTimeout(timer);
  }
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export function isValidAddress(address) {
  return typeof address === "string" && BASE58.test(address.trim());
}

/** Balance + recent activity for any Solana address. */
export async function getWalletInfo(address, network = "mainnet") {
  address = address.trim();
  if (!isValidAddress(address)) {
    throw Object.assign(new Error("That doesn't look like a Solana address."), {
      status: 400,
    });
  }
  const [balance, signatures] = await Promise.all([
    rpc(network, "getBalance", [address, { commitment: "confirmed" }]),
    rpc(network, "getSignaturesForAddress", [address, { limit: 10 }]),
  ]);
  return {
    address,
    network,
    balanceSol: balance.value / 1e9,
    recentTransactions: signatures.map((s) => ({
      signature: s.signature,
      slot: s.slot,
      time: s.blockTime ? new Date(s.blockTime * 1000).toISOString() : null,
      status: s.err ? "failed" : "success",
    })),
  };
}

/** Plain summary of a single transaction. */
export async function getTxSummary(signature, network = "mainnet") {
  const tx = await rpc(network, "getTransaction", [
    signature,
    { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 },
  ]);
  if (!tx) {
    throw Object.assign(new Error("Transaction not found on this network."), {
      status: 404,
    });
  }
  const msg = tx.transaction.message;
  const programs = [
    ...new Set(
      (msg.instructions || []).map((ix) => ix.program || ix.programId).filter(Boolean)
    ),
  ];
  const pre = tx.meta?.preBalances?.[0] ?? 0;
  const post = tx.meta?.postBalances?.[0] ?? 0;
  return {
    signature,
    network,
    slot: tx.slot,
    time: tx.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null,
    status: tx.meta?.err ? "failed" : "success",
    feeSol: (tx.meta?.fee ?? 0) / 1e9,
    signerBalanceChangeSol: (post - pre) / 1e9,
    programsInvolved: programs,
  };
}

/** Cluster health — used by the /api/health check and the UI status dot. */
export async function getSlot(network = "mainnet") {
  return rpc(network, "getSlot", [{ commitment: "confirmed" }]);
}
