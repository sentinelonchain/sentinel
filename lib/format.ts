import type { EntityType, RiskLevel } from "./types";

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export function formatUsd(value: number | null | undefined, opts: { compact?: boolean; sign?: boolean } = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const { compact = true, sign = false } = opts;
  const abs = Math.abs(value);
  let body: string;
  if (compact && abs >= 1e9) body = `$${(abs / 1e9).toFixed(2)}B`;
  else if (compact && abs >= 1e6) body = `$${(abs / 1e6).toFixed(2)}M`;
  else if (compact && abs >= 1e4) body = `$${(abs / 1e3).toFixed(1)}K`;
  else if (abs >= 1) body = `$${abs.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: abs < 100 ? 2 : 0 })}`;
  else body = `$${abs.toPrecision(3)}`;
  const prefix = value < 0 ? "−" : sign && value > 0 ? "+" : "";
  return prefix + body;
}

export function formatNumber(value: number, compact = true) {
  const abs = Math.abs(value);
  if (compact && abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (compact && abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (compact && abs >= 1e4) return `${(value / 1e3).toFixed(1)}K`;
  return value.toLocaleString("en-US", { maximumFractionDigits: abs < 10 ? 4 : 2 });
}

export function formatPct(value: number, sign = true) {
  const s = sign && value > 0 ? "+" : value < 0 ? "−" : "";
  return `${s}${Math.abs(value).toFixed(2)}%`;
}

export function shortAddr(address: string, lead = 6, tail = 4) {
  if (!address || address.length <= lead + tail + 1) return address;
  return `${address.slice(0, lead)}…${address.slice(-tail)}`;
}

export function timeAgo(iso: string, now = Date.now()) {
  const diff = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)}d ago`;
  if (diff < 86400 * 365) return `${Math.floor(diff / (86400 * 30))}mo ago`;
  return `${(diff / (86400 * 365)).toFixed(1)}y ago`;
}

export function formatDate(iso: string, withTime = false) {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit", timeZone: "UTC" });
  if (!withTime) return date;
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
  return `${date}, ${time} UTC`;
}

export function walletAge(iso: string, now = Date.now()) {
  const days = Math.floor((now - Date.parse(iso)) / 86400000);
  if (days < 1) return "< 1 day";
  if (days < 60) return `${days} days`;
  if (days < 730) return `${Math.floor(days / 30)} months`;
  return `${(days / 365).toFixed(1)} years`;
}

export const ENTITY_LABEL: Record<EntityType, string> = {
  exchange: "Exchange",
  contract: "Contract",
  dex: "DEX / pool",
  bridge: "Bridge",
  token: "Token contract",
  wallet: "Wallet",
  unknown: "Unlabeled",
};

export const RISK_LABEL: Record<RiskLevel, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const RISK_TONE: Record<RiskLevel, "success" | "warning" | "danger" | "neutral"> = {
  low: "success",
  medium: "warning",
  high: "danger",
  critical: "danger",
};

export const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

export function classifyQuery(raw: string): { kind: "address" | "invalid"; value: string } {
  const value = raw.trim();
  if (ADDRESS_RE.test(value)) return { kind: "address", value: value.toLowerCase() };
  return { kind: "invalid", value };
}

export function formatAmount(n: number) {
  const abs = Math.abs(n);
  if (abs === 0) return "0";
  if (abs < 0.0001) return n.toExponential(2);
  if (abs < 1) return n.toLocaleString("en-US", { maximumSignificantDigits: 4 });
  return formatNumber(n);
}
