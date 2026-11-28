"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  Coins,
  LayoutGrid,
  Menu,
  ScanSearch,
  Search,
  Settings,
  Share2,
  ShieldAlert,
  Star,
  Wallet,
  Waves,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Badge, Button, CopyButton, Dot, IconButton, Kbd } from "@/components/ui/primitives";
import { classifyQuery, cn, formatNumber, RISK_TONE, shortAddr, timeAgo } from "@/lib/format";
import { getLatestBlock, search, type SearchHit } from "@/lib/chain/intel";
import { CHAIN } from "@/lib/chain/config";
import { useWatchAlerts } from "@/lib/alerts";
import { useHydrated, useWalletConnection } from "@/lib/wallet";
import { APP_NAV, SITE } from "@/lib/site";

const ICONS = { LayoutGrid, ScanSearch, Waves, Share2, Coins, ShieldAlert, Bell, Star, Settings };

/* ------------------------------ Popover ------------------------------ */

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

function PopoverPanel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("absolute top-full right-0 z-50 mt-2 rounded-lg border border-line bg-card shadow-2xl shadow-black/50", className)}>
      {children}
    </div>
  );
}

/* ------------------------------ Sidebar ------------------------------ */

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { alerts } = useWatchAlerts();
  const openAlerts = alerts.filter((a) => Date.now() - Date.parse(a.move.time) < 86400_000).length;
  return (
    <nav aria-label="Application" className="flex flex-1 flex-col gap-0.5 px-2">
      <p className="eyebrow px-2.5 pt-2 pb-2">Intelligence</p>
      {APP_NAV.map((item, i) => {
        const Icon = ICONS[item.icon];
        const active = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
        return (
          <div key={item.href}>
            {i === 6 && <p className="eyebrow px-2.5 pt-5 pb-2">Workspace</p>}
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors",
                active ? "bg-raised text-fg" : "text-muted hover:bg-card hover:text-fg",
              )}
            >
              <Icon className={cn("size-4", active ? "text-fg" : "text-subtle")} strokeWidth={1.75} />
              <span className="flex-1">{item.label}</span>
              {item.href === "/app/alerts" && openAlerts > 0 && <span className="tabular font-mono text-2xs text-danger">{openAlerts}</span>}
            </Link>
          </div>
        );
      })}
    </nav>
  );
}

function useChainHead() {
  const [head, setHead] = useState<{ height: number; time: string } | null>(null);
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const tick = () =>
      getLatestBlock()
        .then((b) => alive && (setHead(b), setOk(true)))
        .catch(() => alive && setOk(false));
    tick();
    const id = setInterval(tick, 15_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return { head, ok };
}

function SidebarFooter() {
  const { head, ok } = useChainHead();
  return (
    <>
    <Link href={`/app/risk?contract=${SITE.token.address}`} className="mx-3 mt-3 block rounded-md border border-accent/30 bg-accent/[0.05] p-3 transition-colors hover:bg-accent/[0.09]">
      <p className="text-xs font-semibold text-accent">{SITE.token.ticker}</p>
      <p className="mt-1 truncate font-mono text-2xs text-muted">{SITE.token.address}</p>
    </Link>
    <div className="m-3 rounded-md border border-line bg-bg-2 p-3">
      <div className="flex items-center gap-2">
        <Dot tone={ok === false ? "danger" : ok ? "success" : "neutral"} />
        <p className="text-xs font-medium text-fg">{CHAIN.name}</p>
      </div>
      <p className="mt-1.5 font-mono text-2xs leading-relaxed text-muted">
        {ok === false ? "Explorer unreachable · retrying" : head ? `Block ${formatNumber(head.height, false)} · ${timeAgo(head.time)}` : "Connecting…"}
      </p>
    </div>
    </>
  );
}

/* ------------------------------ Global search ------------------------------ */

function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2 || classifyQuery(term).kind === "address") {
      setHits([]);
      return;
    }
    setSearching(true);
    const id = setTimeout(() => {
      search(term)
        .then(setHits)
        .catch(() => setHits([]))
        .finally(() => setSearching(false));
    }, 280);
    return () => clearTimeout(id);
  }, [q]);

  const go = (href: string) => {
    setQ("");
    setHits([]);
    setError(null);
    setFocused(false);
    inputRef.current?.blur();
    router.push(href);
  };
  const hrefFor = (h: SearchHit) => (h.kind === "token" ? `/app/risk?contract=${h.address}` : `/app/wallet?q=${h.address}`);

  const submit = () => {
    const term = q.trim();
    if (!term) return;
    const c = classifyQuery(term);
    if (c.kind === "address") return go(`/app/wallet?q=${c.value}`);
    if (hits[0]) return go(hrefFor(hits[0]));
    setError(searching ? "Still searching…" : "No match. Paste a 0x address, or search a token or contract name.");
  };

  const showPanel = focused && (hits.length > 0 || error || (q.trim().length >= 2 && searching));

  return (
    <div className="relative w-full max-w-md">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" strokeWidth={1.75} />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setError(null);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder="Search address, token or contract"
          aria-label="Search address, token or contract"
          className="h-9 w-full rounded-md border border-line bg-bg-2 pr-10 pl-9 text-[13px] text-fg placeholder:text-subtle transition-colors hover:border-[#2c3c35] focus:border-accent/60 focus:outline-none"
        />
        <span className="absolute top-1/2 right-2.5 hidden -translate-y-1/2 sm:block">
          <Kbd>/</Kbd>
        </span>
      </form>
      {showPanel && (
        <div className="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-lg border border-line bg-card shadow-2xl shadow-black/50">
          {error && <p className="border-b border-line px-3 py-2.5 text-xs text-danger">{error}</p>}
          {searching && !hits.length && <p className="px-3 py-2.5 text-xs text-muted">Searching Robinhood Chain…</p>}
          {hits.length > 0 && (
            <div className="py-1.5">
              {hits.map((h) => (
                <button key={h.kind + h.address} type="button" onMouseDown={() => go(hrefFor(h))} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-raised">
                  <span className="min-w-0 truncate text-[13px] text-fg">
                    {h.title} {h.subtitle && <span className="text-muted">{h.subtitle}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Badge>{h.kind === "token" ? "Token" : h.kind === "contract" ? "Contract" : "Address"}</Badge>
                    <span className="font-mono text-2xs text-subtle">{shortAddr(h.address)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <p className="border-t border-line px-3 py-2 text-2xs text-subtle">Press Enter to open any 0x address</p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Top bar controls ------------------------------ */

function ChainPill() {
  const { head, ok } = useChainHead();
  return (
    <a
      href={CHAIN.explorer}
      target="_blank"
      rel="noreferrer"
      title={head ? `Latest block ${head.height}` : CHAIN.name}
      className="flex h-9 items-center gap-2 rounded-md border border-line bg-bg-2 px-3 text-[13px] text-fg transition-colors hover:border-[#2c3c35]"
    >
      <span className={cn("size-1.5 rounded-full", ok === false ? "bg-danger" : ok ? "bg-success" : "bg-muted")} aria-hidden />
      <span className="hidden sm:inline">{CHAIN.name}</span>
      <span className="sm:hidden">RH</span>
      {head && <span className="hidden font-mono text-2xs text-subtle xl:inline">#{formatNumber(head.height, false)}</span>}
    </a>
  );
}

function Notifications() {
  const pop = usePopover();
  const { alerts, wallets, status } = useWatchAlerts();
  const [seenAt, setSeenAt] = useState(0);
  const unseen = alerts.some((a) => Date.parse(a.move.time) > seenAt && Date.now() - Date.parse(a.move.time) < 86400_000);
  return (
    <div ref={pop.ref} className="relative">
      <IconButton
        label="Notifications"
        className="relative size-9"
        aria-expanded={pop.open}
        onClick={() => {
          pop.setOpen(!pop.open);
          setSeenAt(Date.now());
        }}
      >
        <Bell className="size-4" strokeWidth={1.75} />
        {unseen && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-danger ring-2 ring-bg" />}
      </IconButton>
      {pop.open && (
        <PopoverPanel className="w-[22rem] max-w-[calc(100vw-2rem)]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-medium">Watchlist alerts</p>
            <span className="text-2xs text-subtle">{wallets.length} wallets watched</span>
          </div>
          {wallets.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs leading-relaxed text-muted">Add wallets to a watchlist to get alerts when they move funds.</p>
          ) : status === "loading" ? (
            <p className="px-4 py-6 text-center text-xs text-muted">Checking watched wallets…</p>
          ) : alerts.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-muted">No large movements from watched wallets in the last 7 days.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-line-soft overflow-y-auto">
              {alerts.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <Link href="/app/alerts" onClick={() => pop.setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-raised">
                    <Dot tone={RISK_TONE[a.severity]} className="mt-1.5" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] text-fg">{a.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted">{a.wallet.label ?? shortAddr(a.wallet.address)} · {a.detail}</span>
                    </span>
                    <span className="shrink-0 font-mono text-2xs text-subtle">{timeAgo(a.move.time)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href="/app/alerts" onClick={() => pop.setOpen(false)} className="block border-t border-line px-4 py-2.5 text-center text-xs text-muted hover:text-fg">
            View all alerts
          </Link>
        </PopoverPanel>
      )}
    </div>
  );
}

function WalletConnect() {
  const pop = usePopover();
  const w = useWalletConnection();
  const hydrated = useHydrated();
  const router = useRouter();
  const connected = w.status === "connected" && w.address;

  return (
    <div ref={pop.ref} className="relative">
      <button
        type="button"
        onClick={() => pop.setOpen(!pop.open)}
        aria-expanded={pop.open}
        className="flex h-9 items-center gap-2 rounded-md border border-line bg-bg-2 px-3 text-[13px] text-fg transition-colors hover:border-[#2c3c35]"
      >
        {connected ? (
          <>
            <span className={cn("size-1.5 rounded-full", w.onRobinhood ? "bg-success" : "bg-warning")} aria-hidden />
            <span className="font-mono text-xs">{shortAddr(w.address!, 6, 4)}</span>
          </>
        ) : (
          <>
            <Wallet className="size-4 text-subtle" strokeWidth={1.75} />
            <span className="hidden md:inline">{w.status === "connecting" ? "Connecting…" : "Connect wallet"}</span>
          </>
        )}
      </button>
      {pop.open && (
        <PopoverPanel className="w-80 max-w-[calc(100vw-2rem)]">
          {connected ? (
            <div>
              <div className="border-b border-line p-4">
                <p className="flex items-center gap-2 text-2xs text-subtle">
                  {w.wallet?.icon && <img src={w.wallet.icon} alt="" className="size-4 rounded" />}
                  Connected with {w.wallet?.name}
                </p>
                <p className="mt-1.5 flex items-center gap-1 font-mono text-xs text-fg">
                  {shortAddr(w.address!, 10, 8)} <CopyButton value={w.address!} label="Copy address" />
                </p>
                {w.onRobinhood ? (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-success"><Dot tone="success" /> On {CHAIN.name}</p>
                ) : (
                  <div className="mt-3 rounded-md border border-warning/30 bg-warning/[0.06] p-2.5">
                    <p className="text-xs text-fg">Your wallet is on another network.</p>
                    <Button size="sm" variant="secondary" className="mt-2 w-full" onClick={w.switchChain}>Switch to {CHAIN.name}</Button>
                  </div>
                )}
              </div>
              <div className="py-1.5">
                <button type="button" onClick={() => { pop.setOpen(false); router.push(`/app/wallet?q=${w.address}`); }} className="block w-full px-4 py-2 text-left text-[13px] text-muted hover:bg-raised hover:text-fg">Investigate my wallet</button>
                <button type="button" onClick={() => { pop.setOpen(false); router.push(`/app/graph?q=${w.address}`); }} className="block w-full px-4 py-2 text-left text-[13px] text-muted hover:bg-raised hover:text-fg">Map my connections</button>
                <button type="button" onClick={() => { w.disconnect(); pop.setOpen(false); }} className="block w-full px-4 py-2 text-left text-[13px] text-danger hover:bg-raised">Disconnect</button>
              </div>
              {w.error && <p className="border-t border-line px-4 py-2.5 text-xs text-danger">{w.error}</p>}
            </div>
          ) : (
            <div className="p-4">
              <p className="text-sm font-medium">Connect a wallet</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">SENTINEL only reads your address. It never asks for signatures, approvals or transactions.</p>
              <div className="mt-3 space-y-1.5">
                {!hydrated ? null : w.available.length ? (
                  w.available.map((wl) => (
                    <button
                      key={wl.id}
                      type="button"
                      disabled={w.status === "connecting"}
                      onClick={() => w.connect(wl)}
                      className="flex w-full items-center gap-3 rounded-md border border-line bg-bg-2 px-3 py-2.5 text-left text-[13px] transition-colors hover:border-[#2c3c35] hover:bg-raised disabled:opacity-50"
                    >
                      {wl.icon ? <img src={wl.icon} alt="" className="size-5 rounded" /> : <Wallet className="size-5 text-subtle" strokeWidth={1.5} />}
                      <span className="flex-1">{wl.name}</span>
                      {w.status === "connecting" && <span className="text-2xs text-subtle">Check wallet…</span>}
                    </button>
                  ))
                ) : (
                  <div className="rounded-md border border-line bg-bg-2 p-3 text-xs leading-relaxed text-muted">
                    No browser wallet found. Install{" "}
                    <a href="https://metamask.io/download/" target="_blank" rel="noreferrer" className="text-accent hover:underline">MetaMask</a> or{" "}
                    <a href="https://rabby.io" target="_blank" rel="noreferrer" className="text-accent hover:underline">Rabby</a>, then reload this page. On mobile, open SENTINEL inside your wallet app&apos;s browser.
                  </div>
                )}
              </div>
              {w.error && <p className="mt-3 text-xs text-danger">{w.error}</p>}
            </div>
          )}
        </PopoverPanel>
      )}
    </div>
  );
}

function ProfileMenu() {
  const pop = usePopover();
  return (
    <div ref={pop.ref} className="relative">
      <button
        type="button"
        aria-label="Account menu"
        aria-expanded={pop.open}
        onClick={() => pop.setOpen(!pop.open)}
        className="flex size-9 items-center justify-center rounded-full border border-line bg-raised text-xs font-medium text-fg transition-colors hover:border-[#2c3c35]"
      >
        <Star className="size-3.5" strokeWidth={1.75} />
      </button>
      {pop.open && (
        <PopoverPanel className="w-56 py-1.5">
          <div className="border-b border-line px-3 pt-1.5 pb-3">
            <p className="text-[13px] font-medium">Your workspace</p>
            <p className="text-xs text-muted">Saved in this browser</p>
          </div>
          <div className="py-1">
            <Link href="/app/settings" onClick={() => pop.setOpen(false)} className="block px-3 py-2 text-[13px] text-muted hover:bg-raised hover:text-fg">
              Settings
            </Link>
            <Link href="/app/watchlists" onClick={() => pop.setOpen(false)} className="block px-3 py-2 text-[13px] text-muted hover:bg-raised hover:text-fg">
              Watchlists
            </Link>
            <Link href="/" className="block px-3 py-2 text-[13px] text-muted hover:bg-raised hover:text-fg">
              Back to website
            </Link>
          </div>
        </PopoverPanel>
      )}
    </div>
  );
}

/* ------------------------------ Shell ------------------------------ */

export function AppShell({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = drawer ? "hidden" : "";
  }, [drawer]);

  return (
    <>
      <div className="flex min-h-dvh bg-bg">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-bg lg:flex">
          <Link href="/" className="flex h-14 items-center border-b border-line px-5">
            <Logo />
          </Link>
          <div className="flex flex-1 flex-col overflow-y-auto pt-3">
            <SidebarNav />
            <SidebarFooter />
          </div>
        </aside>

        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <div className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
            <div className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-line bg-bg">
              <div className="flex h-14 items-center justify-between border-b border-line px-4">
                <Logo />
                <IconButton label="Close navigation" onClick={() => setDrawer(false)}>
                  <X className="size-4" />
                </IconButton>
              </div>
              <div className="flex flex-1 flex-col overflow-y-auto pt-3">
                <SidebarNav onNavigate={() => setDrawer(false)} />
                <SidebarFooter />
              </div>
            </div>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-line bg-bg/95 px-3 backdrop-blur-sm sm:gap-3 sm:px-5">
            <IconButton label="Open navigation" className="lg:hidden" onClick={() => setDrawer(true)}>
              <Menu className="size-4.5" />
            </IconButton>
            <GlobalSearch />
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <ChainPill />
              <Notifications />
              <WalletConnect />
              <ProfileMenu />
            </div>
          </header>
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
    </>
  );
}

/* ------------------------------ Page header ------------------------------ */

export function PageHeader({ title, description, actions, meta }: { title: string; description?: ReactNode; actions?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line px-4 py-5 sm:px-6 lg:px-8">
      <div className="min-w-0">
        {meta && <div className="mb-2 flex flex-wrap items-center gap-2">{meta}</div>}
        <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[13px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("space-y-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-6", className)}>{children}</div>;
}
