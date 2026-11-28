"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowUpRight, FileSearch } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app/app-shell";
import { EntityBadge, TokenMark, TxLink, TxTypeBadge, Value, WalletCell } from "@/components/app/cells";
import { AreaChart } from "@/components/charts/charts";
import { DataTable } from "@/components/ui/data";
import { ButtonLink, Dot, InfoTip, Panel, Segmented, SourceBadge } from "@/components/ui/primitives";
import { EmptyState, ErrorState, LoadingRows, Skeleton } from "@/components/ui/states";
import { getActivity, getMovements, getStats, getTokens } from "@/lib/chain/intel";
import { formatNumber, formatUsd, RISK_TONE, shortAddr, timeAgo } from "@/lib/format";
import { useStored, type RecentItem } from "@/lib/store";
import { useWatchAlerts } from "@/lib/alerts";
import { useAsync, usePolling } from "@/lib/use-async";
import type { Movement, TokenSummary } from "@/lib/types";

export function OverviewView() {
  const stats = usePolling(getStats, 30_000);
  const s = stats.data;
  const cards = [
    { label: "Total transactions", value: s?.totalTransactions, fmt: (v: number) => formatNumber(v), tip: "All transactions recorded on Robinhood Chain since genesis." },
    { label: "Transactions today", value: s?.transactionsToday, fmt: (v: number) => formatNumber(v, false), tip: "Transactions since 00:00 UTC, as reported by the explorer." },
    { label: "Addresses", value: s?.totalAddresses, fmt: (v: number) => formatNumber(v), tip: "Distinct addresses that have appeared on chain." },
    { label: "Average block time", value: s?.averageBlockTimeMs, fmt: (v: number) => (v < 1000 ? `${Math.round(v)} ms` : `${(v / 1000).toFixed(1)} s`), tip: "Mean time between recent blocks." },
  ];

  return (
    <>
      <PageHeader
        title="Overview"
        description="Live signal summary for Robinhood Chain"
        meta={<SourceBadge />}
        actions={
          <>
            <ButtonLink href="/app/whales" size="sm">Whale activity</ButtonLink>
            <ButtonLink href="/app/wallet" size="sm" variant="primary">
              <FileSearch className="size-3.5" /> Investigate wallet
            </ButtonLink>
          </>
        }
      />
      <PageBody>
        {stats.status === "error" && !s ? (
          <Panel><ErrorState title="Couldn't load chain statistics" error={stats.error} onRetry={stats.reload} /></Panel>
        ) : (
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line xl:grid-cols-4">
            {cards.map((c) => (
              <div key={c.label} className="bg-card p-4 sm:p-5">
                <p className="flex items-center gap-1.5 text-xs text-muted">{c.label} <InfoTip content={c.tip} /></p>
                {s ? (
                  <p className="tabular mt-2.5 text-2xl font-semibold tracking-tight text-fg">{c.value === null || c.value === undefined ? "—" : c.fmt(c.value)}</p>
                ) : (
                  <Skeleton className="mt-3.5 h-6 w-24" />
                )}
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <ActivityPanel ethPrice={s?.ethPriceUsd ?? null} gas={s?.gasPriceGwei ?? null} />
          <AlertsPanel />
        </div>

        <MovementsPanel />

        <div className="grid gap-5 xl:grid-cols-2">
          <TopTokensPanel />
          <RecentPanel />
        </div>
      </PageBody>
    </>
  );
}

function ActivityPanel({ ethPrice, gas }: { ethPrice: number | null; gas: number | null }) {
  const [range, setRange] = useState<"7d" | "30d">("30d");
  const res = useAsync(getActivity, []);
  const data = useMemo(() => (res.data ?? []).slice(range === "7d" ? -7 : -30), [res.data, range]);
  return (
    <Panel
      title={<>Network activity <InfoTip content="Daily transaction count on Robinhood Chain, from the explorer's statistics service." /></>}
      description={
        <span className="flex flex-wrap gap-x-4">
          <span>Daily transactions</span>
          {ethPrice !== null && <span>ETH {formatUsd(ethPrice, { compact: false })}</span>}
          {gas !== null && <span>Gas {gas < 0.01 ? gas.toExponential(1) : gas.toFixed(3)} gwei</span>}
        </span>
      }
      actions={<Segmented label="Range" value={range} onChange={setRange} options={[{ value: "7d", label: "7D" }, { value: "30d", label: "30D" }]} />}
    >
      <div className="px-2 pt-4 pb-2 sm:px-4">
        {res.status === "error" ? (
          <ErrorState error={res.error} onRetry={res.reload} />
        ) : !res.data ? (
          <Skeleton className="h-[330px] w-full" />
        ) : data.length < 2 ? (
          <EmptyState title="Not enough history yet" description="The explorer has not published daily statistics for this range." />
        ) : (
          <AreaChart
            data={data}
            series={[{ key: "tx", label: "Transactions", color: "var(--color-accent)", fill: true }]}
            formatY={(v) => formatNumber(v)}
            formatX={(t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
            height={330}
          />
        )}
      </div>
    </Panel>
  );
}

function AlertsPanel() {
  const { alerts, wallets, status } = useWatchAlerts();
  return (
    <Panel title="Watchlist alerts" description="Large moves by wallets you watch" actions={<Link href="/app/alerts" className="text-xs text-muted hover:text-fg">View all</Link>}>
      {wallets.length === 0 ? (
        <EmptyState title="No wallets watched yet" description="Open any wallet and press Watch. Its large movements will appear here." action={<ButtonLink href="/app/wallet" size="sm">Find a wallet</ButtonLink>} />
      ) : status === "loading" ? (
        <LoadingRows rows={5} />
      ) : alerts.length === 0 ? (
        <EmptyState title="All quiet" description={`No movements above the alert threshold from your ${wallets.length} watched wallet${wallets.length === 1 ? "" : "s"} in the last 7 days.`} />
      ) : (
        <ul className="divide-y divide-line-soft">
          {alerts.slice(0, 6).map((a) => (
            <li key={a.id}>
              <Link href={`/app/wallet?q=${a.wallet.address}`} className="flex gap-3 px-4 py-3 transition-colors hover:bg-raised/60">
                <Dot tone={RISK_TONE[a.severity]} className="mt-1.5" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-3">
                    <span className="truncate text-[13px] text-fg">{a.title}</span>
                    <span className="shrink-0 font-mono text-2xs text-subtle">{timeAgo(a.move.time)}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">{a.wallet.label ?? shortAddr(a.wallet.address)} · {a.detail} · {formatUsd(a.move.valueUsd)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function MovementsPanel() {
  const router = useRouter();
  const res = usePolling(() => getMovements(2), 20_000);
  const rows = useMemo(() => {
    const items = res.data?.items ?? [];
    const priced = items.filter((m) => m.valueUsd !== null).sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0));
    return (priced.length >= 5 ? priced : items).slice(0, 8);
  }, [res.data]);
  return (
    <Panel
      title="Largest recent movements"
      description="Biggest priced transfers among the latest on-chain activity"
      actions={<Link href="/app/whales" className="inline-flex items-center gap-1 text-xs text-muted hover:text-fg">Whale tracker <ArrowUpRight className="size-3" /></Link>}
    >
      {res.status === "error" && !res.data ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : !res.data ? (
        <LoadingRows rows={6} />
      ) : (
        <DataTable<Movement>
          caption="Largest recent movements"
          rows={rows}
          dense
          rowKey={(r) => r.id}
          onRowClick={(r) => router.push(`/app/wallet?q=${r.from.entity === "dex" || r.from.entity === "exchange" ? r.to.address : r.from.address}`)}
          empty={<EmptyState title="No recent transfers" description="The explorer returned no recent value transfers." />}
          columns={[
            { key: "time", header: "Time", sortValue: (r) => r.time, render: (r) => <span className="font-mono text-xs text-muted">{timeAgo(r.time)}</span> },
            { key: "type", header: "Type", render: (r) => <TxTypeBadge type={r.type} /> },
            { key: "token", header: "Asset", render: (r) => <span className="flex items-center gap-2"><TokenMark symbol={r.symbol} size={18} />{r.symbol}</span> },
            { key: "value", header: "Value", align: "right", sortValue: (r) => r.valueUsd ?? -1, render: (r) => <Value usd={r.valueUsd} amount={r.amount} symbol={r.symbol} className="font-medium" /> },
            { key: "from", header: "From", render: (r) => <WalletCell wallet={r.from} />, hideBelow: "md" },
            { key: "to", header: "To", render: (r) => <WalletCell wallet={r.to} />, hideBelow: "md" },
            { key: "tx", header: "Tx", render: (r) => <TxLink hash={r.hash} />, hideBelow: "lg" },
          ]}
        />
      )}
    </Panel>
  );
}

function TopTokensPanel() {
  const router = useRouter();
  const res = useAsync(() => getTokens(), []);
  return (
    <Panel title="Top tokens" description="ERC-20 tokens on Robinhood Chain by holders" actions={<Link href="/app/tokens" className="text-xs text-muted hover:text-fg">All tokens</Link>}>
      {res.status === "error" ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : !res.data ? (
        <LoadingRows rows={6} />
      ) : (
        <DataTable<TokenSummary>
          caption="Top tokens"
          rows={res.data.items.slice(0, 8)}
          dense
          rowKey={(r) => r.address}
          onRowClick={(r) => router.push(`/app/risk?contract=${r.address}`)}
          empty={<EmptyState title="No tokens indexed yet" />}
          columns={[
            { key: "t", header: "Token", render: (r) => <span className="flex items-center gap-2"><TokenMark symbol={r.symbol} icon={r.iconUrl} size={20} /><span className="flex flex-col leading-tight"><span>{r.name}</span><span className="text-2xs text-subtle">{r.symbol}</span></span></span> },
            { key: "p", header: "Price", align: "right", sortValue: (r) => r.priceUsd ?? -1, render: (r) => (r.priceUsd === null ? <span className="text-subtle">—</span> : formatUsd(r.priceUsd, { compact: false })) },
            { key: "h", header: "Holders", align: "right", sortValue: (r) => r.holders ?? 0, render: (r) => (r.holders === null ? "—" : formatNumber(r.holders)) },
          ]}
        />
      )}
    </Panel>
  );
}

function RecentPanel() {
  const router = useRouter();
  const [recent] = useStored<RecentItem[]>("sentinel:recent", []);
  return (
    <Panel title="Recently investigated" description="Wallets and tokens you opened in this browser">
      {recent.length === 0 ? (
        <EmptyState title="Nothing investigated yet" description="Wallets and tokens you open will be listed here." />
      ) : (
        <DataTable<RecentItem>
          caption="Recently investigated"
          rows={recent}
          dense
          rowKey={(r) => r.kind + r.address}
          onRowClick={(r) => router.push(r.kind === "token" ? `/app/risk?contract=${r.address}` : `/app/wallet?q=${r.address}`)}
          columns={[
            { key: "w", header: "Subject", render: (r) => <span className="flex flex-col leading-tight">{r.label && <span className="text-[13px]">{r.label}</span>}<span className="font-mono text-2xs text-subtle">{shortAddr(r.address)}</span></span> },
            { key: "k", header: "Type", render: (r) => <EntityBadge entity={r.kind === "token" ? "token" : "wallet"} /> },
            { key: "v", header: "Opened", align: "right", sortValue: (r) => r.at, render: (r) => <span className="font-mono text-xs text-muted">{timeAgo(r.at)}</span> },
          ]}
        />
      )}
    </Panel>
  );
}
