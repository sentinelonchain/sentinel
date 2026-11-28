"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink, IconButton } from "@/components/ui/primitives";
import { SITE } from "@/lib/site";

const NAV = [
  { href: "/#platform", label: "Platform" },
  { href: "/#intelligence", label: "Intelligence" },
  { href: "/#api", label: "API" },
  { href: "/docs", label: "Documentation" },
];

export function XLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor">
      <path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77L17.75 3Zm-1.08 16.17h1.7L7.4 4.73H5.58l11.1 14.44Z" />
    </svg>
  );
}

export function SiteNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-5 sm:px-8">
        <Link href="/" aria-label="SENTINEL home">
          <Logo />
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="text-[13px] text-muted transition-colors hover:text-fg">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={SITE.xUrl} target="_blank" rel="noreferrer" aria-label={`SENTINEL on X (${SITE.xHandle})`} title={SITE.xHandle} className="hidden size-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-card hover:text-fg sm:inline-flex">
            <XLogo className="size-3.5" />
          </a>
          <ButtonLink href="/app" variant="primary" size="sm" className="hidden sm:inline-flex">
            Launch App
          </ButtonLink>
          <IconButton label={open ? "Close menu" : "Open menu"} className="md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </IconButton>
        </div>
      </div>
      {open && (
        <nav aria-label="Mobile" className="border-t border-line px-5 py-3 md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="block py-2.5 text-sm text-muted hover:text-fg">
              {n.label}
            </Link>
          ))}
          <a href={SITE.xUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 py-2.5 text-sm text-muted hover:text-fg">
            <XLogo className="size-3.5" /> {SITE.xHandle} <ArrowUpRight className="size-3.5" />
          </a>
          <ButtonLink href="/app" variant="primary" className="mt-2 w-full">
            Launch App
          </ButtonLink>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  const cols = [
    { title: "Platform", links: [["Overview", "/app"], ["Wallet Tracker", "/app/wallet"], ["Whale Activity", "/app/whales"], ["Wallet Connections", "/app/graph"], ["Risk Analysis", "/app/risk"]] },
    { title: "Resources", links: [["Documentation", "/docs"], ["Data sources", "/docs#data"], ["Risk methodology", "/docs#methodology"], ["API", "/#api"]] },
    { title: "Follow", links: [[`${SITE.xHandle} on X`, SITE.xUrl], [`${SITE.token.ticker} on explorer`, `https://robinhoodchain.blockscout.com/token/${SITE.token.address}`]] },
  ];
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-muted">On-chain intelligence for investigating wallets, monitoring capital flows and mapping relationships between addresses.</p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="eyebrow">{c.title}</p>
            <ul className="mt-4 space-y-2.5">
              {c.links.map(([label, href]) => (
                <li key={label}>
                  {href.startsWith("http") ? (
                    <a href={href} target="_blank" rel="noreferrer" className="text-[13px] text-muted transition-colors hover:text-fg">{label}</a>
                  ) : (
                    <Link href={href} className="text-[13px] text-muted transition-colors hover:text-fg">{label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-xs text-subtle sm:px-8 md:flex-row md:items-center md:justify-between">
          <p>© 2026 SENTINEL. Analytics for information only. Not financial advice.</p>
          <p className="font-mono">{SITE.token.ticker} CA: {SITE.token.address}</p>
        </div>
      </div>
    </footer>
  );
}
