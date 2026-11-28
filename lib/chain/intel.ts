/*
 * SENTINEL intelligence layer.
 * Reads raw Robinhood Chain data from Blockscout and derives the views the
 * app shows: movements, wallet profiles, relationship graphs and token risk.
 * Every heuristic here is labelled as such in the UI.
 */
import { ApiError, addrOf, bs, bsPages, holdersOf, lc, nameOf, num, tokenAddrOf, units, type Json } from "./api";
import type {
  Acquisition,
  ActivityPoint,
  ChainStats,
  EntityType,
  GraphCluster,
  GraphEdge,
  GraphNode,
  Holding,
  Interaction,
  MoveType,
  Movement,
  NodeKind,
  RelatedWallet,
  RelationshipGraph,
  RiskIndicator,
  RiskLevel,
  TokenRiskReport,
  TokenSummary,
  WalletProfile,
  WalletRef,
  WalletTx,
} from "../types";

/* ------------------------------------------------------------------ */
/* Classification helpers                                               */
/* ------------------------------------------------------------------ */

const EXCHANGE_RE = /binance|coinbase|kraken|okx|bybit|kucoin|gate\.?io|bitget|htx|huobi|mexc|crypto\.com|bitfinex|gemini|upbit|bitstamp|exchange/i;
const DEX_RE = /pool|pair|swap|router|uniswap|sushi|curve|balancer|camelot|aerodrome|velodrome|pancake|\bdex\b|\bamm\b|\blp\b/i;
const BRIDGE_RE = /bridge|gateway|portal/i;
const STABLES = new Set(["USDC", "USDT", "DAI", "USDC.E", "USDBC", "PYUSD", "USDG", "USDE", "FDUSD", "TUSD", "USDS"]);
export const ZERO = "0x0000000000000000000000000000000000000000";
const BURN = new Set([ZERO, "0x000000000000000000000000000000000000dead"]);
const LEVELS: RiskLevel[] = ["low", "medium", "high", "critical"];
const levelFromScore = (s: number): RiskLevel => (s >= 75 ? "critical" : s >= 50 ? "high" : s >= 25 ? "medium" : "low");
const scoreOf = (ind: { level: RiskLevel }[]) =>
  ind.length ? Math.round((ind.reduce((s, i) => s + LEVELS.indexOf(i.level), 0) / (ind.length * 3)) * 100) : 0;

export function entityOf(x: Json): EntityType {
  const name = nameOf(x) ?? "";
  const isContract = !!x?.is_contract;
  if (EXCHANGE_RE.test(name) && !DEX_RE.test(name)) return "exchange";
  if (BRIDGE_RE.test(name)) return "bridge";
  if (isContract && DEX_RE.test(name)) return "dex";
  if (isContract && x?.token) return "token";
  if (isContract) return "contract";
  return "wallet";
}

export function refOf(x: Json): WalletRef {
  return { address: addrOf(x), label: nameOf(x), entity: entityOf(x) };
}

function priceOf(token: Json): number | null {
  const p = num(token?.exchange_rate);
  if (p !== null) return p;
  return STABLES.has(String(token?.symbol ?? "").toUpperCase()) ? 1 : null;
}

/* ------------------------------------------------------------------ */
/* Chain overview                                                       */
/* ------------------------------------------------------------------ */

export async function getStats(): Promise<ChainStats> {
  const s: Json = await bs("stats");
  const gas = s?.gas_prices?.average;
  return {
    totalAddresses: num(s?.total_addresses),
    totalTransactions: num(s?.total_transactions),
    totalBlocks: num(s?.total_blocks),
    transactionsToday: num(s?.transactions_today),
    averageBlockTimeMs: num(s?.average_block_time),
    gasPriceGwei: num(typeof gas === "object" && gas !== null ? gas.price : gas),
    ethPriceUsd: num(s?.coin_price),
    utilizationPct: num(s?.network_utilization_percentage),
  };
}

export async function getActivity(): Promise<ActivityPoint[]> {
  const r: Json = await bs("stats/charts/transactions");
  const rows: Json[] = r?.chart_data ?? [];
  return rows
    .map((d) => ({ t: new Date(`${d.date}T00:00:00Z`).toISOString(), tx: num(d.transaction_count ?? d.transactions_count ?? d.tx_count) ?? 0 }))
    .sort((a, b) => a.t.localeCompare(b.t));
}

export async function getLatestBlock(): Promise<{ height: number; time: string } | null> {
  const blocks: Json = await bs("main-page/blocks");
  const b = Array.isArray(blocks) ? blocks[0] : blocks?.items?.[0];
  return b ? { height: Number(b.height), time: b.timestamp } : null;
}

/* ------------------------------------------------------------------ */
/* Movements                                                            */
/* ------------------------------------------------------------------ */

function classifyTransfer(tt: Json, from: WalletRef, to: WalletRef): MoveType {
  const kind = String(tt?.type ?? "");
  if (kind === "token_minting" || from.address === ZERO) return "mint";
  if (kind === "token_burning" || BURN.has(to.address)) return "burn";
  const method = lc(tt?.method);
  if (method.includes("addliquidity")) return "liquidity_add";
  if (method.includes("removeliquidity")) return "liquidity_remove";
  if (from.entity === "dex") return "buy";
  if (to.entity === "dex") return "sell";
  if (to.entity === "exchange") return "exchange_in";
  if (from.entity === "exchange") return "exchange_out";
  return "transfer";
}

export function movementFromTokenTransfer(tt: Json): Movement | null {
  const token = tt?.token ?? {};
  if (token.type && token.type !== "ERC-20") return null;
  const total = tt?.total ?? {};
  if (total.value === undefined) return null;
  const amount = units(total.value, total.decimals ?? token.decimals ?? 18);
  const price = priceOf(token);
  const from = refOf(tt.from);
  const to = refOf(tt.to);
  const hash = tt.transaction_hash ?? tt.tx_hash ?? "";
  return {
    id: `${hash}:${tt.log_index ?? ""}:${tokenAddrOf(token)}`,
    hash,
    time: tt.timestamp ?? tt.block_timestamp ?? new Date().toISOString(),
    type: classifyTransfer(tt, from, to),
    symbol: token.symbol ?? "?",
    tokenAddress: tokenAddrOf(token) || null,
    amount,
    valueUsd: price === null ? null : amount * price,
    from,
    to,
    method: tt.method ?? null,
  };
}

export function movementFromTx(tx: Json, ethPrice: number | null): Movement | null {
  const amount = units(tx?.value ?? "0", 18);
  if (!(amount > 0) || !tx?.to) return null;
  const from = refOf(tx.from);
  const to = refOf(tx.to);
  const type: MoveType = to.entity === "exchange" ? "exchange_in" : from.entity === "exchange" ? "exchange_out" : "transfer";
  return {
    id: `${tx.hash}:native`,
    hash: tx.hash,
    time: tx.timestamp,
    type,
    symbol: "ETH",
    tokenAddress: null,
    amount,
    valueUsd: ethPrice === null ? null : amount * ethPrice,
    from,
    to,
    method: tx.method ?? null,
  };
}

/** Most recent value-moving activity on the chain, newest first. */
export async function getMovements(pages = 3): Promise<{ items: Movement[]; ethPrice: number | null }> {
  const [tts, txs, stats] = await Promise.allSettled([
    bsPages("token-transfers", { type: "ERC-20" }, pages),
    bsPages("transactions", { filter: "validated" }, Math.max(1, pages - 1)),
    getStats(),
  ]);
  if (tts.status === "rejected" && txs.status === "rejected") throw tts.reason;
  const ethPrice = stats.status === "fulfilled" ? stats.value.ethPriceUsd : null;
  const out = new Map<string, Movement>();
  if (tts.status === "fulfilled") for (const t of tts.value.items) { const m = movementFromTokenTransfer(t); if (m) out.set(m.id, m); }
  if (txs.status === "fulfilled") for (const t of txs.value.items) { const m = movementFromTx(t, ethPrice); if (m) out.set(m.id, m); }
  return { items: [...out.values()].sort((a, b) => b.time.localeCompare(a.time)), ethPrice };
}

/* ------------------------------------------------------------------ */
/* Wallet                                                               */
/* ------------------------------------------------------------------ */

interface WalletRaw {
  info: Json;
  counters: Json | null;
  balances: Json[];
  txs: Json[];
  txsComplete: boolean;
  tts: Json[];
  ttsComplete: boolean;
  ethPrice: number | null;
}

async function loadWalletRaw(address: string): Promise<WalletRaw | null> {
  const a = address.toLowerCase();
  let info: Json;
  try {
    info = await bs(`addresses/${a}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
  const [counters, balances, txs, tts, stats] = await Promise.allSettled([
    bs(`addresses/${a}/counters`),
    bs(`addresses/${a}/token-balances`),
    bsPages(`addresses/${a}/transactions`, {}, 3),
    bsPages(`addresses/${a}/token-transfers`, { type: "ERC-20" }, 2),
    getStats(),
  ]);
  return {
    info,
    counters: counters.status === "fulfilled" ? counters.value : null,
    balances: balances.status === "fulfilled" && Array.isArray(balances.value) ? balances.value : [],
    txs: txs.status === "fulfilled" ? txs.value.items : [],
    txsComplete: txs.status === "fulfilled" ? txs.value.complete : false,
    tts: tts.status === "fulfilled" ? tts.value.items : [],
    ttsComplete: tts.status === "fulfilled" ? tts.value.complete : false,
    ethPrice: stats.status === "fulfilled" ? stats.value.ethPriceUsd : null,
  };
}

function walletTxs(a: string, raw: WalletRaw): WalletTx[] {
  const list: WalletTx[] = [];
  for (const tx of raw.txs) {
    const from = addrOf(tx.from);
    const to = tx.to ? addrOf(tx.to) : "";
    const amount = units(tx.value ?? "0", 18);
    const dir = from === a ? (to === a ? "self" : "out") : "in";
    const cp = dir === "in" ? tx.from : tx.to ?? tx.created_contract ?? { hash: "" };
    list.push({
      hash: tx.hash,
      time: tx.timestamp,
      direction: dir,
      kind: amount > 0 ? "native" : "call",
      symbol: "ETH",
      amount,
      valueUsd: raw.ethPrice === null ? null : amount * raw.ethPrice,
      counterparty: cp?.hash || cp?.address_hash ? refOf(cp) : { address: "", label: tx.created_contract ? "Contract creation" : "—", entity: "contract" },
      method: tx.method ?? (tx.created_contract ? "Deploy contract" : null),
      status: tx.status === "error" || tx.result === "error" ? "error" : "ok",
    });
  }
  for (const tt of raw.tts) {
    const m = movementFromTokenTransfer(tt);
    if (!m) continue;
    const dir = m.from.address === a ? (m.to.address === a ? "self" : "out") : "in";
    list.push({
      hash: m.hash,
      time: m.time,
      direction: dir,
      kind: "token",
      symbol: m.symbol,
      amount: m.amount,
      valueUsd: m.valueUsd,
      counterparty: dir === "in" ? m.from : m.to,
      method: m.method,
      status: "ok",
    });
  }
  return list.sort((x, y) => y.time.localeCompare(x.time));
}

export async function getWallet(address: string): Promise<WalletProfile | null> {
  const a = address.toLowerCase();
  const raw = await loadWalletRaw(a);
  if (!raw) return null;
  const { info } = raw;

  /* Holdings */
  const holdings: Holding[] = [];
  const balanceEth = units(info.coin_balance ?? "0", 18);
  if (balanceEth > 0) holdings.push({ symbol: "ETH", name: "Ether", tokenAddress: null, amount: balanceEth, priceUsd: raw.ethPrice, valueUsd: raw.ethPrice === null ? null : balanceEth * raw.ethPrice });
  for (const b of raw.balances) {
    const t = b.token ?? {};
    if (t.type && t.type !== "ERC-20") continue;
    const amount = units(b.value, t.decimals ?? 18);
    if (!(amount > 0)) continue;
    const price = priceOf(t);
    holdings.push({ symbol: t.symbol ?? "?", name: t.name ?? "Unknown token", tokenAddress: tokenAddrOf(t), amount, priceUsd: price, valueUsd: price === null ? null : amount * price });
  }
  holdings.sort((x, y) => (y.valueUsd ?? -1) - (x.valueUsd ?? -1));
  const portfolioUsd = holdings.reduce((s, h) => s + (h.valueUsd ?? 0), 0);
  const pricedShare = holdings.length ? holdings.filter((h) => h.valueUsd !== null).length / holdings.length : 1;

  const transactions = walletTxs(a, raw);
  const complete = raw.txsComplete && raw.ttsComplete;
  const oldest = transactions[transactions.length - 1];
  const firstSeen = oldest?.time ?? null;

  /* Funding: earliest inbound value */
  const inbound = transactions.filter((t) => t.direction === "in" && t.amount > 0);
  const firstIn = inbound[inbound.length - 1];
  const funding = firstIn ? { ...firstIn.counterparty, amount: firstIn.amount, symbol: firstIn.symbol, time: firstIn.time, hash: firstIn.hash } : null;

  /* Acquisitions: first inbound transfer per token */
  const acqMap = new Map<string, Acquisition>();
  for (const tt of [...raw.tts].reverse()) {
    const m = movementFromTokenTransfer(tt);
    if (!m || m.to.address !== a || !m.tokenAddress || acqMap.has(m.tokenAddress)) continue;
    acqMap.set(m.tokenAddress, {
      symbol: m.symbol,
      tokenAddress: m.tokenAddress,
      firstSeen: m.time,
      via: m.type === "mint" ? "mint" : m.type === "buy" || lc(m.method).includes("swap") ? "swap" : "transfer",
      amount: m.amount,
      source: m.from,
    });
  }

  /* Interactions: contracts this wallet called */
  const inter = new Map<string, Interaction>();
  for (const tx of raw.txs) {
    if (addrOf(tx.from) !== a || !tx.to?.is_contract) continue;
    const to = addrOf(tx.to);
    const cur = inter.get(to);
    if (cur) cur.count++;
    else inter.set(to, { address: to, name: nameOf(tx.to) ?? "Unnamed contract", count: 1, last: tx.timestamp, entity: entityOf(tx.to) });
  }
  const interactions = [...inter.values()].sort((x, y) => y.count - x.count).slice(0, 10);

  /* Related wallets: frequent non-contract counterparties */
  const rel = new Map<string, RelatedWallet & { ins: number; outs: number }>();
  for (const t of transactions) {
    const c = t.counterparty;
    if (!c.address || c.address === a || c.entity === "contract" || c.entity === "dex" || c.entity === "token" || BURN.has(c.address)) continue;
    const r = rel.get(c.address) ?? { ...c, relation: "", txCount: 0, volumeUsd: 0, ins: 0, outs: 0 };
    r.txCount++;
    r.volumeUsd += t.valueUsd ?? 0;
    if (t.direction === "in") r.ins++;
    else r.outs++;
    rel.set(c.address, r);
  }
  const related: RelatedWallet[] = [...rel.values()]
    .map(({ ins, outs, ...r }) => ({ ...r, relation: ins && outs ? "Sends and receives" : ins ? "Sent funds to this wallet" : "Received funds from this wallet" }))
    .sort((x, y) => y.txCount - x.txCount || y.volumeUsd - x.volumeUsd)
    .slice(0, 12);

  /* Risk indicators (heuristics) */
  const indicators: RiskIndicator[] = [];
  const now = Date.now();
  if (firstSeen) {
    const days = Math.floor((now - Date.parse(firstSeen)) / 86400000);
    indicators.push({
      id: "age",
      label: "Wallet age",
      level: !complete ? "low" : days < 7 ? "high" : days < 30 ? "medium" : "low",
      value: complete ? `${days} days` : `${days}+ days`,
      detail: complete
        ? days < 30
          ? "Recently created wallets are common in coordinated launches and exit schemes."
          : "An established history makes a disposable wallet less likely."
        : "Only recent history was scanned; the wallet is at least this old.",
    });
  }
  indicators.push(
    funding
      ? {
          id: "funding",
          label: "Funding source",
          level: funding.entity === "exchange" || funding.entity === "bridge" ? "low" : funding.entity === "dex" ? "low" : "medium",
          value: funding.label ?? `${funding.address.slice(0, 8)}…`,
          detail:
            funding.entity === "exchange"
              ? "First funds came from a labelled exchange."
              : funding.entity === "bridge"
                ? "First funds were bridged in."
                : complete
                  ? "First funds came from an unlabelled wallet, so their origin is not attributed."
                  : "Earliest inbound funds within the scanned history came from an unlabelled source.",
        }
      : { id: "funding", label: "Funding source", level: "medium", value: "Not found", detail: "No inbound value transfer was found in the scanned history." },
  );
  const outs = raw.txs.filter((t) => addrOf(t.from) === a);
  const failed = outs.filter((t) => t.status === "error" || t.result === "error").length;
  if (outs.length >= 5) {
    const pct = (failed / outs.length) * 100;
    indicators.push({
      id: "failed",
      label: "Failed transactions",
      level: pct > 30 ? "high" : pct > 12 ? "medium" : "low",
      value: `${pct.toFixed(0)}% of ${outs.length} sent`,
      detail: "A high failure rate is typical of bots racing for new tokens or of failed exploit attempts.",
    });
  }
  const deployments = raw.txs.filter((t) => addrOf(t.from) === a && t.created_contract).length;
  indicators.push({
    id: "deployments",
    label: "Contract deployments",
    level: deployments >= 10 ? "high" : deployments >= 3 ? "medium" : "low",
    value: deployments ? `${deployments} in scanned history` : "None found",
    detail: deployments >= 3 ? "Wallets that deploy many contracts include token launchers; check what happened to those tokens." : "No unusual deployment activity.",
  });
  const unpriced = holdings.filter((h) => h.valueUsd === null).length;
  indicators.push({
    id: "unpriced",
    label: "Unpriced tokens held",
    level: unpriced > 15 ? "medium" : "low",
    value: `${unpriced} of ${holdings.length}`,
    detail: "Tokens with no market price are often airdrop spam or very new launches.",
  });
  if (info.is_contract) {
    indicators.push({
      id: "contract",
      label: "Address type",
      level: info.is_verified ? "low" : "medium",
      value: info.is_verified ? "Verified contract" : "Unverified contract",
      detail: info.is_verified ? "Source code is published on the explorer." : "Source code is not published, so its behaviour cannot be reviewed.",
    });
  }
  const score = scoreOf(indicators);

  return {
    address: a,
    label: nameOf(info),
    entity: entityOf(info),
    isContract: !!info.is_contract,
    balanceEth,
    portfolioUsd,
    pricedShare,
    txCount: num(raw.counters?.transactions_count),
    transferCount: num(raw.counters?.token_transfers_count),
    firstSeen,
    firstSeenComplete: complete,
    lastActive: transactions[0]?.time ?? null,
    funding,
    holdings,
    transactions,
    acquisitions: [...acqMap.values()].sort((x, y) => x.firstSeen.localeCompare(y.firstSeen)),
    interactions,
    related,
    risk: { score, level: levelFromScore(score), indicators },
    scanned: raw.txs.length + raw.tts.length,
  };
}

/* ------------------------------------------------------------------ */
/* Relationship graph                                                   */
/* ------------------------------------------------------------------ */

interface Agg {
  ref: WalletRef;
  inUsd: number;
  outUsd: number;
  ins: number;
  outs: number;
  first: string;
  symbols: Set<string>;
  token: boolean;
  calls: number;
}

export async function getGraph(address: string): Promise<RelationshipGraph | null> {
  const a = address.toLowerCase();
  const profile = await getWallet(a);
  if (!profile) return null;

  const agg = new Map<string, Agg>();
  for (const t of profile.transactions) {
    const c = t.counterparty;
    if (!c.address || c.address === a || BURN.has(c.address)) continue;
    const g = agg.get(c.address) ?? { ref: c, inUsd: 0, outUsd: 0, ins: 0, outs: 0, first: t.time, symbols: new Set<string>(), token: false, calls: 0 };
    if (t.kind === "call") g.calls++;
    else if (t.direction === "in") { g.ins++; g.inUsd += t.valueUsd ?? 0; }
    else { g.outs++; g.outUsd += t.valueUsd ?? 0; }
    if (t.kind === "token") { g.token = true; g.symbols.add(t.symbol); }
    if (t.time < g.first) g.first = t.time;
    agg.set(c.address, g);
  }
  const all = [...agg.values()];
  const isContractish = (g: Agg) => ["contract", "dex", "token"].includes(g.ref.entity);

  const exchanges = all.filter((g) => g.ref.entity === "exchange" || g.ref.entity === "bridge").sort((x, y) => y.inUsd + y.outUsd - (x.inUsd + x.outUsd)).slice(0, 3);
  const contracts = all.filter((g) => isContractish(g)).sort((x, y) => y.calls + y.ins + y.outs - (x.calls + x.ins + x.outs)).slice(0, 5);
  const wallets = all.filter((g) => !isContractish(g) && !exchanges.includes(g));
  const shared = wallets.filter((g) => g.ins && g.outs).sort((x, y) => y.ins + y.outs - (x.ins + x.outs)).slice(0, 3);
  const funders = wallets.filter((g) => g.ins && !shared.includes(g)).sort((x, y) => y.inUsd - x.inUsd || y.ins - x.ins).slice(0, 4);
  const receivers = wallets.filter((g) => g.outs && !g.ins && !shared.includes(g)).sort((x, y) => y.outUsd - x.outUsd || y.outs - x.outs).slice(0, 5);

  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const id = (s: string) => `n_${s}`;
  const risk = (e: EntityType): RiskLevel => (e === "contract" ? "medium" : "low");
  const place = (g: Agg, kind: NodeKind, x: number, y: number, extra: Partial<GraphNode> = {}) =>
    nodes.push({
      id: id(g.ref.address),
      address: g.ref.address,
      label: g.ref.label,
      kind,
      x,
      y,
      valueUsd: g.inUsd + g.outUsd,
      txCount: g.ins + g.outs + g.calls,
      firstSeen: g.first,
      risk: risk(g.ref.entity),
      ...extra,
    });
  const edge = (s: string, t: string, kind: GraphEdge["kind"], valueUsd: number, txCount: number, symbol?: string) =>
    edges.push({ id: `e${edges.length}`, source: s, target: t, kind, valueUsd, txCount, symbol });

  nodes.push({
    id: "root",
    address: a,
    label: profile.label,
    kind: "target",
    x: 0,
    y: 0,
    valueUsd: profile.portfolioUsd,
    txCount: profile.txCount ?? profile.transactions.length,
    firstSeen: profile.firstSeen ?? new Date().toISOString(),
    risk: profile.risk.level,
    note: "Investigation root",
  });

  const spread = (n: number, i: number, span: number) => (n <= 1 ? 0 : -span / 2 + (span / (n - 1)) * i);
  funders.forEach((g, i) => {
    const isFirst = profile.funding?.address === g.ref.address;
    place(g, "funder", -340 - (i % 2) * 50, spread(funders.length, i, 360) - 40, isFirst ? { note: "First funding source found" } : {});
    edge(id(g.ref.address), "root", g.token ? "token" : "funding", g.inUsd, g.ins, [...g.symbols][0] ?? "ETH");
  });
  receivers.forEach((g, i) => {
    place(g, "receiver", 340 + (i % 2) * 60, spread(receivers.length, i, 420) - 20);
    edge("root", id(g.ref.address), g.token ? "token" : "transfer", g.outUsd, g.outs, [...g.symbols][0] ?? "ETH");
  });
  exchanges.forEach((g, i) => {
    place(g, "exchange", 200 + i * 170, -300);
    if (g.ins) edge(id(g.ref.address), "root", "funding", g.inUsd, g.ins);
    if (g.outs) edge("root", id(g.ref.address), "transfer", g.outUsd, g.outs);
  });
  contracts.forEach((g, i) => {
    place(g, "contract", -330 + i * 130, -300 - (i % 2) * 40);
    edge("root", id(g.ref.address), g.token ? "token" : "contract", g.inUsd + g.outUsd, g.calls + g.ins + g.outs, [...g.symbols][0]);
  });
  shared.forEach((g, i) => {
    place(g, "shared", 170 + i * 130, 260 + (i % 2) * 60, { note: "Sends to and receives from the root" });
    edge(id(g.ref.address), "root", "shared", g.inUsd + g.outUsd, g.ins + g.outs);
  });

  /* Suspected cluster: other wallets the first funder paid around the same time */
  const clusters: GraphCluster[] = [];
  const funder = profile.funding;
  if (funder && funder.entity === "wallet" && funder.address) {
    try {
      const { items } = await bsPages(`addresses/${funder.address}/transactions`, {}, 2);
      const t0 = Date.parse(funder.time);
      const siblings = new Map<string, Json>();
      for (const tx of items) {
        if (addrOf(tx.from) !== funder.address || !tx.to || tx.to.is_contract) continue;
        const to = addrOf(tx.to);
        if (to === a || siblings.has(to)) continue;
        if (units(tx.value ?? "0", 18) <= 0) continue;
        if (Math.abs(Date.parse(tx.timestamp) - t0) > 6 * 3600_000) continue;
        siblings.set(to, tx);
      }
      if (siblings.size >= 2) {
        const cid = "C-1";
        let fNode = nodes.find((n) => n.address === funder.address);
        if (!fNode) {
          nodes.push({ id: id(funder.address), address: funder.address, label: funder.label, kind: "funder", x: -360, y: 230, valueUsd: 0, txCount: 1, firstSeen: funder.time, risk: "medium", note: "First funding source found" });
          edge(id(funder.address), "root", "funding", 0, 1, funder.symbol);
          fNode = nodes[nodes.length - 1];
        }
        const list = [...siblings.entries()].slice(0, 6);
        const cx = -170, cy = 300;
        list.forEach(([to, tx], i) => {
          const ang = (i / list.length) * Math.PI * 2;
          const v = units(tx.value ?? "0", 18) * (profile.holdings.find((h) => h.symbol === "ETH")?.priceUsd ?? 0);
          nodes.push({ id: id(to), address: to, kind: "cluster", x: cx + Math.cos(ang) * 90, y: cy + Math.sin(ang) * 70, valueUsd: v, txCount: 1, firstSeen: tx.timestamp, risk: "medium", clusterId: cid, label: nameOf(tx.to) });
          edge(fNode!.id, id(to), "funding", v, 1, "ETH");
        });
        clusters.push({
          id: cid,
          label: "Suspected cluster C-1",
          confidence: Math.min(0.9, 0.45 + 0.08 * list.length),
          reason: `The wallet that first funded this address also funded ${siblings.size} other wallet${siblings.size === 1 ? "" : "s"} within 6 hours. Shared funding can indicate common control.`,
        });
      }
    } catch {
      /* cluster detection is best-effort */
    }
  }

  return { root: a, nodes, edges, clusters };
}

/* ------------------------------------------------------------------ */
/* Tokens                                                               */
/* ------------------------------------------------------------------ */

export function tokenSummary(t: Json): TokenSummary {
  const decimals = Number(t?.decimals ?? 18) || 0;
  return {
    address: tokenAddrOf(t),
    name: t?.name ?? "Unnamed token",
    symbol: t?.symbol ?? "?",
    decimals,
    priceUsd: priceOf(t),
    marketCapUsd: num(t?.circulating_market_cap),
    volume24hUsd: num(t?.volume_24h),
    holders: holdersOf(t),
    totalSupply: t?.total_supply ? units(t.total_supply, decimals) : null,
    iconUrl: t?.icon_url ?? null,
  };
}

export async function getTokens(params: { q?: string; next?: Record<string, string> } = {}) {
  const page: Json = await bs("tokens", { type: "ERC-20", q: params.q, ...(params.next ?? {}) });
  return { items: (page?.items ?? []).map(tokenSummary) as TokenSummary[], next: (page?.next_page_params ?? null) as Record<string, string> | null };
}

export async function getTokenRisk(address: string): Promise<TokenRiskReport | null> {
  const a = address.toLowerCase();
  let t: Json;
  try {
    t = await bs(`tokens/${a}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
  const token = tokenSummary(t);
  const [holdersR, scR, infoR, transfersR] = await Promise.allSettled([
    bsPages(`tokens/${a}/holders`, {}, 2),
    bs(`smart-contracts/${a}`),
    bs(`addresses/${a}`),
    bsPages(`tokens/${a}/transfers`, {}, 2),
  ]);
  const sc: Json = scR.status === "fulfilled" ? scR.value : null;
  const info: Json = infoR.status === "fulfilled" ? infoR.value : null;
  const verified = !!(sc?.is_verified ?? info?.is_verified);

  /* Holders */
  const supply = token.totalSupply ?? 0;
  const rawHolders: Json[] = holdersR.status === "fulfilled" ? holdersR.value.items : [];
  const holders = rawHolders.map((h) => {
    const ad = h.address ?? {};
    const address = addrOf(ad);
    const amt = units(h.value, token.decimals);
    const label = BURN.has(address) ? "Burn address" : nameOf(ad);
    return { address, label, pct: supply > 0 ? (amt / supply) * 100 : 0, entity: entityOf(ad), isContract: !!ad.is_contract };
  });
  const now = Date.now();
  const pools = holders.filter((h) => h.entity === "dex").map((h) => ({ address: h.address, label: h.label ?? "Liquidity pool", pct: h.pct }));
  // Contracts that are not recognised pools (launchpad curves, LP lockers, vesting, multisigs) are
  // reported separately instead of being counted as individual whales.
  const otherContracts = holders.filter((h) => h.isContract && h.entity !== "dex" && !BURN.has(h.address) && h.address !== a);
  const contractPct = otherContracts.reduce((s, h) => s + h.pct, 0);
  const people = holders.filter((h) => !BURN.has(h.address) && h.entity !== "dex" && !h.isContract);
  const top10Pct = people.slice(0, 10).reduce((s, h) => s + h.pct, 0);
  const top50 = people.slice(0, 50).reduce((s, h) => s + h.pct, 0);
  const burnPct = holders.filter((h) => BURN.has(h.address)).reduce((s, h) => s + h.pct, 0);
  const poolPct = pools.reduce((s, p) => s + p.pct, 0);
  const distribution = [
    { bucket: "Top 10", pct: top10Pct },
    { bucket: "11–50", pct: Math.max(0, top50 - top10Pct) },
    { bucket: "Pools", pct: poolPct },
    { bucket: "Contracts", pct: contractPct },
    { bucket: "Burned", pct: burnPct },
    { bucket: "Rest", pct: Math.max(0, 100 - top50 - poolPct - contractPct - burnPct) },
  ].filter((d) => d.pct > 0.01);

  /* Contract */
  const abi: Json[] = Array.isArray(sc?.abi) ? sc.abi : [];
  const fnNames = abi.filter((f) => f?.type === "function").map((f) => lc(f.name));
  const has = (re: RegExp) => fnNames.some((n) => re.test(n));
  const functions = {
    mint: has(/^mint|^_mint|minttokens/),
    pause: has(/^pause$|^unpause$|setpaused|^pausetrading/),
    blacklist: has(/blacklist|blocklist|denylist|setbot|addbot|blockaddress/),
    fees: has(/setfee|settax|updatefee|setbuyfee|setsellfee|setbuytax|setselltax|setmarketingfee/),
    ownership: has(/^owner$|renounceownership|transferownership/),
  };
  const proxy = !!(info?.proxy_type || sc?.proxy_type || (Array.isArray(info?.implementations) && info.implementations.length) || (Array.isArray(sc?.implementations) && sc.implementations.length));
  let owner: string | null = null;
  let renounced: boolean | null = null;
  if (verified && functions.ownership) {
    try {
      const methods: Json = await bs(`smart-contracts/${a}/methods-read`);
      const list: Json[] = Array.isArray(methods) ? methods : methods?.items ?? [];
      const m = list.find((x) => lc(x?.name) === "owner");
      const v = m?.outputs?.[0]?.value;
      if (typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v)) {
        owner = v.toLowerCase();
        renounced = BURN.has(owner);
      }
    } catch {
      /* owner read is best-effort */
    }
  }

  /* Creator */
  const creatorAddr = lc(info?.creator_address_hash) || null;
  const creationTx = info?.creation_transaction_hash ?? info?.creation_tx_hash ?? null;
  let creatorTx: number | null = null;
  let createdAt: string | null = null;
  const firstTransfer = transfersR.status === "fulfilled" && transfersR.value.complete ? transfersR.value.items[transfersR.value.items.length - 1] : null;
  if (firstTransfer) createdAt = firstTransfer.timestamp;
  if (creatorAddr) {
    try {
      const c: Json = await bs(`addresses/${creatorAddr}/counters`);
      creatorTx = num(c?.transactions_count);
    } catch {
      /* optional */
    }
  }

  /* Trading activity: last 24 h of transfers, bucketed by hour */
  const transfers: Json[] = transfersR.status === "fulfilled" ? transfersR.value.items : [];
  const buckets = Array.from({ length: 24 }, (_, i) => ({ t: new Date(Math.floor(now / 3600_000) * 3600_000 - (23 - i) * 3600_000).toISOString(), count: 0, volume: 0 }));
  let transfers24h = 0;
  for (const tr of transfers) {
    const age = now - Date.parse(tr.timestamp);
    if (age < 0 || age > 24 * 3600_000) continue;
    transfers24h++;
    const idx = 23 - Math.floor(age / 3600_000);
    if (buckets[idx]) {
      buckets[idx].count++;
      const amt = units(tr.total?.value ?? "0", tr.total?.decimals ?? token.decimals);
      buckets[idx].volume += token.priceUsd !== null ? amt * token.priceUsd : amt;
    }
  }

  /* Links between top holders, and 24 h buyers / sellers */
  const holderSet = new Set(holders.slice(0, 50).map((h) => h.address));
  const poolSet = new Set(pools.map((p) => p.address));
  const linkMap = new Map<string, { a: string; b: string; count: number }>();
  const buy = new Map<string, Json>();
  const sell = new Map<string, Json>();
  for (const tr of transfers) {
    const f = addrOf(tr.from), to = addrOf(tr.to);
    if (holderSet.has(f) && holderSet.has(to) && f !== to && !poolSet.has(f) && !poolSet.has(to)) {
      const key = f < to ? `${f}|${to}` : `${to}|${f}`;
      const l = linkMap.get(key) ?? { a: f < to ? f : to, b: f < to ? to : f, count: 0 };
      l.count++;
      linkMap.set(key, l);
    }
    if (now - Date.parse(tr.timestamp) > 24 * 3600_000) continue;
    const fromPool = poolSet.has(f) || entityOf(tr.from) === "dex";
    const toPool = poolSet.has(to) || entityOf(tr.to) === "dex";
    if (fromPool === toPool) continue;
    const who = fromPool ? tr.to : tr.from;
    const addr = addrOf(who);
    const m = fromPool ? buy : sell;
    const amt = units(tr.total?.value ?? "0", tr.total?.decimals ?? token.decimals);
    const cur = m.get(addr) ?? { address: addr, label: nameOf(who), amount: 0, trades: 0, last: tr.timestamp };
    cur.amount += amt;
    cur.trades++;
    if (tr.timestamp > cur.last) cur.last = tr.timestamp;
    m.set(addr, cur);
  }
  const rank = (m: Map<string, Json>) =>
    [...m.values()]
      .map((x) => ({ ...x, valueUsd: token.priceUsd === null ? null : x.amount * token.priceUsd }))
      .sort((x, y) => y.amount - x.amount)
      .slice(0, 8);

  /* Indicators */
  const L = (n: number): RiskLevel => LEVELS[Math.max(0, Math.min(3, n))];
  const indicators: TokenRiskReport["indicators"] = [];
  indicators.push({
    id: "concentration",
    label: "Holder concentration",
    level: top10Pct > 80 ? "critical" : top10Pct > 50 ? "high" : top10Pct > 30 ? "medium" : "low",
    value: `Top 10 wallets hold ${top10Pct.toFixed(1)}%`,
    detail: "Share of supply held by the ten largest wallets. Liquidity pools, other contracts and burn addresses are counted separately.",
    why: "A few holders can move the price sharply by selling.",
  });
  if (contractPct > 0.5)
    indicators.push({
      id: "contracts",
      label: "Held by contracts",
      level: contractPct > 60 ? "high" : contractPct > 30 ? "medium" : "low",
      value: `${contractPct.toFixed(1)}% in ${otherContracts.length} contract${otherContracts.length === 1 ? "" : "s"}`,
      detail: "Supply held by contracts that are not recognised DEX pools: often launchpad curves, liquidity locks or vesting contracts, but they can also be wallets controlled by the team.",
      why: "Check what these contracts are. A lock or vesting contract is reassuring; an unverified contract controlled by the deployer is not.",
    });
  if (token.holders !== null)
    indicators.push({
      id: "holders",
      label: "Holder count",
      level: token.holders < 100 ? "high" : token.holders < 1000 ? "medium" : "low",
      value: `${token.holders.toLocaleString("en-US")} holders`,
      detail: "Number of addresses with a non-zero balance.",
      why: "Thin holder bases are easier to manipulate and harder to exit.",
    });
  indicators.push({
    id: "verified",
    label: "Source code",
    level: verified ? "low" : "high",
    value: verified ? "Verified" : "Not verified",
    detail: verified ? "The contract's source is published on the explorer." : "The contract's source is not published, so its behaviour cannot be reviewed.",
    why: "Unverified contracts can hide transfer restrictions or owner privileges.",
  });
  indicators.push({
    id: "ownership",
    label: "Contract ownership",
    level: !verified ? "medium" : renounced ? "low" : owner ? (functions.mint || functions.blacklist ? "high" : "medium") : "low",
    value: !verified ? "Unknown" : renounced ? "Renounced" : owner ? "Owner active" : "No owner function",
    detail: !verified
      ? "Ownership could not be read because the source is not verified."
      : renounced
        ? "Owner is set to the zero address, so privileged functions can no longer be called."
        : owner
          ? "An owner address can still call privileged functions."
          : "No standard owner() function was found.",
    why: "Owners can change fees, pause trading or mint supply depending on the contract.",
  });
  const privileged = [functions.mint && "Mint", functions.pause && "Pause", functions.blacklist && "Blacklist", functions.fees && "Fee changes"].filter(Boolean) as string[];
  indicators.push({
    id: "permissions",
    label: "Privileged functions",
    level: !verified ? "medium" : renounced ? "low" : L(privileged.length),
    value: !verified ? "Unknown (unverified)" : privileged.join(", ") || "None found",
    detail: verified ? "Function names found in the verified ABI." : "Cannot be checked without verified source.",
    why: "These functions can change balances, fees or who is allowed to trade.",
  });
  indicators.push({
    id: "proxy",
    label: "Upgradeability",
    level: proxy ? "medium" : "low",
    value: proxy ? "Upgradeable proxy" : "Not a proxy",
    detail: proxy ? "The contract delegates to an implementation that can be replaced." : "No proxy pattern detected.",
    why: "Upgradeable logic can be changed after you buy.",
  });
  indicators.push({
    id: "liquidity",
    label: "Pool liquidity",
    level: poolPct < 1 ? "high" : poolPct < 5 ? "medium" : "low",
    value: pools.length ? `${poolPct.toFixed(1)}% of supply in ${pools.length} pool${pools.length === 1 ? "" : "s"}` : "No pool among top holders",
    detail: "Supply held by recognised DEX pool contracts among the top holders. Lock status is not verified.",
    why: "Little pooled liquidity means large price impact when selling.",
  });
  if (createdAt) {
    const days = (now - Date.parse(createdAt)) / 86400000;
    indicators.push({
      id: "age",
      label: "Token age",
      level: days < 3 ? "high" : days < 14 ? "medium" : "low",
      value: days < 1 ? "Under 1 day" : `${Math.floor(days)} days`,
      detail: "Time since the first recorded transfer.",
      why: "Most rug pulls happen in a token's first days.",
    });
  }
  const creatorHolding = creatorAddr ? holders.find((h) => h.address === creatorAddr) : undefined;
  if (creatorAddr)
    indicators.push({
      id: "creator",
      label: "Creator holdings",
      level: creatorHolding ? (creatorHolding.pct > 20 ? "high" : creatorHolding.pct > 5 ? "medium" : "low") : "low",
      value: creatorHolding ? `${creatorHolding.pct.toFixed(1)}% of supply` : "Not a top holder",
      detail: "Share of supply still held by the wallet that deployed the contract.",
      why: "A deployer holding a large share can dump on buyers.",
    });

  const score = scoreOf(indicators);
  return {
    token,
    score,
    level: levelFromScore(score),
    indicators,
    holders: holders.slice(0, 50),
    top10Pct,
    distribution,
    pools,
    contract: { verified, name: sc?.name ?? null, proxy, owner, renounced, functions },
    creator: { address: creatorAddr, txCount: creatorTx, createdAt, creationTx },
    transfers24h,
    trading: buckets,
    links: [...linkMap.values()],
    traders: { buyers: rank(buy), sellers: rank(sell), window: transfers.length },
  };
}

/* ------------------------------------------------------------------ */
/* Search                                                               */
/* ------------------------------------------------------------------ */

export interface SearchHit {
  kind: "address" | "token" | "contract" | "transaction" | "block";
  address: string;
  title: string;
  subtitle?: string;
}

export async function search(q: string): Promise<SearchHit[]> {
  const r: Json = await bs("search", { q });
  const items: Json[] = r?.items ?? [];
  return items
    .map((i): SearchHit | null => {
      const t = String(i.type ?? "");
      const address = lc(i.address_hash ?? i.address ?? "");
      if (t === "token") return { kind: "token", address, title: i.name ?? i.symbol ?? address, subtitle: i.symbol };
      if (t === "address" || t === "contract" || t === "ens_domain" || t === "label") return address ? { kind: t === "contract" ? "contract" : "address", address, title: i.name ?? address } : null;
      return null;
    })
    .filter((x): x is SearchHit => !!x)
    .slice(0, 8);
}
