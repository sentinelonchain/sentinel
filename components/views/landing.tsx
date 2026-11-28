"use client";

import Link from "next/link";
import { Skeleton } from "@/components/ui/states";
import { getGraph, getMovements, getStats } from "@/lib/chain/intel";
import { useAsync, usePolling } from "@/lib/use-async";
import { ArrowRight, ArrowUpRight, Bell, Coins, FileCheck2, Fingerprint, ScanSearch, Scale, Share2, ShieldAlert, Waves } from "lucide-react";
import { RelationshipGraph } from "@/components/graph/relationship-graph";
import { Globe } from "@/components/brand/globe";
import { LogoMark } from "@/components/brand/logo";
import { ProductPreview } from "@/components/landing/product-preview";
import { SiteFooter, SiteNav, XLogo } from "@/components/landing/site-chrome";
import { TokenCA } from "@/components/landing/token-ca";
import { Badge, ButtonLink } from "@/components/ui/primitives";
import { formatNumber } from "@/lib/format";
import { SITE } from "@/lib/site";

const MODULES = [
  { icon: ScanSearch, title: "Wallet investigation", body: "Holdings, history, token entries, funding source, counterparties and risk indicators for any address.", href: "/app/wallet" },
  { icon: Share2, title: "Relationship graph", body: "Map funders, receivers, contracts and suspected clusters around any address. Inspect every edge.", href: "/app/graph" },
  { icon: Waves, title: "Whale tracking", body: "Large buys, sells, liquidity moves and exchange flows, filterable by chain, token, size and wallet type.", href: "/app/whales" },
  { icon: ShieldAlert, title: "Token risk analysis", body: "Holder concentration, liquidity locks, contract permissions and creator history, each with its reasoning.", href: "/app/risk" },
  { icon: Coins, title: "Token intelligence", body: "Every token on Robinhood Chain with price, holders and supply, linked straight to a full risk analysis.", href: "/app/tokens" },
  { icon: Bell, title: "Alerts & watchlists", body: "Follow wallets that matter and get notified when they move, deploy or interact with flagged contracts.", href: "/app/alerts" },
];

const PRINCIPLES = [
  { icon: Fingerprint, title: "Every number is on-chain", body: "Each figure is read live from Robinhood Chain and links back to the explorer, so anyone can check the transaction behind it." },
  { icon: Scale, title: "Indicators, not accusations", body: "Risk scores are built from named signals with an explanation for each. You see the evidence, then make the call." },
  { icon: FileCheck2, title: "Not an audit, and never framed as one", body: "Heuristics surface patterns worth reviewing. They do not certify contract safety, and SENTINEL says so wherever a score appears." },
];

const CODE = `GET /v1/wallets/{address}/graph?depth=2

{
  "root": "0x…",
  "chain": 4663,
  "nodes": 22,
  "clusters": [{
    "id": "C-1",
    "wallets": 5,
    "confidence": 0.82,
    "reason": "common_funder, same_block_entries"
  }]
}`;

export function LandingView() {
  const stats = usePolling(getStats, 30_000);
  return (
    <div className="min-h-dvh bg-bg">
      <SiteNav />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-line">
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_50%_0%,#0a1a14,transparent_70%)]" />
          <div className="relative mx-auto flex max-w-7xl flex-col items-center px-5 pt-20 text-center sm:px-8 sm:pt-24">
            <Link href="/app/risk" className="mb-8 inline-flex items-center gap-2 rounded-full border border-accent/35 bg-accent/[0.06] py-1 pr-3 pl-1 text-xs text-fg transition-colors hover:bg-accent/[0.12]">
              <span className="rounded-full bg-accent px-2 py-0.5 text-2xs font-semibold text-bg">New</span>
              Shareable risk cards: post any token&apos;s risk check to X
              <ArrowRight className="size-3 text-accent" />
            </Link>
            <LogoMark glow className="size-20 sm:size-24" />
            <p className="mt-8 font-display text-xs font-medium tracking-[0.42em] text-muted sm:text-[13px]">MONITOR · TRACK · ANALYZE</p>
            <h1 className="mt-6 max-w-4xl text-[2.75rem] leading-[1.02] font-semibold tracking-[-0.035em] text-fg sm:text-6xl lg:text-7xl">
              {SITE.tagline}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">{SITE.description}</p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <ButtonLink href="/app" variant="accent" size="lg">
                Launch App <ArrowRight className="size-4" />
              </ButtonLink>
              <ButtonLink href="/#intelligence" size="lg">
                Explore Intelligence
              </ButtonLink>
            </div>
            <TokenCA className="mt-7" />
          </div>
          <div className="relative -mt-4">
            <Globe height={380} className="block [mask-image:linear-gradient(to_bottom,black_55%,transparent)]" />
          </div>
          <div className="relative mx-auto -mt-40 max-w-7xl px-5 pb-20 sm:px-8">
            <ProductPreview />
          </div>
        </section>

        {/* Stats */}
        <section aria-labelledby="stats-label" className="border-b border-line">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid grid-cols-2 lg:grid-cols-4">
              {[
                ["Transactions on Robinhood Chain", stats.data?.totalTransactions, (v: number) => formatNumber(v)],
                ["Transactions today", stats.data?.transactionsToday, (v: number) => formatNumber(v, false)],
                ["Addresses", stats.data?.totalAddresses, (v: number) => formatNumber(v)],
                ["Average block time", stats.data?.averageBlockTimeMs, (v: number) => (v < 1000 ? `${Math.round(v)} ms` : `${(v / 1000).toFixed(1)} s`)],
              ].map(([k, v, f], i) => (
                <div key={k as string} className={`py-9 ${i % 2 === 1 ? "pl-6 sm:pl-8" : "pr-6"} ${i > 0 ? "lg:border-l lg:border-line lg:pl-8" : ""} ${i < 2 ? "max-lg:border-b max-lg:border-line" : ""} ${i % 2 === 1 ? "max-lg:border-l max-lg:border-line" : ""}`}>
                  {stats.data ? (
                    <p className="tabular text-3xl font-semibold tracking-tight sm:text-4xl">{v === null || v === undefined ? "—" : (f as (n: number) => string)(v as number)}</p>
                  ) : stats.status === "error" ? (
                    <p className="text-3xl font-semibold tracking-tight text-subtle sm:text-4xl">—</p>
                  ) : (
                    <Skeleton className="h-9 w-32" />
                  )}
                  <p className="mt-2 text-[13px] text-muted">{k as string}</p>
                </div>
              ))}
            </div>
            <p id="stats-label" className="flex items-center gap-2 border-t border-line py-3 text-xs text-subtle">
              <Badge tone="success" dot>Live</Badge>
              Read from Robinhood Chain as you load this page. Updates every 30 seconds.
            </p>
          </div>
        </section>

        {/* Platform */}
        <section id="platform" className="scroll-mt-16 border-b border-line">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
            <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr] lg:items-end">
              <div>
                <p className="eyebrow">Platform</p>
                <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Six instruments.<br />One investigation surface.</h2>
              </div>
              <p className="max-w-xl text-[15px] leading-relaxed text-muted lg:justify-self-end">
                Move from a single transaction to the wallet behind it, the wallets behind that one, and the token they were all buying, without changing tools.
              </p>
            </div>
            <div className="mt-14 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
              {MODULES.map((m) => (
                <Link key={m.title} href={m.href} className="group bg-bg p-7 transition-colors hover:bg-bg-2">
                  <m.icon className="size-5 text-muted transition-colors group-hover:text-accent" strokeWidth={1.5} />
                  <h3 className="mt-6 flex items-center gap-1.5 text-[15px] font-medium">
                    {m.title}
                    <ArrowUpRight className="size-3.5 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">{m.body}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Intelligence / graph */}
        <section id="intelligence" className="scroll-mt-16 border-b border-line bg-bg-2">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
            <div className="grid gap-10 lg:grid-cols-[360px_minmax(0,1fr)]">
              <div>
                <p className="eyebrow">Signature capability</p>
                <h2 className="mt-4 text-3xl font-semibold tracking-tight">Follow the money two hops further than anyone else.</h2>
                <p className="mt-5 text-[15px] leading-relaxed text-muted">
                  The relationship graph traces where a wallet&apos;s funds came from, where they went, which contracts it touched and which wallets behave like it. Coordinated wallets are grouped into suspected clusters with a stated confidence and reason.
                </p>
                <ul className="mt-8 space-y-3 border-t border-line pt-6 text-[13px]">
                  {[
                    ["Funding & receiving wallets", "var(--color-success)"],
                    ["Token transfers & contract calls", "#9fd8ff"],
                    ["Shared interactions", "var(--color-warning)"],
                    ["Suspected clusters", "var(--color-danger)"],
                  ].map(([label, color]) => (
                    <li key={label} className="flex items-center gap-3 text-muted">
                      <span className="h-px w-5" style={{ background: color }} />
                      {label}
                    </li>
                  ))}
                </ul>
                <ButtonLink href="/app/graph" className="mt-8">
                  Open the graph <ArrowRight className="size-3.5" />
                </ButtonLink>
              </div>
              <div className="min-w-0 overflow-hidden rounded-lg border border-line">
                <div className="flex items-center justify-between border-b border-line bg-card px-4 py-2.5">
                  <p className="font-mono text-2xs text-muted">Interactive · drag, select nodes · ⌘/Ctrl + scroll to zoom</p>
                  <Badge tone="success" dot>Live</Badge>
                </div>
                <LiveGraph />
              </div>
            </div>
          </div>
        </section>

        {/* Principles */}
        <section className="border-b border-line">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
            <p className="eyebrow">Methodology</p>
            <h2 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight">Evidence first. The verdict stays with you.</h2>
            <div className="mt-14 grid gap-10 md:grid-cols-3">
              {PRINCIPLES.map((p) => (
                <div key={p.title} className="border-t border-line pt-6">
                  <p.icon className="size-5 text-muted" strokeWidth={1.5} />
                  <h3 className="mt-5 text-[15px] font-medium">{p.title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">{p.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* API */}
        <section id="api" className="scroll-mt-16 border-b border-line">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="eyebrow">API</p>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight">The same intelligence, inside your own stack.</h2>
              <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-muted">
                Wallet profiles, relationship graphs, whale events and token risk reports will be available as JSON endpoints, computed from the same live Robinhood Chain data as the app.
              </p>
              <div className="mt-6 flex items-center gap-3">
                <Badge tone="accent">Planned</Badge>
                <span className="text-xs text-subtle">API access is not yet available. The example shows the intended response shape.</span>
              </div>
              <ButtonLink href="/docs" className="mt-8">
                Read the documentation <ArrowRight className="size-3.5" />
              </ButtonLink>
            </div>
            <div className="overflow-hidden rounded-lg border border-line bg-bg-2">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <span className="font-mono text-2xs text-muted">Example response</span>
                <span className="font-mono text-2xs text-subtle">application/json</span>
              </div>
              <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-relaxed text-muted">
                <code>
                  {CODE.split("\n").map((line, i) => (
                    <span key={i} className="block">
                      {i === 0 ? (
                        <>
                          <span className="text-accent">GET</span>
                          <span className="text-fg">{line.slice(3)}</span>
                        </>
                      ) : (
                        line.replace(/"([^"]+)":/g, "\u0000$1\u0001").split(/(\u0000[^\u0001]+\u0001)/).map((part, j) =>
                          part.startsWith("\u0000") ? <span key={j} className="text-fg">&quot;{part.slice(1, -1)}&quot;:</span> : <span key={j}>{part}</span>,
                        )
                      )}
                    </span>
                  ))}
                </code>
              </pre>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section>
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-5 py-20 sm:px-8 md:flex-row md:items-center">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">Start with one address.</h2>
              <p className="mt-3 text-[15px] text-muted">Paste a wallet and see what the chain already knows about it.</p>
              <TokenCA compact className="mt-5 justify-start" />
              <br />
              <a href={SITE.xUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-[13px] text-muted transition-colors hover:text-fg">
                <XLogo className="size-3.5" /> Follow {SITE.xHandle} for launch updates <ArrowUpRight className="size-3.5" />
              </a>
            </div>
            <div className="flex gap-3">
              <ButtonLink href="/app/wallet" variant="primary" size="lg">
                Investigate a wallet <ArrowRight className="size-4" />
              </ButtonLink>
              <ButtonLink href="/app" size="lg">Launch App</ButtonLink>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** Relationship graph of the wallet that moved the most value most recently. */
function LiveGraph() {
  const res = useAsync(async () => {
    const { items } = await getMovements(1);
    const totals = new Map<string, number>();
    for (const m of items) for (const w of [m.from, m.to]) if (w.entity === "wallet" && w.address) totals.set(w.address, (totals.get(w.address) ?? 0) + (m.valueUsd ?? 0) + 1);
    const top = [...totals.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!top) return null;
    return getGraph(top);
  }, []);
  if (res.status === "error" || (res.status === "success" && (!res.data || res.data.nodes.length <= 1)))
    return (
      <div className="flex h-[540px] flex-col items-center justify-center gap-3 bg-bg px-6 text-center">
        <p className="text-sm text-fg">Map any wallet's connections in the app.</p>
        <ButtonLink href="/app/graph" size="sm">Open the graph <ArrowRight className="size-3.5" /></ButtonLink>
      </div>
    );
  if (!res.data)
    return (
      <div className="relative h-[540px]" role="status" aria-label="Building graph">
        <Skeleton className="absolute inset-0 rounded-none opacity-40" />
        <p className="absolute inset-0 flex items-center justify-center font-mono text-xs text-muted">Mapping the most active wallet on Robinhood Chain…</p>
      </div>
    );
  return <RelationshipGraph graph={res.data} height={540} wheelRequiresModifier />;
}
