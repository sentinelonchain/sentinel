"use client";

/*
 * Holder Bubble Map: each top holder is a bubble sized by its share of supply.
 * Lines join holders that have sent this token to each other.
 */
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { cn, shortAddr } from "@/lib/format";
import { useLabels } from "@/lib/labels";
import type { TokenRiskReport } from "@/lib/types";

const W = 760, H = 460;

type Kind = "wallet" | "contract" | "pool" | "creator" | "burn" | "linked";
const COLOR: Record<Kind, { fill: string; stroke: string; label: string }> = {
  wallet: { fill: "rgba(94,230,166,.16)", stroke: "#5EE6A6", label: "Wallet" },
  linked: { fill: "rgba(240,107,117,.16)", stroke: "#F06B75", label: "Linked wallets" },
  creator: { fill: "rgba(230,183,92,.18)", stroke: "#E6B75C", label: "Creator" },
  contract: { fill: "rgba(143,161,153,.12)", stroke: "#8fa199", label: "Contract" },
  pool: { fill: "rgba(159,216,255,.14)", stroke: "#9fd8ff", label: "Liquidity pool" },
  burn: { fill: "rgba(92,107,101,.12)", stroke: "#5c6b65", label: "Burn" },
};

interface Bubble { address: string; label?: string; pct: number; r: number; x: number; y: number; kind: Kind }

function layout(report: TokenRiskReport): Bubble[] {
  const linked = new Set(report.links.flatMap((l) => [l.a, l.b]));
  const top = report.holders.filter((h) => h.pct > 0).slice(0, 40);
  const max = Math.max(...top.map((h) => h.pct), 0.0001);
  const bubbles: Bubble[] = top.map((h, i) => {
    const kind: Kind =
      h.label === "Burn address" ? "burn"
      : h.entity === "dex" ? "pool"
      : h.address === report.creator.address ? "creator"
      : h.isContract ? "contract"
      : linked.has(h.address) ? "linked"
      : "wallet";
    const ang = i * 2.39996; // golden-angle spiral start
    const rad = 14 * Math.sqrt(i) * 2.2;
    return { address: h.address, label: h.label, pct: h.pct, r: Math.max(9, Math.sqrt(h.pct / max) * 82), x: W / 2 + Math.cos(ang) * rad, y: H / 2 + Math.sin(ang) * rad, kind };
  });
  // Relax: pull linked bubbles together, push overlaps apart, keep inside the frame.
  const index = new Map(bubbles.map((b, i) => [b.address, i]));
  for (let it = 0; it < 260; it++) {
    for (const l of report.links) {
      const a = bubbles[index.get(l.a) ?? -1], b = bubbles[index.get(l.b) ?? -1];
      if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, want = a.r + b.r + 18;
      const f = ((d - want) / d) * 0.04;
      a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
    }
    for (let i = 0; i < bubbles.length; i++)
      for (let j = i + 1; j < bubbles.length; j++) {
        const a = bubbles[i], b = bubbles[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + b.r + 4;
        if (d < min) {
          const push = (min - d) / 2;
          const ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
        }
      }
    for (const b of bubbles) {
      b.x += (W / 2 - b.x) * 0.006;
      b.y += (H / 2 - b.y) * 0.006;
      b.x = Math.max(b.r + 4, Math.min(W - b.r - 4, b.x));
      b.y = Math.max(b.r + 4, Math.min(H - b.r - 4, b.y));
    }
  }
  return bubbles;
}

export function BubbleMap({ report }: { report: TokenRiskReport }) {
  const router = useRouter();
  const { labelOf } = useLabels();
  const bubbles = useMemo(() => layout(report), [report]);
  const [hover, setHover] = useState<string | null>(null);
  const byAddr = useMemo(() => new Map(bubbles.map((b) => [b.address, b])), [bubbles]);
  const linkedCount = bubbles.filter((b) => b.kind === "linked").length;
  const linkedPct = bubbles.filter((b) => b.kind === "linked").reduce((s, b) => s + b.pct, 0);
  const h = hover ? byAddr.get(hover) : null;
  const present = (Object.keys(COLOR) as Kind[]).filter((k) => bubbles.some((b) => b.kind === k));

  if (!bubbles.length) return <p className="px-4 py-10 text-center text-sm text-muted">No holder data to map.</p>;

  return (
    <div>
      <div className="relative bg-bg">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Holder bubble map">
          {report.links.map((l) => {
            const a = byAddr.get(l.a), b = byAddr.get(l.b);
            if (!a || !b) return null;
            const lit = !hover || hover === l.a || hover === l.b;
            return <line key={l.a + l.b} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#F06B75" strokeOpacity={lit ? 0.7 : 0.12} strokeWidth={Math.min(4, 1 + l.count * 0.5)} strokeDasharray="4 4" />;
          })}
          {bubbles.map((b) => {
            const c = COLOR[b.kind];
            const dim = hover && hover !== b.address && !report.links.some((l) => (l.a === hover && l.b === b.address) || (l.b === hover && l.a === b.address));
            return (
              <g
                key={b.address}
                transform={`translate(${b.x},${b.y})`}
                className="cursor-pointer"
                opacity={dim ? 0.3 : 1}
                onMouseEnter={() => setHover(b.address)}
                onMouseLeave={() => setHover(null)}
                onClick={() => router.push(`/app/wallet?q=${b.address}`)}
                role="button"
                tabIndex={0}
                aria-label={`${labelOf(b.address) ?? b.label ?? shortAddr(b.address)}: ${b.pct.toFixed(2)}% of supply`}
                onKeyDown={(e) => e.key === "Enter" && router.push(`/app/wallet?q=${b.address}`)}
              >
                <circle r={b.r} fill={c.fill} stroke={c.stroke} strokeWidth={hover === b.address ? 2.5 : 1.4} />
                {b.r > 26 && (
                  <text textAnchor="middle" dy="5" className="pointer-events-none font-mono" fontSize={Math.min(16, b.r / 2.6)} fill="#EEF5F1">
                    {b.pct >= 1 ? b.pct.toFixed(1) : b.pct.toFixed(2)}%
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {h && (
          <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-line bg-raised px-3 py-2 shadow-xl shadow-black/40">
            <p className="text-[13px] text-fg">{labelOf(h.address) ?? h.label ?? shortAddr(h.address, 8, 6)}</p>
            <p className="mt-0.5 font-mono text-2xs text-muted">{h.pct.toFixed(3)}% of supply · {COLOR[h.kind].label}</p>
            {h.kind === "linked" && <p className="mt-1 text-2xs text-danger">Traded this token with another top holder</p>}
            <p className="mt-1 text-2xs text-subtle">Click to investigate</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {present.map((k) => (
            <span key={k} className="flex items-center gap-1.5 text-2xs text-muted">
              <span className={cn("size-2.5 rounded-full border")} style={{ background: COLOR[k].fill, borderColor: COLOR[k].stroke }} />
              {COLOR[k].label}
            </span>
          ))}
        </div>
        <p className={cn("text-xs", linkedCount ? "text-danger" : "text-muted")}>
          {linkedCount ? `${linkedCount} top holders (${linkedPct.toFixed(1)}% of supply) have traded with each other` : "No transfers between top holders in recent activity"}
        </p>
      </div>
    </div>
  );
}
