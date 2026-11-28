/* Domain types used by the UI. Everything here is derived from live Robinhood Chain data. */

export type EntityType = "exchange" | "contract" | "dex" | "bridge" | "token" | "wallet" | "unknown";
export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface WalletRef {
  address: string;
  label?: string;
  entity: EntityType;
}

/* ---------- Chain overview ---------- */

export interface ChainStats {
  totalAddresses: number | null;
  totalTransactions: number | null;
  totalBlocks: number | null;
  transactionsToday: number | null;
  averageBlockTimeMs: number | null;
  gasPriceGwei: number | null;
  ethPriceUsd: number | null;
  utilizationPct: number | null;
}

export interface ActivityPoint {
  t: string;
  tx: number;
}

/* ---------- Movements (whale feed) ---------- */

export type MoveType = "buy" | "sell" | "transfer" | "liquidity_add" | "liquidity_remove" | "exchange_in" | "exchange_out" | "mint" | "burn";

export interface Movement {
  id: string;
  hash: string;
  time: string;
  type: MoveType;
  symbol: string;
  tokenAddress: string | null; // null = native ETH
  amount: number;
  valueUsd: number | null; // null when the token has no price
  from: WalletRef;
  to: WalletRef;
  method: string | null;
}

/* ---------- Wallet ---------- */

export interface Holding {
  symbol: string;
  name: string;
  tokenAddress: string | null;
  amount: number;
  priceUsd: number | null;
  valueUsd: number | null;
}

export interface WalletTx {
  hash: string;
  time: string;
  direction: "in" | "out" | "self";
  kind: "native" | "token" | "call";
  symbol: string;
  amount: number;
  valueUsd: number | null;
  counterparty: WalletRef;
  method: string | null;
  status: "ok" | "error";
}

export interface Acquisition {
  symbol: string;
  tokenAddress: string;
  firstSeen: string;
  via: "swap" | "transfer" | "mint";
  amount: number;
  source: WalletRef;
}

export interface Interaction {
  address: string;
  name: string;
  count: number;
  last: string;
  entity: EntityType;
}

export interface RelatedWallet extends WalletRef {
  relation: string;
  txCount: number;
  volumeUsd: number;
}

export interface RiskIndicator {
  id: string;
  label: string;
  level: RiskLevel;
  value: string;
  detail: string;
}

export interface WalletProfile {
  address: string;
  label?: string;
  entity: EntityType;
  isContract: boolean;
  balanceEth: number;
  portfolioUsd: number;
  pricedShare: number; // share of holdings that have a price
  txCount: number | null;
  transferCount: number | null;
  firstSeen: string | null;
  firstSeenComplete: boolean; // false when history was only partly scanned
  lastActive: string | null;
  funding: (WalletRef & { amount: number; symbol: string; time: string; hash: string }) | null;
  holdings: Holding[];
  transactions: WalletTx[];
  acquisitions: Acquisition[];
  interactions: Interaction[];
  related: RelatedWallet[];
  risk: { score: number; level: RiskLevel; indicators: RiskIndicator[] };
  scanned: number; // transactions + transfers analysed
}

/* ---------- Relationship graph ---------- */

export type NodeKind = "target" | "funder" | "receiver" | "exchange" | "contract" | "cluster" | "shared";
export type EdgeKind = "funding" | "transfer" | "token" | "contract" | "shared";

export interface GraphNode {
  id: string;
  address: string;
  label?: string;
  kind: NodeKind;
  x: number;
  y: number;
  valueUsd: number;
  txCount: number;
  firstSeen: string;
  risk: RiskLevel;
  note?: string;
  clusterId?: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  valueUsd: number;
  txCount: number;
  symbol?: string;
}

export interface GraphCluster {
  id: string;
  label: string;
  confidence: number;
  reason: string;
}

export interface RelationshipGraph {
  root: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters: GraphCluster[];
}

/* ---------- Tokens ---------- */

export interface TokenSummary {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  priceUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  holders: number | null;
  totalSupply: number | null;
  iconUrl: string | null;
}

export interface TokenRiskReport {
  token: TokenSummary;
  score: number;
  level: RiskLevel;
  indicators: (RiskIndicator & { why: string })[];
  holders: { address: string; label?: string; pct: number; entity: EntityType; isContract: boolean }[];
  top10Pct: number;
  distribution: { bucket: string; pct: number }[];
  pools: { address: string; label: string; pct: number }[];
  contract: {
    verified: boolean;
    name: string | null;
    proxy: boolean;
    owner: string | null;
    renounced: boolean | null;
    functions: { mint: boolean; pause: boolean; blacklist: boolean; fees: boolean; ownership: boolean };
  };
  creator: {
    address: string | null;
    txCount: number | null;
    createdAt: string | null;
    creationTx: string | null;
  };
  transfers24h: number;
  trading: { t: string; count: number; volume: number }[];
  /** Transfers of this token between top holders, within the scanned transfers. */
  links: { a: string; b: string; count: number }[];
  /** Pool-based buys and sells in the last 24 h, per wallet. */
  traders: { buyers: Trader[]; sellers: Trader[]; window: number };
}

export interface Trader {
  address: string;
  label?: string;
  amount: number;
  valueUsd: number | null;
  trades: number;
  last: string;
}

/* ---------- Workspace (stored in the browser) ---------- */

export interface WatchedWallet {
  address: string;
  label?: string;
  note?: string;
  addedAt: string;
}

export interface Watchlist {
  id: string;
  name: string;
  wallets: WatchedWallet[];
}
