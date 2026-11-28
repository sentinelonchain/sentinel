"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Check, Info, ShieldAlert, X } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app/app-shell";
import { EntityBadge, ExplorerLink, TokenMark, TxLink, WalletCell } from "@/components/app/cells";
import { PairedBars, ShareBar } from "@/components/charts/charts";
import { Badge, Button, CopyButton, InfoTip, inputClass, Panel, RiskBadge, SourceBadge } from "@/components/ui/primitives";
import { EmptyState, ErrorState, LoadingRows, Skeleton } from "@/components/ui/states";
import { getTokenRisk, getTokens } from "@/lib/chain/intel";
import { pushRecent } from "@/lib/store";
import { ShareRiskCard } from "@/components/app/share-card";
import { BubbleMap } from "@/components/app/bubble-map";
import { DataTable } from "@/components/ui/data";
import { Value } from "@/components/app/cells";
import type { Trader } from "@/lib/types";
import { SITE } from "@/lib/site";
import { BadgeCheck, ShieldX } from "lucide-react";
import { ADDRESS_RE, cn, formatAmount, formatDate, formatNumber, formatUsd, RISK_LABEL, shortAddr, timeAgo } from "@/lib/format";
import { useAsync } from "@/lib/use-async";
import type { RiskLevel, TokenRiskReport } from "@/lib/types";

export function RiskView() {
  const params = useSearchParams();
  const contract = params.get("contract") ?? "";
  return (
    <>
      <PageHeader
        title="Risk Analysis"
        description="Token and contract intelligence: concentration, liquidity, permissions and creator behaviour."
        meta={<SourceBadge />}
        actions={contract ? <div className="w-full sm:w-[28rem]"><ContractForm initial="" compact /></div> : undefined}
      />
      {contract ? <RiskReport key={contract} contract={contract} /> : <RiskStart />}
    </>
  );
}

function ContractForm({ initial = "", compact }: { initial?: string; compact?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    if (!ADDRESS_RE.test(v)) return setError("Token contracts are 42-character addresses starting with 0x.");
    setError(null);
    router.push(`/app/risk?contract=${v.toLowerCase()}`);
  };
  return (
    <form onSubmit={submit} noValidate>
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          aria-label="Token contract address"
          aria-invalid={!!error}
          placeholder="Token contract address (0x…)"
          spellCheck={false}
          className={cn(inputClass, "font-mono text-[13px]", !compact && "h-11", error && "border-danger/60")}
        />
        <Button type="submit" variant="primary" size={compact ? "md" : "lg"}>Analyze</Button>
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </form>
  );
}

function RiskStart() {
  const res = useAsync(() => getTokens(), []);
  return (
    <PageBody>
      <div className="mx-auto max-w-2xl py-10 sm:py-16">
        <p className="eyebrow mb-3">Contract intelligence</p>
        <h2 className="text-2xl font-semibold tracking-tight">Assess a token before you touch it</h2>
        <p className="mt-2 text-sm text-muted">Enter a token contract to review holder concentration, pool liquidity, ownership, contract permissions and creator holdings.</p>
        <div className="mt-6"><ContractForm /></div>
        <p className="eyebrow mt-10 mb-3">Most held tokens on Robinhood Chain</p>
        <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-card">
          {res.status === "error" ? (
            <ErrorState error={res.error} onRetry={res.reload} className="py-8" />
          ) : !res.data ? (
            <LoadingRows rows={4} />
          ) : res.data.items.length === 0 ? (
            <EmptyState title="No tokens indexed yet" className="py-8" />
          ) : (
            res.data.items.slice(0, 6).map((t) => (
              <Link key={t.address} href={`/app/risk?contract=${t.address}`} className="group flex items-center gap-3 px-4 py-3.5 hover:bg-raised/60">
                <TokenMark symbol={t.symbol} icon={t.iconUrl} size={24} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px]">{t.name} <span className="text-muted">{t.symbol}</span></span>
                  <span className="block truncate font-mono text-2xs text-subtle">{t.address}</span>
                </span>
                {t.holders !== null && <span className="hidden text-xs text-muted sm:inline">{formatNumber(t.holders)} holders</span>}
                <ArrowRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-fg" />
              </Link>
            ))
          )}
        </div>
      </div>
    </PageBody>
  );
}

const LEVEL_COLOR: Record<RiskLevel, string> = { low: "var(--color-success)", medium: "var(--color-warning)", high: "var(--color-danger)", critical: "var(--color-danger)" };

function ScoreGauge({ score, level }: { score: number; level: RiskLevel }) {
  const segments = 40;
  return (
    <div>
      <div className="flex items-end gap-3">
        <span className="tabular text-4xl font-semibold tracking-tight">{score}</span>
        <span className="pb-1.5 text-sm text-muted">/ 100</span>
        <RiskBadge level={level} className="mb-2 ml-auto" />
      </div>
      <div className="mt-3 flex gap-[3px]" aria-hidden>
        {Array.from({ length: segments }, (_, i) => {
          const filled = i < Math.round((score / 100) * segments);
          const zone: RiskLevel = i < 14 ? "low" : i < 24 ? "medium" : i < 32 ? "high" : "critical";
          return <span key={i} className="h-2 flex-1 rounded-[1px]" style={{ background: filled ? LEVEL_COLOR[zone] : "var(--color-bg-2)", opacity: filled ? (zone === "critical" ? 1 : 0.85) : 1 }} />;
        })}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-2xs text-subtle">
        <span>0</span><span>35</span><span>60</span><span>80</span><span>100</span>
      </div>
    </div>
  );
}

function RiskReport({ contract }: { contract: string }) {
  const valid = ADDRESS_RE.test(contract);
  const res = useAsync(() => getTokenRisk(contract), [contract], valid);
  useEffect(() => {
    if (res.status === "success" && res.data) pushRecent({ address: res.data.token.address, kind: "token", label: `${res.data.token.name} (${res.data.token.symbol})` });
  }, [res.status, res.data]);

  if (!valid)
    return (
      <PageBody>
        <Panel><ErrorState title="Invalid contract address" error={new Error("Token contracts are 42-character addresses starting with 0x.")} /></Panel>
      </PageBody>
    );
  if (res.status === "error")
    return (
      <PageBody>
        <Panel><ErrorState title="Couldn't analyze this contract" error={res.error} onRetry={res.reload} /></Panel>
      </PageBody>
    );
  if (res.status === "success" && !res.data)
    return (
      <PageBody>
        <Panel>
          <EmptyState icon={<ShieldAlert className="size-4.5" strokeWidth={1.6} />} title="No token found at this address" description="This address is not an ERC-20 token on Robinhood Chain. If it is a wallet, open it in the Wallet Tracker." action={<Link href={`/app/wallet?q=${contract}`} className="text-xs text-accent hover:underline">Open as wallet</Link>} />
        </Panel>
      </PageBody>
    );
  if (!res.data)
    return (
      <PageBody>
        <div role="status" aria-label="Analyzing contract" className="space-y-5">
          <p className="font-mono text-xs text-muted">Reading contract {shortAddr(contract, 10, 6)} · checking source and permissions · tracing holders…</p>
          <div className="grid gap-5 lg:grid-cols-3"><Skeleton className="h-48" /><Skeleton className="h-48 lg:col-span-2" /></div>
          <Skeleton className="h-80" />
        </div>
      </PageBody>
    );

  const r: TokenRiskReport = res.data;
  const t = r.token;
  const PALETTE = ["var(--color-accent)", "#2fa874", "var(--color-success)", "var(--color-subtle)", "#1e2a25"];
  const maxHolder = Math.max(0.0001, ...r.holders.map((h) => h.pct));

  return (
    <PageBody>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <TokenMark symbol={t.symbol} icon={t.iconUrl} size={40} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight">{t.name}</h2>
              <span className="text-sm text-muted">{t.symbol}</span>
              {r.contract.verified ? <Badge tone="success" dot>Verified source</Badge> : <Badge tone="danger" dot>Unverified source</Badge>}
            </div>
            <OfficialStatus address={t.address} name={t.name} symbol={t.symbol} />
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted">
              <span className="flex items-center gap-1">{t.address}<CopyButton value={t.address} label="Copy contract" /></span>
              <ExplorerLink address={t.address} />
            </p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-3">
        <ShareRiskCard report={r} />
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-[13px]">
          {[
            ["Price", t.priceUsd === null ? "No price" : formatUsd(t.priceUsd, { compact: false })],
            ["Market cap", t.marketCapUsd ? formatUsd(t.marketCapUsd) : "—"],
            ["Holders", t.holders === null ? "—" : formatNumber(t.holders)],
            ["Supply", t.totalSupply === null ? "—" : formatAmount(t.totalSupply)],
            ["Transfers 24h", `${r.transfers24h}${r.transfers24h >= 100 ? "+" : ""}`],
          ].map(([k, v]) => (
            <div key={k as string}>
              <dt className="text-2xs text-subtle">{k}</dt>
              <dd className="tabular mt-0.5">{v}</dd>
            </div>
          ))}
        </dl>
        </div>
      </div>

      <p className="flex gap-2.5 rounded-lg border border-line bg-bg-2 px-4 py-3 text-xs leading-relaxed text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0 text-accent" />
        This is an automated heuristic assessment of live on-chain signals. It is not a security audit, does not verify that contract code is correct, and is not investment advice.
      </p>

      {/* Score + indicators */}
      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Panel title={<>Risk assessment <InfoTip content="Average of indicator severities, scaled to 0–100. A higher number means more risk indicators are present." /></>}>
          <div className="p-4">
            <ScoreGauge score={r.score} level={r.level} />
            <div className="mt-5 space-y-2 border-t border-line-soft pt-4">
              {(["critical", "high", "medium", "low"] as RiskLevel[]).map((l) => {
                const n = r.indicators.filter((i) => i.level === l).length;
                return (
                  <div key={l} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-muted"><span className="size-1.5 rounded-full" style={{ background: LEVEL_COLOR[l] }} />{RISK_LABEL[l]}</span>
                    <span className="tabular">{n} indicator{n === 1 ? "" : "s"}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </Panel>

        <Panel title="Indicators" description="Each signal, what it measures and why it matters">
          <ul className="divide-y divide-line-soft">
            {[...r.indicators].sort((a, b) => ["critical", "high", "medium", "low"].indexOf(a.level) - ["critical", "high", "medium", "low"].indexOf(b.level)).map((i) => (
              <li key={i.id} className="grid gap-x-6 gap-y-1 px-4 py-3.5 md:grid-cols-[200px_minmax(0,1fr)_90px]">
                <div>
                  <p className="text-[13px] text-fg">{i.label}</p>
                  <p className="mt-0.5 font-mono text-2xs text-muted">{i.value}</p>
                </div>
                <div className="text-xs leading-relaxed">
                  <p className="text-muted">{i.detail}</p>
                  <p className="mt-1 text-subtle"><span className="text-muted">Why it matters:</span> {i.why}</p>
                </div>
                <div className="md:text-right"><RiskBadge level={i.level} /></div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {/* Bubble map + traders */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel title={<>Holder bubble map <InfoTip content="Top 40 holders sized by share of supply. Red dashed lines join holders that sent this token to each other in recent transfers, a common sign of one person spreading supply across wallets." /></>} description="Hover a bubble to see its links · click to investigate" bodyClassName="overflow-hidden rounded-b-lg">
          <BubbleMap report={r} />
        </Panel>
        <TopTraders report={r} />
      </div>

      {/* Holders + contract */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={<>Top holders <InfoTip content="Largest holders by share of total supply. Pools and burn addresses are shown but excluded from the concentration figure." /></>} description={`Top 10 wallets (excl. pools, contracts and burns) hold ${r.top10Pct.toFixed(1)}%`}>
          {r.distribution.length > 0 && (
            <>
              <div className="flex h-2 overflow-hidden border-b border-line-soft" aria-hidden>
                {r.distribution.map((d, i) => <span key={d.bucket} style={{ width: `${d.pct}%`, background: PALETTE[i % PALETTE.length] }} />)}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line-soft px-4 py-2.5">
                {r.distribution.map((d, i) => (
                  <span key={d.bucket} className="flex items-center gap-1.5 text-2xs text-muted">
                    <span className="size-1.5 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                    {d.bucket} <span className="tabular text-fg">{d.pct.toFixed(1)}%</span>
                  </span>
                ))}
              </div>
            </>
          )}
          {r.holders.length === 0 ? (
            <EmptyState title="No holders found" className="py-10" />
          ) : (
            <ol className="divide-y divide-line-soft">
              {r.holders.slice(0, 20).map((h, i) => (
                <li key={h.address + i} className="grid grid-cols-[20px_minmax(0,1fr)_minmax(60px,120px)_60px] items-center gap-3 px-4 py-2.5">
                  <span className="tabular font-mono text-2xs text-subtle">{i + 1}</span>
                  <span className="flex min-w-0 items-center gap-2">
                    <WalletCell wallet={h} />
                    {h.address === r.creator.address ? <Badge tone="warning">Creator</Badge> : h.entity !== "wallet" ? <EntityBadge entity={h.entity} /> : h.isContract ? <Badge>Contract</Badge> : null}
                  </span>
                  <ShareBar pct={(h.pct / maxHolder) * 100} tone={h.address === r.creator.address ? "danger" : h.entity === "dex" ? "muted" : "accent"} />
                  <span className="tabular text-right text-xs">{h.pct < 0.01 ? "<0.01" : h.pct.toFixed(2)}%</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <div className="min-w-0 space-y-5">
          <Panel title="Contract ownership & permissions" description={r.contract.verified ? `Verified as ${r.contract.name ?? "contract"}` : "Source not verified: functions cannot be checked"}>
            <ul className="grid gap-px bg-line sm:grid-cols-2">
              {[
                { k: "Source code verified", ok: r.contract.verified },
                { k: r.contract.renounced === null ? "Ownership: unknown" : "Ownership renounced", ok: r.contract.renounced === true, unknown: r.contract.renounced === null },
                { k: "No mint function", ok: r.contract.verified && !r.contract.functions.mint, unknown: !r.contract.verified },
                { k: "Not upgradeable", ok: !r.contract.proxy },
                { k: "Cannot pause transfers", ok: r.contract.verified && !r.contract.functions.pause, unknown: !r.contract.verified },
                { k: "No blacklist function", ok: r.contract.verified && !r.contract.functions.blacklist, unknown: !r.contract.verified },
                { k: "No fee-setting function", ok: r.contract.verified && !r.contract.functions.fees, unknown: !r.contract.verified },
              ].map((c) => (
                <li key={c.k} className="flex items-center gap-2.5 bg-card px-4 py-2.5 text-xs">
                  {c.unknown ? <Info className="size-3.5 text-subtle" /> : c.ok ? <Check className="size-3.5 text-success" /> : <X className="size-3.5 text-danger" />}
                  <span className={c.ok ? "text-muted" : "text-fg"}>{c.k}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-xs">
              <span className="text-muted">Owner</span>
              {r.contract.owner && !r.contract.renounced ? <WalletCell wallet={{ address: r.contract.owner, entity: "wallet" }} /> : <span className="font-mono text-subtle">{r.contract.renounced ? "Zero address (renounced)" : "Not readable"}</span>}
            </div>
          </Panel>

          <Panel title="Creator wallet" description="The address that deployed this contract">
            {r.creator.address ? (
              <dl className="divide-y divide-line-soft text-[13px]">
                <div className="flex items-center justify-between gap-3 px-4 py-3"><dt className="text-muted">Deployer</dt><dd><WalletCell wallet={{ address: r.creator.address, label: "Creator", entity: "wallet" }} /></dd></div>
                <div className="flex items-center justify-between gap-3 px-4 py-3"><dt className="text-muted">Deployer transactions</dt><dd className="tabular">{r.creator.txCount === null ? "—" : formatNumber(r.creator.txCount, false)}</dd></div>
                <div className="flex items-center justify-between gap-3 px-4 py-3"><dt className="text-muted">First transfer</dt><dd>{r.creator.createdAt ? `${formatDate(r.creator.createdAt)} · ${timeAgo(r.creator.createdAt)}` : "Not in scanned history"}</dd></div>
                {r.creator.creationTx && <div className="flex items-center justify-between gap-3 px-4 py-3"><dt className="text-muted">Creation transaction</dt><dd><TxLink hash={r.creator.creationTx} /></dd></div>}
                <div className="px-4 py-3">
                  <Link href={`/app/graph?q=${r.creator.address}`} className="inline-flex items-center gap-1 text-xs text-accent hover:underline">Map the creator's connections <ArrowRight className="size-3" /></Link>
                </div>
              </dl>
            ) : (
              <EmptyState title="Creator not reported" description="The explorer did not report a deployer for this contract." className="py-10" />
            )}
          </Panel>
        </div>
      </div>

      {/* Pools + trading */}
      <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        <Panel title={<>Liquidity pools <InfoTip content="DEX pool contracts among the top holders. Lock status of LP tokens is not verified." /></>}>
          {r.pools.length === 0 ? (
            <EmptyState title="No pool among top holders" description="No recognised DEX pool holds this token among the largest holders. Selling may have high price impact." className="py-10" />
          ) : (
            <ul className="divide-y divide-line-soft">
              {r.pools.map((p) => (
                <li key={p.address} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <WalletCell wallet={{ address: p.address, label: p.label, entity: "dex" }} />
                    <span className="tabular text-[13px] font-medium">{p.pct.toFixed(2)}%</span>
                  </div>
                  <ShareBar pct={Math.min(100, p.pct * 3)} tone="muted" className="mt-2" />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Transfer activity" description={`Token transfers per hour · last 24 hours${t.priceUsd !== null ? " · USD volume" : ""}`}>
          <div className="px-2 pt-3 pb-1 sm:px-3">
            {r.trading.every((b) => b.count === 0) ? (
              <EmptyState title="No transfers in the last 24 hours" className="py-10" />
            ) : (
              <PairedBars
                data={r.trading}
                a={{ key: "count", label: "Transfers", color: "var(--color-accent)" }}
                b={{ key: "volume", label: t.priceUsd !== null ? "Volume (USD)" : `Volume (${t.symbol})`, color: "var(--color-muted)" }}
                formatY={(v) => formatNumber(v)}
                formatX={(s) => `${String(new Date(s).getUTCHours()).padStart(2, "0")}h`}
                height={210}
              />
            )}
          </div>
        </Panel>
      </div>
    </PageBody>
  );
}

/** Identity check: is this the official SENTINEL contract, or something using its name? */
function OfficialStatus({ address, name, symbol }: { address: string; name: string; symbol: string }) {
  const official = address.toLowerCase() === SITE.token.address.toLowerCase();
  const lookalike = !official && /sentinel/i.test(`${name} ${symbol}`);
  if (official)
    return (
      <div className="mt-3 flex max-w-xl items-start gap-2.5 rounded-lg border border-accent/35 bg-accent/[0.06] px-3.5 py-2.5">
        <BadgeCheck className="mt-0.5 size-4 shrink-0 text-accent" />
        <p className="text-xs leading-relaxed text-muted">
          <span className="font-semibold text-accent">Official {SITE.token.ticker} contract.</span> This is the contract address published by the SENTINEL team on {SITE.xHandle} and this website. Its risk score is calculated exactly like every other token&apos;s.
        </p>
      </div>
    );
  if (lookalike)
    return (
      <div className="mt-3 flex max-w-xl items-start gap-2.5 rounded-lg border border-danger/40 bg-danger/[0.07] px-3.5 py-2.5">
        <ShieldX className="mt-0.5 size-4 shrink-0 text-danger" />
        <p className="text-xs leading-relaxed text-muted">
          <span className="font-semibold text-danger">Not the official {SITE.token.ticker} token.</span> This contract uses the SENTINEL name but is not the address published by the team. The official contract is{" "}
          <Link href={`/app/risk?contract=${SITE.token.address}`} className="font-mono text-fg underline decoration-line underline-offset-2">{SITE.token.address.slice(0, 10)}…{SITE.token.address.slice(-6)}</Link>.
        </p>
      </div>
    );
  return null;
}

function TopTraders({ report: r }: { report: TokenRiskReport }) {
  const [side, setSide] = useState<"buyers" | "sellers">("buyers");
  const rows = r.traders[side];
  return (
    <Panel
      title={<>Top {side} · 24h <InfoTip content="Wallets that received this token from (bought) or sent it to (sold) a liquidity pool in the last 24 hours, within the latest transfers SENTINEL scanned." /></>}
      description={`From the latest ${r.traders.window} transfers`}
      actions={
        <div role="radiogroup" aria-label="Side" className="inline-flex rounded-md border border-line bg-bg-2 p-0.5">
          {(["buyers", "sellers"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={side === k} onClick={() => setSide(k)} className={cn("h-7 rounded-[5px] px-2.5 text-xs font-medium capitalize transition-colors", side === k ? (k === "buyers" ? "bg-success/15 text-success" : "bg-danger/15 text-danger") : "text-muted hover:text-fg")}>
              {k}
            </button>
          ))}
        </div>
      }
    >
      <DataTable<Trader>
        caption={`Top ${side}`}
        rows={rows}
        dense
        rowKey={(x) => x.address}
        initialSort={{ key: "amt", dir: "desc" }}
        empty={<EmptyState title={`No pool ${side} in the last 24h`} description="No transfers to or from a recognised liquidity pool were found in recent activity." className="py-10" />}
        columns={[
          { key: "w", header: "Wallet", render: (x) => <WalletCell wallet={{ address: x.address, label: x.label, entity: "wallet" }} /> },
          { key: "n", header: "Trades", align: "right", sortValue: (x) => x.trades, render: (x) => x.trades },
          { key: "amt", header: "Amount", align: "right", sortValue: (x) => x.amount, render: (x) => <span className="flex flex-col items-end leading-tight"><span className={side === "buyers" ? "text-success" : "text-danger"}>{formatAmount(x.amount)}</span><Value usd={x.valueUsd} className="text-2xs text-subtle" /></span> },
          { key: "last", header: "Last", align: "right", sortValue: (x) => x.last, render: (x) => <span className="font-mono text-xs text-muted">{timeAgo(x.last)}</span> },
        ]}
      />
    </Panel>
  );
}
