"use client";

import Link from "next/link";
import { ArrowUpRight, Tag } from "lucide-react";
import { useLabels } from "@/lib/labels";
import { cn, ENTITY_LABEL, shortAddr } from "@/lib/format";
import { explorerAddress, explorerTx } from "@/lib/chain/config";
import type { EntityType, MoveType, WalletRef } from "@/lib/types";
import { Badge, type Tone } from "@/components/ui/primitives";

const ENTITY_TONE: Partial<Record<EntityType, Tone>> = {
  exchange: "accent",
  dex: "accent",
  bridge: "neutral",
  contract: "neutral",
  token: "neutral",
};

export function EntityBadge({ entity }: { entity: EntityType }) {
  return <Badge tone={ENTITY_TONE[entity] ?? "neutral"}>{ENTITY_LABEL[entity]}</Badge>;
}

/** Address with optional label. Links to the wallet investigation page. */
export function WalletCell({ wallet, link = true, className }: { wallet: WalletRef; link?: boolean; className?: string }) {
  const { labelOf } = useLabels();
  if (!wallet.address) return <span className="text-muted">{wallet.label ?? "—"}</span>;
  const mine = labelOf(wallet.address);
  const body = (
    <span className={cn("flex min-w-0 flex-col leading-tight", className)}>
      {mine ? (
        <>
          <span className="flex items-center gap-1 truncate text-[13px] text-accent"><Tag className="size-3 shrink-0" />{mine}</span>
          <span className="font-mono text-2xs text-subtle">{wallet.label ? `${wallet.label} · ` : ""}{shortAddr(wallet.address)}</span>
        </>
      ) : wallet.label ? (
        <>
          <span className="truncate text-[13px] text-fg">{wallet.label}</span>
          <span className="font-mono text-2xs text-subtle">{shortAddr(wallet.address)}</span>
        </>
      ) : (
        <span className="font-mono text-[12.5px] text-fg">{shortAddr(wallet.address)}</span>
      )}
    </span>
  );
  if (!link) return body;
  return (
    <Link
      href={`/app/wallet?q=${wallet.address}`}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex max-w-56 rounded-sm transition-colors hover:[&_span]:text-accent"
    >
      {body}
    </Link>
  );
}

export function TxLink({ hash, className }: { hash: string; className?: string }) {
  if (!hash) return <span className="text-subtle">—</span>;
  return (
    <a
      href={explorerTx(hash)}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={cn("inline-flex items-center gap-0.5 font-mono text-2xs text-subtle transition-colors hover:text-accent", className)}
      title="View on the Robinhood Chain explorer"
    >
      {shortAddr(hash, 6, 4)} <ArrowUpRight className="size-3" />
    </a>
  );
}

export function ExplorerLink({ address, label = "Explorer" }: { address: string; label?: string }) {
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-fg">
      {label} <ArrowUpRight className="size-3" />
    </a>
  );
}

export const TX_TYPE: Record<MoveType, { label: string; tone: Tone }> = {
  buy: { label: "Buy", tone: "success" },
  sell: { label: "Sell", tone: "danger" },
  transfer: { label: "Transfer", tone: "neutral" },
  liquidity_add: { label: "LP add", tone: "accent" },
  liquidity_remove: { label: "LP remove", tone: "warning" },
  exchange_in: { label: "CEX inflow", tone: "neutral" },
  exchange_out: { label: "CEX outflow", tone: "neutral" },
  mint: { label: "Mint", tone: "accent" },
  burn: { label: "Burn", tone: "warning" },
};

export function TxTypeBadge({ type }: { type: MoveType }) {
  const t = TX_TYPE[type];
  return (
    <Badge tone={t.tone} dot>
      {t.label}
    </Badge>
  );
}

export function TokenMark({ symbol, size = 20, icon }: { symbol: string; size?: number; icon?: string | null }) {
  if (icon) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={icon} alt="" width={size} height={size} className="shrink-0 rounded-full border border-line bg-bg-2" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-bg-2 font-mono font-medium text-muted"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {symbol.slice(0, 2)}
    </span>
  );
}

/** USD value, or the token amount when the token has no price. */
export function Value({ usd, amount, symbol, className }: { usd: number | null; amount?: number; symbol?: string; className?: string }) {
  if (usd !== null) {
    const v = Math.abs(usd);
    const s = v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `$${(v / 1e3).toFixed(1)}K` : `$${v.toLocaleString("en-US", { maximumFractionDigits: v < 1 ? 4 : 2 })}`;
    return <span className={className}>{s}</span>;
  }
  return <span className={cn("text-muted", className)} title="This token has no market price on the explorer">{amount !== undefined ? `${amount.toLocaleString("en-US", { maximumSignificantDigits: 5 })} ${symbol ?? ""}` : "—"}</span>;
}
