"use client";

import { Bell, ChevronDown, Coins, LayoutGrid, ScanSearch, Search, Share2, ShieldAlert, Star, Waves } from "lucide-react";
import { TokenMark, TxTypeBadge, Value, WalletCell } from "@/components/app/cells";
import { LogoMark } from "@/components/brand/logo";
import { AreaChart } from "@/components/charts/charts";
import { Badge } from "@/components/ui/primitives";
import { Skeleton } from "@/components/ui/states";
import { formatNumber, formatUsd, timeAgo } from "@/lib/format";
import { getActivity, getMovements, getStats, getTokens } from "@/lib/chain/intel";
import { useAsync, usePolling } from "@/lib/use-async";

const NAV = [
  [LayoutGrid, "Overview"],
  [ScanSearch, "Wallet Tracker"],
  [Waves, "Whale Activity"],
  [Share2, "Wallet Connections"],
  [Coins, "Token Intelligence"],
  [ShieldAlert, "Risk Analysis"],
  [Bell, "Alerts"],
  [Star, "Watchlists"],
] as const;

/** A faithful, static rendering of the dashboard for the landing page. */
export function ProductPreview() {
  const stats = usePolling(getStats, 30_000);
  const activity = useAsync(getActivity, []);
  const moves = usePolling(() => getMovements(1), 20_000);
  const tokens = useAsync(() => getTokens(), []);
  const series = (activity.data ?? []).slice(-30);
  const whales = (moves.data?.items ?? []).filter((m) => m.valueUsd !== null).sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0)).slice(0, 6);
  const s = stats.data;
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-bg shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)]">
      <div className="flex h-9 items-center gap-2 border-b border-line bg-bg-2 px-4">
        <span className="size-2 rounded-full bg-line" />
        <span className="size-2 rounded-full bg-line" />
        <span className="size-2 rounded-full bg-line" />
        <span className="mx-auto font-mono text-2xs text-subtle">app.sentinel · Overview</span>
        <Badge tone="success" dot>Live</Badge>
      </div>
      <div inert className="flex select-none">
        <aside className="hidden w-48 shrink-0 border-r border-line p-3 md:block">
          <div className="mb-4 flex items-center gap-2 px-2 pt-1">
            <LogoMark className="size-4" />
            <span className="font-display text-[11px] font-medium tracking-[0.32em]">SENTINEL</span>
          </div>
          {NAV.map(([Icon, label], i) => (
            <div key={label} className={`flex h-7 items-center gap-2 rounded px-2 text-xs ${i === 0 ? "bg-raised text-fg" : "text-muted"}`}>
              <Icon className="size-3.5" strokeWidth={1.75} />
              {label}
            </div>
          ))}
        </aside>
        <div className="min-w-0 flex-1">
          <div className="flex h-11 items-center gap-3 border-b border-line px-4">
            <div className="flex h-7 w-64 max-w-[50%] items-center gap-2 rounded border border-line bg-bg-2 px-2.5 text-xs text-subtle">
              <Search className="size-3.5" /> Search address, token or contract
            </div>
            <div className="ml-auto flex h-7 items-center gap-1.5 rounded border border-line bg-bg-2 px-2.5 text-xs text-fg">
              <span className="size-1.5 rounded-full bg-success" /> Robinhood Chain
            </div>
          </div>
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line lg:grid-cols-4">
              {[
                ["Total transactions", s?.totalTransactions != null ? formatNumber(s.totalTransactions) : null],
                ["Transactions today", s?.transactionsToday != null ? formatNumber(s.transactionsToday, false) : null],
                ["Addresses", s?.totalAddresses != null ? formatNumber(s.totalAddresses) : null],
                ["ETH price", s?.ethPriceUsd != null ? formatUsd(s.ethPriceUsd, { compact: false }) : null],
              ].map(([k, v]) => (
                <div key={k} className="bg-card p-3">
                  <p className="text-2xs text-muted">{k}</p>
                  {v ? <p className="tabular mt-1.5 text-lg font-semibold tracking-tight">{v}</p> : <Skeleton className="mt-2 h-5 w-20" />}
                </div>
              ))}
            </div>
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="rounded-md border border-line bg-card">
                <div className="flex items-center justify-between border-b border-line px-3 py-2">
                  <p className="text-xs font-medium">Network activity</p>
                  <span className="rounded border border-line px-1.5 font-mono text-2xs text-muted">30D</span>
                </div>
                <div className="px-2 pt-2">
                  {series.length > 1 ? (
                    <AreaChart
                      data={series}
                      series={[{ key: "tx", label: "Transactions", color: "var(--color-accent)", fill: true }]}
                      formatY={(v) => formatNumber(v)}
                      formatX={(t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
                      height={170}
                    />
                  ) : (
                    <Skeleton className="mb-2 h-[162px] w-full" />
                  )}
                </div>
              </div>
              <div className="hidden rounded-md border border-line bg-card lg:block">
                <p className="border-b border-line px-3 py-2 text-xs font-medium">Top tokens</p>
                {(tokens.data?.items ?? []).slice(0, 4).map((t) => (
                  <div key={t.address} className="flex items-center gap-2 border-b border-line-soft px-3 py-2 last:border-0">
                    <TokenMark symbol={t.symbol} icon={t.iconUrl} size={16} />
                    <p className="min-w-0 flex-1 truncate text-xs">{t.name}</p>
                    <p className="font-mono text-2xs text-subtle">{t.holders != null ? `${formatNumber(t.holders)} holders` : ""}</p>
                  </div>
                ))}
                {!tokens.data && <div className="space-y-2 p-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-4 w-full" />)}</div>}
              </div>
            </div>
            <div className="hidden overflow-hidden rounded-md border border-line bg-card sm:block">
              <p className="border-b border-line px-3 py-2 text-xs font-medium">Largest recent movements</p>
              {!moves.data && <div className="space-y-2 p-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-5 w-full" />)}</div>}
              <table className="w-full text-xs">
                <tbody>
                  {whales.map((w) => (
                    <tr key={w.id} className="border-b border-line-soft last:border-0">
                      <td className="h-9 px-3 font-mono text-2xs text-muted">{timeAgo(w.time)}</td>
                      <td className="px-3"><TxTypeBadge type={w.type} /></td>
                      <td className="px-3"><span className="flex items-center gap-1.5"><TokenMark symbol={w.symbol} size={16} />{w.symbol}</span></td>
                      <td className="tabular px-3 text-right font-medium"><Value usd={w.valueUsd} /></td>
                      <td className="hidden px-3 lg:table-cell"><WalletCell wallet={w.from} link={false} /></td>
                      <td className="hidden px-3 md:table-cell"><WalletCell wallet={w.to} link={false} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
