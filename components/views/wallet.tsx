"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Check, ScanSearch, Share2, Star, Tag, TriangleAlert } from "lucide-react";
import { useLabels } from "@/lib/labels";
import { PageBody, PageHeader } from "@/components/app/app-shell";
import { EntityBadge, ExplorerLink, TokenMark, TxLink, Value, WalletCell } from "@/components/app/cells";
import { DataTable, Tabs } from "@/components/ui/data";
import { Badge, Button, ButtonLink, CopyButton, InfoTip, inputClass, Panel, RiskBadge, Segmented, SourceBadge } from "@/components/ui/primitives";
import { EmptyState, ErrorState, LoadingRows, Skeleton } from "@/components/ui/states";
import { getMovements, getWallet } from "@/lib/chain/intel";
import { classifyQuery, cn, formatAmount, formatDate, formatNumber, formatUsd, shortAddr, timeAgo, walletAge } from "@/lib/format";
import { DEFAULT_WATCHLISTS, pushRecent, useStored } from "@/lib/store";
import { useAsync } from "@/lib/use-async";
import type { Acquisition, Holding, RelatedWallet, WalletProfile, WalletTx, Watchlist } from "@/lib/types";

export function WalletView() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  return q ? <WalletResult key={q} query={q} /> : <WalletSearch />;
}

/* ------------------------------ Search ------------------------------ */

export function WalletSearchForm({ initial = "", compact }: { initial?: string; compact?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const c = classifyQuery(value);
    if (c.kind === "invalid") {
      setError(value.trim() ? "Robinhood Chain addresses are 42 characters long and start with 0x." : "Paste a wallet address.");
      return;
    }
    setError(null);
    router.push(`/app/wallet?q=${c.value}`);
  };
  return (
    <form onSubmit={submit} noValidate className="w-full">
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Wallet address</span>
          <ScanSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" strokeWidth={1.75} />
          <input
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            placeholder="0x… wallet address"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!error}
            aria-describedby={error ? "wallet-error" : undefined}
            className={cn(inputClass, "pl-9 font-mono text-[13px]", compact ? "h-9" : "h-11", error && "border-danger/60")}
          />
        </label>
        <Button type="submit" variant="primary" size={compact ? "md" : "lg"}>
          Investigate
        </Button>
      </div>
      {error && (
        <p id="wallet-error" className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

function WalletSearch() {
  const active = useAsync(() => getMovements(1), []);
  const suggestions = useMemo(() => {
    const seen = new Map<string, { address: string; label?: string; usd: number }>();
    for (const m of active.data?.items ?? []) {
      for (const w of [m.from, m.to]) {
        if (w.entity !== "wallet" || !w.address) continue;
        const cur = seen.get(w.address);
        seen.set(w.address, { address: w.address, label: w.label, usd: (cur?.usd ?? 0) + (m.valueUsd ?? 0) });
      }
    }
    return [...seen.values()].sort((a, b) => b.usd - a.usd).slice(0, 5);
  }, [active.data]);

  return (
    <>
      <PageHeader title="Wallet Tracker" description="Investigate any Robinhood Chain wallet: holdings, history, funding, counterparties and risk indicators." meta={<SourceBadge />} />
      <PageBody>
        <div className="mx-auto max-w-2xl py-10 sm:py-16">
          <p className="eyebrow mb-3">Wallet investigation</p>
          <h2 className="text-2xl font-semibold tracking-tight">Start with an address</h2>
          <p className="mt-2 text-sm text-muted">Paste any address. SENTINEL reads its on-chain history and builds a profile in seconds.</p>
          <div className="mt-6">
            <WalletSearchForm />
          </div>
          <div className="mt-10">
            <p className="eyebrow mb-3">Active right now</p>
            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-card">
              {active.status === "error" ? (
                <ErrorState error={active.error} onRetry={active.reload} className="py-8" />
              ) : !active.data ? (
                <LoadingRows rows={4} />
              ) : suggestions.length === 0 ? (
                <EmptyState title="No active wallets found" description="No wallet moved value in the latest blocks." className="py-8" />
              ) : (
                suggestions.map((s) => (
                  <Link key={s.address} href={`/app/wallet?q=${s.address}`} className="group flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-raised/60">
                    <span className="min-w-0">
                      <span className="block text-[13px] text-fg">{s.label ?? shortAddr(s.address, 8, 6)}</span>
                      <span className="block truncate font-mono text-2xs text-subtle">{s.address}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      {s.usd > 0 && <span className="hidden text-xs text-muted sm:inline">{formatUsd(s.usd)} moved recently</span>}
                      <ArrowRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-fg" />
                    </span>
                  </Link>
                ))
              )}
            </div>
            <p className="mt-3 text-xs text-subtle">Wallets that moved value in the most recent blocks.</p>
          </div>
        </div>
      </PageBody>
    </>
  );
}

/* ------------------------------ Result ------------------------------ */

type TabKey = "overview" | "transactions" | "acquisitions" | "connections";

function WalletResult({ query }: { query: string }) {
  const valid = classifyQuery(query).kind === "address";
  const res = useAsync(() => getWallet(query), [query], valid);
  const [tab, setTab] = useState<TabKey>("overview");

  useEffect(() => {
    if (res.status === "success" && res.data) pushRecent({ address: res.data.address, kind: "wallet", label: res.data.label });
  }, [res.status, res.data]);

  const header = <PageHeader title="Wallet Tracker" actions={<div className="w-full sm:w-96"><WalletSearchForm initial={query} compact /></div>} />;

  if (!valid)
    return (
      <>
        {header}
        <PageBody><Panel><ErrorState title="Invalid address" error={new Error("Robinhood Chain addresses are 42 characters long and start with 0x.")} /></Panel></PageBody>
      </>
    );

  if (res.status === "error")
    return (
      <>
        {header}
        <PageBody><Panel><ErrorState title="Couldn't load this wallet" error={res.error} onRetry={res.reload} /></Panel></PageBody>
      </>
    );

  if (res.status === "success" && res.data === null)
    return (
      <>
        {header}
        <PageBody>
          <Panel>
            <EmptyState
              icon={<ScanSearch className="size-4.5" strokeWidth={1.6} />}
              title="No on-chain activity found"
              description={<>The address <span className="font-mono">{shortAddr(query, 10, 6)}</span> has never sent or received anything on Robinhood Chain.</>}
              action={<ButtonLink href="/app/wallet" size="sm">Back to search</ButtonLink>}
            />
          </Panel>
        </PageBody>
      </>
    );

  const p = res.data;
  if (!p) return <WalletSkeleton query={query} />;

  return (
    <>
      <WalletHeader profile={p} />
      <div className="border-b border-line px-4 sm:px-6 lg:px-8">
        <Tabs<TabKey>
          label="Wallet sections"
          value={tab}
          onChange={setTab}
          className="border-b-0"
          tabs={[
            { value: "overview", label: "Overview" },
            { value: "transactions", label: "Activity", count: p.transactions.length },
            { value: "acquisitions", label: "Token entries", count: p.acquisitions.length },
            { value: "connections", label: "Related wallets", count: p.related.length },
          ]}
        />
      </div>
      <PageBody>
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-5">
          {tab === "overview" && <OverviewTab p={p} />}
          {tab === "transactions" && <TransactionsTab rows={p.transactions} />}
          {tab === "acquisitions" && <AcquisitionsTab rows={p.acquisitions} />}
          {tab === "connections" && <ConnectionsTab rows={p.related} address={p.address} />}
        </div>
        <p className="text-2xs text-subtle">
          Analysed the {formatNumber(p.scanned, false)} most recent transactions and token transfers{p.firstSeenComplete ? " (full history)" : ""}.
        </p>
      </PageBody>
    </>
  );
}

function WatchButton({ address, label }: { address: string; label?: string }) {
  const [lists, setLists] = useStored<Watchlist[]>("sentinel:watchlists", DEFAULT_WATCHLISTS);
  const watching = lists.some((l) => l.wallets.some((w) => w.address === address));
  const toggle = () =>
    setLists((ls) => {
      const base = ls.length ? ls : DEFAULT_WATCHLISTS;
      if (base.some((l) => l.wallets.some((w) => w.address === address))) return base.map((l) => ({ ...l, wallets: l.wallets.filter((w) => w.address !== address) }));
      return base.map((l, i) => (i === 0 ? { ...l, wallets: [{ address, label, addedAt: new Date().toISOString() }, ...l.wallets] } : l));
    });
  return (
    <Button size="sm" onClick={toggle} aria-pressed={watching}>
      <Star className={cn("size-3.5", watching && "fill-warning text-warning")} /> {watching ? "Watching" : "Watch"}
    </Button>
  );
}

function NicknameButton({ address }: { address: string }) {
  const { labelOf, setLabel } = useLabels();
  const current = labelOf(address);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  if (editing)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setLabel(address, value);
          setEditing(false);
        }}
        className="flex items-center gap-1.5"
      >
        <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. Dev wallet" maxLength={40} aria-label="Wallet nickname" className={cn(inputClass, "h-8 w-44 text-[13px]")} />
        <Button type="submit" size="sm" variant="accent" aria-label="Save nickname"><Check className="size-3.5" /></Button>
      </form>
    );
  return (
    <Button size="sm" onClick={() => { setValue(current ?? ""); setEditing(true); }}>
      <Tag className={cn("size-3.5", current && "text-accent")} /> {current ? current : "Nickname"}
    </Button>
  );
}

function WalletHeader({ profile: p }: { profile: WalletProfile }) {
  const { labelOf } = useLabels();
  const nick = labelOf(p.address);
  const stats: { label: string; value: ReactNode; sub?: ReactNode; tip?: string }[] = [
    {
      label: "Portfolio value",
      value: formatUsd(p.portfolioUsd),
      sub: `${p.holdings.length} assets${p.pricedShare < 1 ? ` · ${p.holdings.filter((h) => h.valueUsd === null).length} unpriced` : ""}`,
      tip: "Sum of holdings that have a market price on the explorer. Unpriced tokens are excluded.",
    },
    { label: "ETH balance", value: `${formatAmount(p.balanceEth)} ETH`, sub: "Native balance" },
    {
      label: "Wallet age",
      value: p.firstSeen ? `${p.firstSeenComplete ? "" : "≥ "}${walletAge(p.firstSeen)}` : "—",
      sub: p.firstSeen ? `First seen ${formatDate(p.firstSeen)}` : "No history",
      tip: p.firstSeenComplete ? undefined : "Only recent history was scanned, so the wallet is at least this old.",
    },
    { label: "Transactions", value: p.txCount === null ? "—" : formatNumber(p.txCount, false), sub: p.lastActive ? `Last active ${timeAgo(p.lastActive)}` : undefined },
    { label: "Token transfers", value: p.transferCount === null ? "—" : formatNumber(p.transferCount, false), sub: "All token types" },
  ];
  return (
    <div className="border-b border-line">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-4 sm:px-6 lg:px-8">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <EntityBadge entity={p.entity} />
            <RiskBadge level={p.risk.level} />
            <SourceBadge />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">{nick ?? p.label ?? shortAddr(p.address, 8, 6)}</h1>
          {nick && <p className="text-2xs text-subtle">Your nickname{p.label ? ` · explorer label: ${p.label}` : ""}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-1">
              <span className="truncate font-mono text-xs text-muted">{p.address}</span>
              <CopyButton value={p.address} label="Copy address" />
            </span>
            <ExplorerLink address={p.address} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NicknameButton address={p.address} />
          <WatchButton address={p.address} label={p.label} />
          <ButtonLink href={`/app/graph?q=${p.address}`} size="sm" variant="primary">
            <Share2 className="size-3.5" /> Open in graph
          </ButtonLink>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-3 xl:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="bg-bg px-4 py-3.5 sm:px-6 lg:first:pl-8">
            <p className="flex items-center gap-1.5 text-xs text-muted">
              {s.label} {s.tip && <InfoTip content={s.tip} />}
            </p>
            <p className="tabular mt-1.5 text-lg font-semibold tracking-tight">{s.value}</p>
            {s.sub && <p className="mt-0.5 text-2xs text-subtle">{s.sub}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function WalletSkeleton({ query }: { query: string }) {
  return (
    <div role="status" aria-label={`Loading wallet ${query}`}>
      <div className="border-b border-line px-4 py-5 sm:px-6 lg:px-8">
        <div className="flex gap-2">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-14" />
        </div>
        <Skeleton className="mt-3 h-6 w-64" />
        <Skeleton className="mt-2 h-3 w-80 max-w-full" />
        <p className="mt-4 font-mono text-xs text-subtle">Reading {shortAddr(query, 10, 6)} from Robinhood Chain · scanning history · scoring indicators…</p>
      </div>
      <PageBody>
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-72 lg:col-span-2" />
          <Skeleton className="h-72" />
        </div>
      </PageBody>
    </div>
  );
}

/* ------------------------------ Tabs ------------------------------ */

function OverviewTab({ p }: { p: WalletProfile }) {
  const maxInteraction = Math.max(1, ...p.interactions.map((i) => i.count));
  return (
    <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-5">
        <Panel title="Current holdings" description="ERC-20 balances and native ETH, valued at explorer prices">
          <DataTable<Holding>
            caption="Current holdings"
            rows={p.holdings}
            rowKey={(r) => r.tokenAddress ?? "eth"}
            initialSort={{ key: "value", dir: "desc" }}
            empty={<EmptyState title="No holdings" description="This address holds no ETH or ERC-20 tokens." />}
            columns={[
              {
                key: "asset",
                header: "Asset",
                render: (r) =>
                  r.tokenAddress ? (
                    <Link href={`/app/risk?contract=${r.tokenAddress}`} className="flex items-center gap-2.5 hover:[&_span]:text-accent"><TokenMark symbol={r.symbol} /><span className="flex flex-col leading-tight"><span>{r.symbol}</span><span className="max-w-40 truncate text-2xs text-subtle">{r.name}</span></span></Link>
                  ) : (
                    <span className="flex items-center gap-2.5"><TokenMark symbol="ETH" /><span className="flex flex-col leading-tight"><span>ETH</span><span className="text-2xs text-subtle">Ether</span></span></span>
                  ),
              },
              { key: "amount", header: "Balance", align: "right", sortValue: (r) => r.amount, render: (r) => formatAmount(r.amount) },
              { key: "price", header: "Price", align: "right", sortValue: (r) => r.priceUsd ?? -1, render: (r) => (r.priceUsd === null ? <span className="text-subtle">No price</span> : <span className="text-muted">{formatUsd(r.priceUsd, { compact: false })}</span>), hideBelow: "md" },
              { key: "value", header: "Value", align: "right", sortValue: (r) => r.valueUsd ?? -1, render: (r) => (r.valueUsd === null ? <span className="text-subtle">—</span> : <span className="font-medium">{formatUsd(r.valueUsd)}</span>) },
              { key: "share", header: "Share", align: "right", sortValue: (r) => r.valueUsd ?? -1, render: (r) => <span className="text-muted">{r.valueUsd !== null && p.portfolioUsd > 0 ? `${((r.valueUsd / p.portfolioUsd) * 100).toFixed(1)}%` : "—"}</span>, hideBelow: "md" },
            ]}
          />
        </Panel>

        <Panel title="Known interactions" description="Contracts this wallet has called, from the scanned history">
          {p.interactions.length === 0 ? (
            <EmptyState title="No contract calls found" description="This wallet has not called any contracts in the scanned history." className="py-10" />
          ) : (
            <ul className="divide-y divide-line-soft">
              {p.interactions.map((i) => (
                <li key={i.address} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[220px_1fr_70px_90px]">
                  <Link href={`/app/wallet?q=${i.address}`} className="flex min-w-0 items-center gap-2 text-[13px] hover:text-accent">
                    <span className="truncate">{i.name}</span>
                    {i.entity === "dex" && <Badge tone="accent">DEX</Badge>}
                  </Link>
                  <span className="order-3 col-span-2 sm:order-none sm:col-span-1">
                    <span className="block h-1 w-full overflow-hidden rounded-full bg-bg-2">
                      <span className="block h-full rounded-full bg-muted/60" style={{ width: `${Math.max(3, (i.count / maxInteraction) * 100)}%` }} />
                    </span>
                  </span>
                  <span className="tabular text-right text-[13px]">{i.count} tx</span>
                  <span className="hidden text-right font-mono text-2xs text-subtle sm:block">{timeAgo(i.last)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2 2xl:grid-cols-1">
        <Panel title="Funding source" description={p.firstSeenComplete ? "First inbound value transfer" : "Earliest inbound transfer in scanned history"}>
          {p.funding ? (
            <div className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <WalletCell wallet={p.funding} />
                <EntityBadge entity={p.funding.entity} />
              </div>
              <dl className="grid grid-cols-2 gap-3 border-t border-line-soft pt-3 text-[13px]">
                <div>
                  <dt className="text-2xs text-subtle">Amount</dt>
                  <dd className="tabular mt-0.5">{formatAmount(p.funding.amount)} {p.funding.symbol}</dd>
                </div>
                <div>
                  <dt className="text-2xs text-subtle">Date</dt>
                  <dd className="mt-0.5">{formatDate(p.funding.time)}</dd>
                </div>
              </dl>
              <TxLink hash={p.funding.hash} />
              {p.funding.entity === "wallet" && !p.funding.label && (
                <p className="flex gap-2 rounded-md border border-line bg-bg-2 p-2.5 text-xs leading-relaxed text-muted">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" />
                  Funded by an unlabelled wallet. Open the graph to see what else it funded.
                </p>
              )}
            </div>
          ) : (
            <EmptyState title="No inbound funds found" className="py-10" />
          )}
        </Panel>

        <Panel
          title={<>Risk indicators <InfoTip content="Heuristic signals derived from on-chain behaviour. They indicate patterns worth reviewing, not proof of wrongdoing." /></>}
          actions={<span className="tabular text-xs text-muted">Score <span className="font-semibold text-fg">{p.risk.score}</span>/100</span>}
        >
          <ul className="divide-y divide-line-soft">
            {p.risk.indicators.map((i) => (
              <li key={i.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13px] text-fg">{i.label}</span>
                  <RiskBadge level={i.level} />
                </div>
                <p className="mt-0.5 font-mono text-2xs text-muted">{i.value}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">{i.detail}</p>
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-4 py-2.5 text-2xs leading-relaxed text-subtle">Indicators are automated heuristics, not an audit or an accusation.</p>
        </Panel>
      </div>
    </div>
  );
}

function TransactionsTab({ rows }: { rows: WalletTx[] }) {
  const [dir, setDir] = useState<"all" | "in" | "out">("all");
  const [kind, setKind] = useState<"all" | WalletTx["kind"]>("all");
  const filtered = useMemo(() => rows.filter((r) => (dir === "all" || r.direction === dir) && (kind === "all" || r.kind === kind)), [rows, dir, kind]);
  return (
    <Panel
      title="Activity"
      description={`${filtered.length} of ${rows.length} recent transactions and token transfers`}
      actions={
        <>
          <Segmented label="Direction" value={dir} onChange={setDir} options={[{ value: "all", label: "All" }, { value: "in", label: "In" }, { value: "out", label: "Out" }]} />
          <Segmented label="Kind" value={kind} onChange={setKind} options={[{ value: "all", label: "Any" }, { value: "native", label: "ETH" }, { value: "token", label: "Tokens" }, { value: "call", label: "Calls" }]} />
        </>
      }
    >
      <DataTable<WalletTx>
        caption="Wallet activity"
        rows={filtered}
        dense
        rowKey={(r) => r.hash + r.kind + r.symbol + r.direction + r.amount}
        initialSort={{ key: "time", dir: "desc" }}
        empty={<EmptyState title="No activity matches" description="Try a different direction or kind." />}
        columns={[
          { key: "time", header: "Time", sortValue: (r) => r.time, render: (r) => <span className="flex flex-col leading-tight"><span className="text-[13px]">{timeAgo(r.time)}</span><span className="font-mono text-2xs text-subtle">{formatDate(r.time, true)}</span></span> },
          {
            key: "dir",
            header: "Direction",
            render: (r) => (
              <span className="flex items-center gap-1.5">
                <Badge tone={r.direction === "in" ? "success" : r.direction === "out" ? "danger" : "neutral"} dot>{r.direction === "in" ? "In" : r.direction === "out" ? "Out" : "Self"}</Badge>
                {r.status === "error" && <Badge tone="danger">Failed</Badge>}
              </span>
            ),
          },
          { key: "asset", header: "Asset", render: (r) => (r.kind === "call" ? <span className="text-muted">{r.method ?? "Contract call"}</span> : <span className="flex items-center gap-2"><TokenMark symbol={r.symbol} size={18} />{formatAmount(r.amount)} {r.symbol}</span>) },
          { key: "value", header: "Value", align: "right", sortValue: (r) => r.valueUsd ?? -1, render: (r) => (r.kind === "call" ? <span className="text-subtle">—</span> : <Value usd={r.valueUsd} className="font-medium" />) },
          { key: "cp", header: "Counterparty", render: (r) => <WalletCell wallet={r.counterparty} />, hideBelow: "md" },
          { key: "method", header: "Method", render: (r) => <span className="max-w-32 truncate font-mono text-2xs text-muted">{r.method ?? "—"}</span>, hideBelow: "lg" },
          { key: "hash", header: "Tx", render: (r) => <TxLink hash={r.hash} />, hideBelow: "sm" },
        ]}
      />
    </Panel>
  );
}

function AcquisitionsTab({ rows }: { rows: Acquisition[] }) {
  const via = { swap: "Swap", transfer: "Transfer in", mint: "Mint" };
  return (
    <Panel title="Token entries" description="When and how this wallet first received each token, within the scanned history">
      <DataTable<Acquisition>
        caption="Token entries"
        rows={rows}
        rowKey={(r) => r.tokenAddress}
        initialSort={{ key: "date", dir: "asc" }}
        empty={<EmptyState title="No token transfers in" description="This wallet has not received ERC-20 tokens in the scanned history." />}
        columns={[
          { key: "asset", header: "Token", render: (r) => <Link href={`/app/risk?contract=${r.tokenAddress}`} className="flex items-center gap-2 hover:text-accent"><TokenMark symbol={r.symbol} />{r.symbol}</Link> },
          { key: "date", header: "First received", sortValue: (r) => r.firstSeen, render: (r) => <span className="flex flex-col leading-tight"><span>{formatDate(r.firstSeen)}</span><span className="text-2xs text-subtle">{timeAgo(r.firstSeen)}</span></span> },
          { key: "via", header: "How", render: (r) => <Badge tone={r.via === "swap" ? "accent" : "neutral"}>{via[r.via]}</Badge> },
          { key: "amount", header: "Amount", align: "right", sortValue: (r) => r.amount, render: (r) => formatAmount(r.amount) },
          { key: "src", header: "From", render: (r) => <WalletCell wallet={r.source} />, hideBelow: "md" },
        ]}
      />
    </Panel>
  );
}

function ConnectionsTab({ rows, address }: { rows: RelatedWallet[]; address: string }) {
  return (
    <Panel
      title={<>Related wallets <InfoTip content="Wallets this address has exchanged value with most often in the scanned history. Contracts and pools are excluded." /></>}
      actions={<ButtonLink href={`/app/graph?q=${address}`} size="sm"><Share2 className="size-3.5" /> Visualize</ButtonLink>}
    >
      <DataTable<RelatedWallet>
        caption="Related wallets"
        rows={rows}
        rowKey={(r) => r.address}
        initialSort={{ key: "tx", dir: "desc" }}
        empty={<EmptyState title="No wallet counterparties" description="This address has only interacted with contracts in the scanned history." />}
        columns={[
          { key: "w", header: "Wallet", render: (r) => <WalletCell wallet={r} /> },
          { key: "e", header: "Type", render: (r) => <EntityBadge entity={r.entity} />, hideBelow: "sm" },
          { key: "rel", header: "Relationship", render: (r) => <span className="text-muted">{r.relation}</span> },
          { key: "tx", header: "Transfers", align: "right", sortValue: (r) => r.txCount, render: (r) => r.txCount },
          { key: "vol", header: "Value", align: "right", sortValue: (r) => r.volumeUsd, render: (r) => (r.volumeUsd > 0 ? formatUsd(r.volumeUsd) : <span className="text-subtle">—</span>), hideBelow: "md" },
        ]}
      />
    </Panel>
  );
}
