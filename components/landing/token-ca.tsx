"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { cn } from "@/lib/format";
import { explorerToken } from "@/lib/chain/config";
import { SITE } from "@/lib/site";

/** Contract address pill: copy, explorer and in-app analysis links. */
export function TokenCA({ className, compact }: { className?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const ca = SITE.token.address;
  const copy = () => {
    navigator.clipboard?.writeText(ca).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      },
      () => undefined,
    );
  };
  return (
    <div className={cn("inline-flex max-w-full flex-wrap items-center justify-center gap-2", className)}>
      <div className="flex max-w-full items-center gap-2 rounded-full border border-accent/35 bg-accent/[0.06] py-1 pr-1 pl-3.5">
        <span className="text-xs font-semibold text-accent">{SITE.token.ticker}</span>
        <span className="text-2xs text-subtle">CA</span>
        <span className="truncate font-mono text-[12.5px] text-fg">{compact ? `${ca.slice(0, 8)}…${ca.slice(-6)}` : ca}</span>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? "Contract address copied" : "Copy contract address"}
          className="inline-flex h-7 items-center gap-1.5 rounded-full bg-accent px-3 text-xs font-semibold text-bg transition-colors hover:bg-[#7ff0bb]"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <a href={explorerToken(ca)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-fg">
        Explorer <ArrowUpRight className="size-3" />
      </a>
      <Link href={`/app/risk?contract=${ca}`} className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-fg">
        Analyze in SENTINEL <ArrowUpRight className="size-3" />
      </Link>
    </div>
  );
}
