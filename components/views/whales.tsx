"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play, RotateCcw } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app/app-shell";
import { TokenMark, TX_TYPE, TxLink, TxTypeBadge, Value, WalletCell } from "@/components/app/cells";
import { DataTable } from "@/components/ui/data";
import { Badge, Button, InfoTip, Panel, Segmented, Select, SourceBadge } from "@/components/ui/primitives";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/states";
import { getMovements } from "@/lib/chain/intel";
import { formatAmount, formatDate, formatUsd, timeAgo } from "@/lib/format";
import type { Movement } from "@/lib/types";

type Side = "all" | "buy" | "sell" | "transfer" | "liquidity" | "exchange";
const POLL_MS = 15_000;

export function WhalesView() {
  const router = useRouter();
  const [live, setLive] = useState(true);
  const [feed, setFeed] = useState<Movement[] | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [error, setError] = useState<Error | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const known = useRef(new Set<string>());

  const [minValue, setMinValue] = useState("1000");
  const [side, setSide] = useState<Side>("all");
  const [token, setToken] = useState("all");
  const [priced, setPriced] = useState<"priced" | "all">("priced");

  const load = async (first: boolean) => {
    try {
      const { items } = await getMovements(first ? 4 : 2);
      const incoming = items.filter((m) => !known.current.has(m.id));
      incoming.forEach((m) => known.current.add(m.id));
      setFeed((prev) => {
        const merged = new Map<string, Movement>();
        for (const m of [...items, ...(prev ?? [])]) merged.set(m.id, m);
        return [...merged.values()].sort((a, b) => b.time.localeCompare(a.time)).slice(0, 600);
      });
      if (!first) setFresh(new Set(incoming.map((m) => m.id)));
      setError(null);
      setUpdatedAt(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    }
  };

  useEffect(() => {
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load(false);
    }, POLL_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);

  const tokens = useMemo(() => Array.from(new Set((feed ?? []).map((w) => w.symbol))).sort(), [feed]);

  const filtered = useMemo(
    () =>
      (feed ?? []).filter((w) => {
        if (priced === "priced" && w.valueUsd === null) return false;
        if (w.valueUsd !== null && w.valueUsd < Number(minValue)) return false;
        if (token !== "all" && w.symbol !== token) return false;
        if (side === "buy") return w.type === "buy";
        if (side === "sell") return w.type === "sell";
        if (side === "transfer") return w.type === "transfer" || w.type === "mint" || w.type === "burn";
        if (side === "liquidity") return w.type === "liquidity_add" || w.type === "liquidity_remove";
        if (side === "exchange") return w.type === "exchange_in" || w.type === "exchange_out";
        return true;
      }),
    [feed, minValue, token, side, priced],
  );

  const summary = useMemo(() => {
    const sum = (f: (w: Movement) => boolean) => filtered.filter(f).reduce((s, w) => s + (w.valueUsd ?? 0), 0);
    return {
      volume: sum(() => true),
      buys: sum((w) => w.type === "buy"),
      sells: sum((w) => w.type === "sell"),
      netExchange: sum((w) => w.type === "exchange_out") - sum((w) => w.type === "exchange_in"),
      oldest: filtered.length ? filtered[filtered.length - 1].time : null,
    };
  }, [filtered]);

  const reset = () => {
    setMinValue("1000");
    setSide("all");
    setToken("all");
    setPriced("priced");
  };
  const isDefault = minValue === "1000" && side === "all" && token === "all" && priced === "priced";

  return (
    <>
      <PageHeader
        title="Whale Activity"
        description="Large transfers, swaps, liquidity moves and exchange flows on Robinhood Chain, as they happen."
        meta={
          <>
            <SourceBadge />
            <Badge tone={live ? "accent" : "neutral"} dot>
              {live ? `Streaming · every ${POLL_MS / 1000}s` : "Paused"}
            </Badge>
            {updatedAt && <span className="text-2xs text-subtle">Updated {timeAgo(new Date(updatedAt).toISOString(), now)}</span>}
          </>
        }
        actions={
          <Button size="sm" onClick={() => setLive((l) => !l)} aria-pressed={live}>
            {live ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {live ? "Pause" : "Resume"}
          </Button>
        }
      />
      <PageBody>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
          {[
            { k: "Volume in view", v: formatUsd(summary.volume), s: `${filtered.length} movements${summary.oldest ? ` since ${timeAgo(summary.oldest, now)}` : ""}` },
            { k: "Buys / sells", v: `${formatUsd(summary.buys)} / ${formatUsd(summary.sells)}`, s: summary.buys + summary.sells ? `${((summary.buys / (summary.buys + summary.sells)) * 100).toFixed(0)}% buy-side` : "No swaps in view", tip: "Token transfers out of (buys) or into (sells) recognised DEX pools." },
            { k: "Exchange net flow", v: <span className={summary.netExchange >= 0 ? "text-success" : "text-danger"}>{formatUsd(summary.netExchange, { sign: true })}</span>, s: summary.netExchange >= 0 ? "Net withdrawals" : "Net deposits", tip: "Withdrawals minus deposits for addresses labelled as exchanges. Net deposits can precede selling." },
            { k: "Unpriced movements", v: String((feed ?? []).filter((m) => m.valueUsd === null).length), s: "Tokens without a market price", tip: "Many new tokens have no price on the explorer yet. Switch the filter to include them." },
          ].map((c) => (
            <div key={c.k} className="bg-card p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted">{c.k} {c.tip && <InfoTip content={c.tip} />}</p>
              <p className="tabular mt-2 text-lg font-semibold tracking-tight">{feed ? c.v : "—"}</p>
              <p className="mt-0.5 text-2xs text-subtle">{c.s}</p>
            </div>
          ))}
        </div>

        <Panel>
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
            <Segmented<Side>
              label="Movement type"
              value={side}
              onChange={setSide}
              options={[
                { value: "all", label: "All" },
                { value: "buy", label: "Buys" },
                { value: "sell", label: "Sells" },
                { value: "transfer", label: "Transfers" },
                { value: "liquidity", label: "Liquidity" },
                { value: "exchange", label: "Exchange flows" },
              ]}
            />
            <Select label="Minimum value" value={minValue} onChange={setMinValue} className="w-32" options={[{ value: "0", label: "Any value" }, { value: "1000", label: "≥ $1K" }, { value: "10000", label: "≥ $10K" }, { value: "100000", label: "≥ $100K" }, { value: "1000000", label: "≥ $1M" }]} />
            <Select label="Token" value={token} onChange={setToken} className="w-32" options={[{ value: "all", label: "All tokens" }, ...tokens.map((t) => ({ value: t, label: t }))]} />
            <Segmented<"priced" | "all"> label="Pricing" value={priced} onChange={setPriced} options={[{ value: "priced", label: "Priced only" }, { value: "all", label: "Include unpriced" }]} />
            {!isDefault && (
              <Button size="sm" variant="ghost" onClick={reset}>
                <RotateCcw className="size-3.5" /> Reset
              </Button>
            )}
          </div>

          {error && !feed ? (
            <ErrorState error={error} onRetry={() => load(true)} />
          ) : !feed ? (
            <LoadingRows rows={10} />
          ) : (
            <>
              {error && <p className="border-b border-line bg-danger/[0.05] px-4 py-2 text-xs text-danger">Last refresh failed: {error.message} Showing the latest data received.</p>}
              <DataTable<Movement>
                caption="Whale movements"
                rows={filtered}
                rowKey={(r) => r.id}
                initialSort={{ key: "time", dir: "desc" }}
                maxRows={150}
                onRowClick={(r) => router.push(`/app/wallet?q=${r.from.entity === "dex" || r.from.entity === "exchange" ? r.to.address : r.from.address}`)}
                rowClassName={(r) => (fresh.has(r.id) ? "row-enter" : undefined)}
                empty={
                  <EmptyState
                    title="No movements match these filters"
                    description="Lower the minimum value, include unpriced tokens, or clear the token filter. New activity appears automatically."
                    action={<Button size="sm" onClick={reset}><RotateCcw className="size-3.5" /> Reset filters</Button>}
                  />
                }
                columns={[
                  { key: "time", header: "Time", sortValue: (r) => r.time, render: (r) => <span className="flex flex-col leading-tight"><span className="text-[13px]">{timeAgo(r.time, now)}</span><span className="font-mono text-2xs text-subtle">{formatDate(r.time, true).split(", ").pop()}</span></span> },
                  { key: "type", header: "Type", sortValue: (r) => TX_TYPE[r.type].label, render: (r) => <TxTypeBadge type={r.type} /> },
                  { key: "asset", header: "Amount", sortValue: (r) => r.symbol, render: (r) => <span className="flex items-center gap-2"><TokenMark symbol={r.symbol} size={18} /><span className="tabular">{formatAmount(r.amount)}</span> <span className="text-muted">{r.symbol}</span></span> },
                  { key: "value", header: "Value", align: "right", sortValue: (r) => r.valueUsd ?? -1, render: (r) => <Value usd={r.valueUsd} className={(r.valueUsd ?? 0) >= 1e6 ? "font-semibold" : "font-medium"} /> },
                  { key: "from", header: "From", render: (r) => <WalletCell wallet={r.from} />, hideBelow: "md" },
                  { key: "to", header: "To", render: (r) => <WalletCell wallet={r.to} />, hideBelow: "md" },
                  { key: "method", header: "Method", render: (r) => <span className="max-w-28 truncate font-mono text-2xs text-muted">{r.method ?? "—"}</span>, hideBelow: "lg" },
                  { key: "hash", header: "Tx", render: (r) => <TxLink hash={r.hash} />, hideBelow: "sm" },
                ]}
              />
            </>
          )}
        </Panel>
      </PageBody>
    </>
  );
}
