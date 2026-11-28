"use client";

/* Alerts derived from live activity of the wallets on the visitor's watchlists. */
import { useEffect, useMemo, useState } from "react";
import { bs } from "./chain/api";
import { getStats, movementFromTokenTransfer, movementFromTx } from "./chain/intel";
import { DEFAULT_WATCHLISTS, useStored } from "./store";
import type { Movement, RiskLevel, Watchlist } from "./types";

export interface WatchAlert {
  id: string;
  severity: RiskLevel;
  title: string;
  detail: string;
  wallet: { address: string; label?: string };
  move: Movement;
}

export const DEFAULT_MIN_USD = 10_000;

function describe(m: Movement, watched: string): { title: string; severity: RiskLevel } {
  const out = m.from.address === watched;
  const usd = m.valueUsd ?? 0;
  const severity: RiskLevel = usd >= 1_000_000 ? "high" : usd >= 100_000 ? "medium" : "low";
  if (m.type === "exchange_in" && out) return { title: "Deposited to an exchange", severity: usd >= 100_000 ? "high" : "medium" };
  if (m.type === "exchange_out" && !out) return { title: "Withdrew from an exchange", severity };
  if (m.type === "buy") return { title: `Bought ${m.symbol}`, severity };
  if (m.type === "sell") return { title: `Sold ${m.symbol}`, severity };
  if (m.type === "liquidity_remove") return { title: "Removed liquidity", severity: "high" };
  return { title: out ? `Sent ${m.symbol}` : `Received ${m.symbol}`, severity };
}

/** Polls watched wallets and returns movements at or above the alert threshold. */
export function useWatchAlerts(pollMs = 60_000) {
  const [lists] = useStored<Watchlist[]>("sentinel:watchlists", DEFAULT_WATCHLISTS);
  const [minUsd] = useStored<number>("sentinel:alert-min-usd", DEFAULT_MIN_USD);
  const wallets = useMemo(() => {
    const seen = new Map<string, { address: string; label?: string }>();
    lists.forEach((l) => l.wallets.forEach((w) => !seen.has(w.address) && seen.set(w.address, { address: w.address, label: w.label })));
    return [...seen.values()].slice(0, 12);
  }, [lists]);
  const key = wallets.map((w) => w.address).join(",");
  const [state, setState] = useState<{ status: "idle" | "loading" | "ready" | "error"; alerts: WatchAlert[]; checkedAt: string | null; error?: string }>({ status: "idle", alerts: [], checkedAt: null });

  useEffect(() => {
    if (!wallets.length) {
      setState({ status: "ready", alerts: [], checkedAt: new Date().toISOString() });
      return;
    }
    let cancelled = false;
    const run = async () => {
      setState((s) => ({ ...s, status: s.alerts.length ? s.status : "loading" }));
      try {
        const stats = await getStats().catch(() => null);
        const eth = stats?.ethPriceUsd ?? null;
        const results = await Promise.allSettled(
          wallets.map(async (w) => {
            const [txs, tts] = await Promise.all([
              bs(`addresses/${w.address}/transactions`).catch(() => ({ items: [] })),
              bs(`addresses/${w.address}/token-transfers`, { type: "ERC-20" }).catch(() => ({ items: [] })),
            ]);
            const moves: Movement[] = [];
            for (const t of txs?.items ?? []) { const m = movementFromTx(t, eth); if (m) moves.push(m); }
            for (const t of tts?.items ?? []) { const m = movementFromTokenTransfer(t); if (m) moves.push(m); }
            return moves
              .filter((m) => (m.valueUsd ?? 0) >= minUsd && Date.now() - Date.parse(m.time) < 7 * 86400_000)
              .map((m): WatchAlert => {
                const d = describe(m, w.address);
                return { id: `${w.address}:${m.id}`, severity: d.severity, title: d.title, detail: `${m.amount.toLocaleString("en-US", { maximumSignificantDigits: 5 })} ${m.symbol}`, wallet: w, move: m };
              });
          }),
        );
        if (cancelled) return;
        const alerts = results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).sort((a, b) => b.move.time.localeCompare(a.move.time));
        const allFailed = results.every((r) => r.status === "rejected");
        setState({ status: allFailed ? "error" : "ready", alerts, checkedAt: new Date().toISOString(), error: allFailed ? "Could not reach the explorer." : undefined });
      } catch (e) {
        if (!cancelled) setState((s) => ({ ...s, status: "error", error: e instanceof Error ? e.message : "Failed to load alerts." }));
      }
    };
    run();
    const id = setInterval(run, pollMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, minUsd, pollMs]);

  return { ...state, wallets, minUsd };
}
