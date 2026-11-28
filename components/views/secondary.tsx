"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app/app-shell";
import { TokenMark, TxLink, Value, WalletCell } from "@/components/app/cells";
import { DataTable } from "@/components/ui/data";
import { Badge, Button, IconButton, inputClass, Panel, RiskBadge, Select, SourceBadge } from "@/components/ui/primitives";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/states";
import { bs } from "@/lib/chain/api";
import { API_BASE, CHAIN } from "@/lib/chain/config";
import { getLatestBlock, getStats, getTokens } from "@/lib/chain/intel";
import { DEFAULT_MIN_USD, useWatchAlerts, type WatchAlert } from "@/lib/alerts";
import { classifyQuery, cn, formatAmount, formatDate, formatNumber, formatUsd, shortAddr, timeAgo } from "@/lib/format";
import { DEFAULT_WATCHLISTS, useStored } from "@/lib/store";
import type { TokenSummary, Watchlist } from "@/lib/types";

/* ------------------------------ Token Intelligence ------------------------------ */

export function TokensView() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<TokenSummary[] | null>(null);
  const [next, setNext] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let alive = true;
    setItems(null);
    setError(null);
    getTokens({ q: query || undefined }).then(
      (r) => alive && (setItems(r.items), setNext(r.next)),
      (e) => alive && setError(e),
    );
    return () => {
      alive = false;
    };
  }, [query]);

  const more = async () => {
    if (!next) return;
    setLoadingMore(true);
    try {
      const r = await getTokens({ q: query || undefined, next });
      setItems((cur) => [...(cur ?? []), ...r.items.filter((t) => !(cur ?? []).some((c) => c.address === t.address))]);
      setNext(r.next);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <>
      <PageHeader title="Token Intelligence" description="Every ERC-20 token on Robinhood Chain. Select one for a full risk analysis." meta={<SourceBadge />} />
      <PageBody>
        <Panel
          title="Tokens"
          description={items ? `${items.length} loaded${next ? " · more available" : ""}` : "Loading"}
          actions={
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(q.trim());
              }}
              className="relative"
            >
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or symbol" aria-label="Search tokens" className={cn(inputClass, "h-8 w-56 pl-8 text-[13px]")} />
            </form>
          }
        >
          {error && !items ? (
            <ErrorState error={error} onRetry={() => setQuery((x) => x + "")} />
          ) : !items ? (
            <LoadingRows rows={8} />
          ) : (
            <>
              <DataTable<TokenSummary>
                caption="Tokens"
                rows={items}
                rowKey={(r) => r.address}
                onRowClick={(r) => router.push(`/app/risk?contract=${r.address}`)}
                empty={<EmptyState title={query ? `No tokens match "${query}"` : "No tokens indexed yet"} />}
                columns={[
                  { key: "token", header: "Token", sortValue: (r) => r.name.toLowerCase(), render: (r) => <span className="flex items-center gap-2.5"><TokenMark symbol={r.symbol} icon={r.iconUrl} size={24} /><span className="flex flex-col leading-tight"><span className="max-w-56 truncate">{r.name}</span><span className="text-2xs text-subtle">{r.symbol} · {shortAddr(r.address)}</span></span></span> },
                  { key: "price", header: "Price", align: "right", sortValue: (r) => r.priceUsd ?? -1, render: (r) => (r.priceUsd === null ? <span className="text-subtle">—</span> : formatUsd(r.priceUsd, { compact: false })) },
                  { key: "mcap", header: "Market cap", align: "right", sortValue: (r) => r.marketCapUsd ?? -1, render: (r) => (r.marketCapUsd ? formatUsd(r.marketCapUsd) : <span className="text-subtle">—</span>), hideBelow: "md" },
                  { key: "vol", header: "Volume 24h", align: "right", sortValue: (r) => r.volume24hUsd ?? -1, render: (r) => (r.volume24hUsd ? formatUsd(r.volume24hUsd) : <span className="text-subtle">—</span>), hideBelow: "lg" },
                  { key: "holders", header: "Holders", align: "right", sortValue: (r) => r.holders ?? -1, render: (r) => (r.holders === null ? "—" : formatNumber(r.holders)) },
                  { key: "supply", header: "Supply", align: "right", sortValue: (r) => r.totalSupply ?? -1, render: (r) => (r.totalSupply === null ? "—" : formatAmount(r.totalSupply)), hideBelow: "lg" },
                  { key: "go", header: "", render: () => <span className="text-xs text-accent">Analyze</span>, hideBelow: "sm" },
                ]}
              />
              {next && (
                <div className="border-t border-line p-3 text-center">
                  <Button size="sm" onClick={more} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more tokens"}</Button>
                </div>
              )}
            </>
          )}
        </Panel>
      </PageBody>
    </>
  );
}

/* ------------------------------ Alerts ------------------------------ */

export function AlertsView() {
  const { alerts, wallets, status, error, checkedAt, minUsd } = useWatchAlerts();
  const [, setMin] = useStored<number>("sentinel:alert-min-usd", DEFAULT_MIN_USD);
  const [selected, setSelected] = useState<string | null>(null);
  const current = alerts.find((a) => a.id === selected) ?? null;

  return (
    <>
      <PageHeader
        title="Alerts"
        description="Large movements by the wallets on your watchlists, checked every minute."
        meta={<><SourceBadge />{checkedAt && <span className="text-2xs text-subtle">Checked {timeAgo(checkedAt)}</span>}</>}
        actions={
          <Select
            label="Alert threshold"
            value={String(minUsd)}
            onChange={(v) => setMin(Number(v))}
            className="w-40"
            options={[{ value: "1000", label: "Alert at ≥ $1K" }, { value: "10000", label: "Alert at ≥ $10K" }, { value: "100000", label: "Alert at ≥ $100K" }, { value: "1000000", label: "Alert at ≥ $1M" }]}
          />
        }
      />
      <PageBody>
        {wallets.length === 0 ? (
          <Panel>
            <EmptyState title="No wallets on your watchlists" description="Alerts come from wallets you watch. Open any wallet and press Watch, or add addresses on the Watchlists page." action={<Link href="/app/watchlists" className="text-xs text-accent hover:underline">Go to Watchlists</Link>} />
          </Panel>
        ) : (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            <Panel title={`${alerts.length} alert${alerts.length === 1 ? "" : "s"} · last 7 days`} description={`From ${wallets.length} watched wallet${wallets.length === 1 ? "" : "s"}`}>
              {status === "error" && !alerts.length ? (
                <ErrorState error={new Error(error ?? "Failed to load alerts")} />
              ) : status === "loading" ? (
                <LoadingRows rows={8} />
              ) : (
                <DataTable<WatchAlert>
                  caption="Alerts"
                  rows={alerts}
                  rowKey={(r) => r.id}
                  dense
                  onRowClick={(r) => setSelected(r.id)}
                  rowClassName={(r) => (r.id === selected ? "bg-raised/70" : undefined)}
                  initialSort={{ key: "time", dir: "desc" }}
                  empty={<EmptyState title="All quiet" description={`No movements of ${formatUsd(minUsd)} or more from watched wallets in the last 7 days.`} />}
                  columns={[
                    { key: "sev", header: "Severity", sortValue: (r) => ["low", "medium", "high", "critical"].indexOf(r.severity), render: (r) => <RiskBadge level={r.severity} /> },
                    { key: "title", header: "Alert", render: (r) => <span className="text-[13px]">{r.title}</span> },
                    { key: "wallet", header: "Wallet", render: (r) => <WalletCell wallet={{ ...r.wallet, entity: "wallet" }} />, hideBelow: "md" },
                    { key: "value", header: "Value", align: "right", sortValue: (r) => r.move.valueUsd ?? 0, render: (r) => <Value usd={r.move.valueUsd} /> },
                    { key: "time", header: "Time", align: "right", sortValue: (r) => r.move.time, render: (r) => <span className="font-mono text-xs text-muted">{timeAgo(r.move.time)}</span> },
                  ]}
                />
              )}
            </Panel>

            <Panel title="Alert detail" className="h-fit xl:sticky xl:top-20">
              {current ? (
                <div className="space-y-4 p-4">
                  <RiskBadge level={current.severity} />
                  <div>
                    <p className="text-sm font-medium">{current.title}</p>
                    <p className="mt-1.5 text-[13px] text-muted">{current.detail} · {formatUsd(current.move.valueUsd)}</p>
                  </div>
                  <dl className="space-y-2.5 border-t border-line-soft pt-4 text-[13px]">
                    <div className="flex justify-between gap-3"><dt className="text-muted">From</dt><dd><WalletCell wallet={current.move.from} /></dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">To</dt><dd><WalletCell wallet={current.move.to} /></dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Time</dt><dd className="text-right">{formatDate(current.move.time, true)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Transaction</dt><dd><TxLink hash={current.move.hash} /></dd></div>
                  </dl>
                </div>
              ) : (
                <EmptyState title="Select an alert" description="Choose an alert to see the movement behind it." className="py-12" />
              )}
            </Panel>
          </div>
        )}
      </PageBody>
    </>
  );
}

/* ------------------------------ Watchlists ------------------------------ */

function useBalances(addresses: string[]) {
  const [data, setData] = useState<Record<string, { eth: number; usd: number | null } | "error">>({});
  const key = addresses.join(",");
  useEffect(() => {
    let alive = true;
    (async () => {
      const price = (await getStats().catch(() => null))?.ethPriceUsd ?? null;
      await Promise.all(
        addresses.map(async (a) => {
          try {
            const info = await bs(`addresses/${a}`);
            const eth = Number(info?.coin_balance ?? 0) / 1e18;
            if (alive) setData((d) => ({ ...d, [a]: { eth, usd: price === null ? null : eth * price } }));
          } catch {
            if (alive) setData((d) => ({ ...d, [a]: "error" }));
          }
        }),
      );
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return data;
}

export function WatchlistsView() {
  const [lists, setLists, loaded] = useStored<Watchlist[]>("sentinel:watchlists", DEFAULT_WATCHLISTS);
  const data = lists.length ? lists : DEFAULT_WATCHLISTS;
  const [active, setActive] = useState<string>(data[0].id);
  const list = data.find((l) => l.id === active) ?? data[0];
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const balances = useBalances(list.wallets.map((w) => w.address));

  const add = (e: FormEvent) => {
    e.preventDefault();
    const c = classifyQuery(value);
    if (c.kind !== "address") return setError("Enter a 42-character 0x address.");
    if (list.wallets.some((w) => w.address === c.value)) return setError("This wallet is already on the list.");
    setError(null);
    setLists(data.map((l) => (l.id === list.id ? { ...l, wallets: [{ address: c.value, note: note || undefined, addedAt: new Date().toISOString() }, ...l.wallets] } : l)));
    setValue("");
    setNote("");
  };
  const remove = (address: string) => setLists(data.map((l) => (l.id === list.id ? { ...l, wallets: l.wallets.filter((w) => w.address !== address) } : l)));
  const createList = (e: FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const id = `wl-${Date.now()}`;
    setLists([...data, { id, name, wallets: [] }]);
    setActive(id);
    setNewName("");
  };
  const deleteList = () => {
    if (data.length <= 1) return;
    const rest = data.filter((l) => l.id !== list.id);
    setLists(rest);
    setActive(rest[0].id);
  };

  return (
    <>
      <PageHeader title="Watchlists" description="Track groups of wallets. Watched wallets feed your alerts. Lists are saved in this browser." meta={<SourceBadge />} />
      <PageBody>
        {!loaded ? (
          <Panel><LoadingRows rows={6} /></Panel>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
            <div className="space-y-3">
              <nav aria-label="Watchlists" className="space-y-1">
                {data.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setActive(l.id)}
                    aria-current={list.id === l.id}
                    className={cn("flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-[13px] transition-colors", list.id === l.id ? "bg-raised text-fg" : "text-muted hover:bg-card hover:text-fg")}
                  >
                    <span className="truncate">{l.name}</span>
                    <span className="tabular font-mono text-2xs text-subtle">{l.wallets.length}</span>
                  </button>
                ))}
              </nav>
              <form onSubmit={createList} className="flex gap-2">
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New list name" aria-label="New watchlist name" className={cn(inputClass, "h-8 text-[13px]")} />
                <IconButton label="Create watchlist" type="submit" className="border border-line"><Plus className="size-3.5" /></IconButton>
              </form>
            </div>
            <Panel
              title={
                renaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setRenaming(false);
                    }}
                  >
                    <input autoFocus defaultValue={list.name} onBlur={(e) => { const n = e.target.value.trim(); if (n) setLists(data.map((l) => (l.id === list.id ? { ...l, name: n } : l))); setRenaming(false); }} aria-label="Watchlist name" className={cn(inputClass, "h-7 w-56 text-[13px]")} />
                  </form>
                ) : (
                  list.name
                )
              }
              description="ETH balances are live"
              actions={
                <>
                  <IconButton label="Rename watchlist" onClick={() => setRenaming(true)}><Pencil className="size-3.5" /></IconButton>
                  {data.length > 1 && <IconButton label="Delete watchlist" onClick={deleteList}><Trash2 className="size-3.5" /></IconButton>}
                </>
              }
            >
              <form onSubmit={add} noValidate className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row">
                <input value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} placeholder="0x… address" aria-label="Wallet address to add" aria-invalid={!!error} className={cn(inputClass, "h-8 font-mono text-[13px] sm:w-80", error && "border-danger/60")} />
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Note" className={cn(inputClass, "h-8 text-[13px]")} />
                <Button type="submit" size="sm" variant="primary"><Plus className="size-3.5" /> Add</Button>
              </form>
              {error && <p className="border-b border-line px-3 py-2 text-xs text-danger">{error}</p>}
              <DataTable
                caption="Watchlist wallets"
                rows={list.wallets}
                rowKey={(r) => r.address}
                empty={<EmptyState title="This watchlist is empty" description="Add an address above, or press Watch on any wallet page." />}
                columns={[
                  { key: "w", header: "Wallet", render: (r) => <WalletCell wallet={{ ...r, entity: "wallet" }} /> },
                  { key: "note", header: "Note", render: (r) => <span className="text-xs text-muted">{r.note || "—"}</span>, hideBelow: "md" },
                  {
                    key: "bal",
                    header: "ETH balance",
                    align: "right",
                    render: (r) => {
                      const b = balances[r.address];
                      if (!b) return <span className="text-subtle">…</span>;
                      if (b === "error") return <span className="text-subtle">Unavailable</span>;
                      return <span className="flex flex-col items-end leading-tight"><span>{formatAmount(b.eth)} ETH</span>{b.usd !== null && <span className="text-2xs text-subtle">{formatUsd(b.usd)}</span>}</span>;
                    },
                  },
                  { key: "added", header: "Added", align: "right", sortValue: (r) => r.addedAt, render: (r) => <span className="font-mono text-xs text-muted">{timeAgo(r.addedAt)}</span>, hideBelow: "lg" },
                  { key: "x", header: "", render: (r) => <IconButton label="Remove from watchlist" onClick={(e) => { e.stopPropagation(); remove(r.address); }}><Trash2 className="size-3.5" /></IconButton> },
                ]}
              />
            </Panel>
          </div>
        )}
      </PageBody>
    </>
  );
}

/* ------------------------------ Settings ------------------------------ */

export function SettingsView() {
  const [health, setHealth] = useState<{ ok: boolean; ms: number; block: number | null; at: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [minUsd, setMin] = useStored<number>("sentinel:alert-min-usd", DEFAULT_MIN_USD);
  const [, setLists] = useStored<Watchlist[]>("sentinel:watchlists", DEFAULT_WATCHLISTS);
  const [, setRecent] = useStored<unknown[]>("sentinel:recent", []);
  const [cleared, setCleared] = useState(false);

  const check = async () => {
    setChecking(true);
    const t0 = performance.now();
    try {
      const b = await getLatestBlock();
      setHealth({ ok: true, ms: Math.round(performance.now() - t0), block: b?.height ?? null, at: new Date().toISOString() });
    } catch {
      setHealth({ ok: false, ms: Math.round(performance.now() - t0), block: null, at: new Date().toISOString() });
    } finally {
      setChecking(false);
    }
  };
  useEffect(() => {
    check();
  }, []);

  return (
    <>
      <PageHeader title="Settings" description="Data source, alerts and the data saved in this browser." />
      <PageBody className="max-w-4xl">
        <Panel title="Data source" description="Where SENTINEL reads blockchain data from">
          <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-bg-2 p-3">
              <div>
                <p className="text-[13px] font-medium">{CHAIN.name} · Blockscout explorer API</p>
                <p className="mt-0.5 font-mono text-xs text-muted">Chain ID {CHAIN.id} · via {API_BASE}</p>
              </div>
              {health === null || checking ? (
                <Badge>Checking…</Badge>
              ) : health.ok ? (
                <Badge tone="success" dot>Connected · {health.ms} ms</Badge>
              ) : (
                <Badge tone="danger" dot>Unreachable</Badge>
              )}
            </div>
            <dl className="grid gap-3 text-[13px] sm:grid-cols-3">
              <div><dt className="text-2xs text-subtle">Latest block</dt><dd className="tabular mt-0.5">{health?.block ? formatNumber(health.block, false) : "—"}</dd></div>
              <div><dt className="text-2xs text-subtle">Last checked</dt><dd className="mt-0.5">{health ? timeAgo(health.at) : "—"}</dd></div>
              <div><Button size="sm" onClick={check} disabled={checking}>Check again</Button></div>
            </dl>
          </div>
        </Panel>
        <Panel title="Alerts">
          <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13px]">Alert threshold</p>
              <p className="mt-0.5 text-xs text-muted">Watched-wallet movements at or above this value raise an alert.</p>
            </div>
            <Select label="Alert threshold" value={String(minUsd)} onChange={(v) => setMin(Number(v))} className="w-36" options={[{ value: "1000", label: "$1K" }, { value: "10000", label: "$10K" }, { value: "100000", label: "$100K" }, { value: "1000000", label: "$1M" }]} />
          </div>
        </Panel>
        <Panel title="Saved data">
          <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13px]">Watchlists and history</p>
              <p className="mt-0.5 text-xs text-muted">Stored only in this browser. Nothing is sent to a SENTINEL server.</p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setLists(DEFAULT_WATCHLISTS);
                setRecent([]);
                setCleared(true);
              }}
            >
              <Trash2 className="size-3.5" /> {cleared ? "Cleared" : "Clear saved data"}
            </Button>
          </div>
        </Panel>
      </PageBody>
    </>
  );
}
