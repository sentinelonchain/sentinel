"use client";

import Link from "next/link";
import { SiteFooter, SiteNav } from "@/components/landing/site-chrome";
import { Badge } from "@/components/ui/primitives";

const SECTIONS = [
  { id: "start", title: "Getting started" },
  { id: "data", title: "Data sources" },
  { id: "methodology", title: "Risk methodology" },
  { id: "graph", title: "Relationship graph" },
  { id: "api", title: "API" },
];

function Code({ children }: { children: string }) {
  return <code className="rounded border border-line bg-bg-2 px-1 py-0.5 font-mono text-[12px] text-fg">{children}</code>;
}

export function DocsView() {
  return (
    <div className="min-h-dvh bg-bg">
      <SiteNav />
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[200px_minmax(0,720px)]">
        <nav aria-label="Documentation" className="lg:sticky lg:top-24 lg:h-fit">
          <p className="eyebrow mb-3">Documentation</p>
          <ul className="space-y-1">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="block rounded px-2 py-1.5 text-[13px] text-muted transition-colors hover:bg-card hover:text-fg">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <article className="space-y-14 text-[14px] leading-relaxed text-muted [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-fg [&_h3]:mt-6 [&_h3]:text-[15px] [&_h3]:font-medium [&_h3]:text-fg [&_p]:mt-3 [&_section]:scroll-mt-24">
          <header>
            <h1 className="text-3xl font-semibold tracking-tight text-fg">SENTINEL documentation</h1>
            <p className="mt-3">How the platform reads the chain, how it scores risk and what each label means.</p>
          </header>

          <section id="start">
            <h2>Getting started</h2>
            <p>
              Open the <Link className="text-accent hover:underline" href="/app">app</Link> and paste any Robinhood Chain address into the global search, or press <Code>/</Code> to focus it. You can also search tokens and contracts by name. The wallet page opens with holdings, activity, funding source, interactions and risk indicators. From there, <em>Open in graph</em> maps the wallet&apos;s relationships, and <em>Watch</em> adds it to your alerts.
            </p>
          </section>

          <section id="data">
            <h2>Data sources</h2>
            <p>
              Every figure is read live from Robinhood Chain (chain ID 4663) through its official Blockscout explorer API, and every transaction links back to the explorer so it can be checked independently. Responses are cached for a few seconds so the app stays fast without changing what you see.
            </p>
            <p>
              Prices come from the explorer. Tokens without a market price show their raw amount instead of a dollar value and are left out of portfolio totals. Watchlists, alert thresholds and your history are stored only in your browser.
            </p>
            <h3>Coverage</h3>
            <p>
              Wallet analysis reads the most recent 150 transactions and 100 token transfers of an address. When a wallet has more history than that, its age and first funding source are marked as at least that old, and the page says how much was analysed.
            </p>
          </section>

          <section id="methodology">
            <h2>Risk methodology</h2>
            <p>
              Risk scores summarise named indicators: for tokens, holder concentration, holder count, verified source, ownership, privileged functions (mint, pause, blacklist, fee changes), upgradeability, pool liquidity, token age and creator holdings; for wallets, age, funding source, failed transactions, contract deployments and unpriced tokens. Each indicator is rated Low, Medium, High or Critical with a written explanation. The score is the average severity scaled to 0–100.
            </p>
            <h3>What a score is not</h3>
            <p>
              A score is not a security audit, does not verify that contract code is correct and is not investment advice. A low score means fewer warning patterns were detected, not that a token is safe.
            </p>
            <h3>Labels</h3>
            <p>
              Exchanges, pools and bridges are recognised from the names published on the explorer. A transfer out of a pool is counted as a buy and a transfer into a pool as a sell. Unlabelled addresses are shown as wallets.
            </p>
          </section>

          <section id="graph">
            <h2>Relationship graph</h2>
            <p>
              The graph is built from a wallet&apos;s recent transactions and token transfers: who funded it, who it paid, which contracts and exchanges it used, and which wallets it trades with in both directions. SENTINEL then reads the history of the first funder: if that funder sent ETH to other wallets within six hours of funding this one, those wallets are grouped as a suspected cluster, with the reason stated. Clusters indicate possible common control; they do not prove it.
            </p>
          </section>

          <section id="api">
            <h2>API</h2>
            <p>
              A public API is planned. It will expose wallet profiles, graphs, whale events and token reports with the same provenance labels used in the app. No endpoints are live yet.
            </p>
          </section>
        </article>
      </div>
      <SiteFooter />
    </div>
  );
}
