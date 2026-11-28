"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Crosshair, Maximize2, Minus, Plus, Share2, ScanSearch, X } from "lucide-react";
import { Badge, CopyButton, IconButton, RiskBadge } from "@/components/ui/primitives";
import { cn, formatDate, formatUsd, shortAddr } from "@/lib/format";
import type { EdgeKind, GraphNode, NodeKind, RelationshipGraph as Graph } from "@/lib/types";

/* ------------------------------ Visual language ------------------------------ */

export const NODE_META: Record<NodeKind, { label: string; description: string }> = {
  target: { label: "Investigated wallet", description: "Root of this investigation" },
  funder: { label: "Funding wallet", description: "Sent funds into the investigated wallet or its funders" },
  receiver: { label: "Receiving wallet", description: "Received funds from the investigated wallet" },
  exchange: { label: "Exchange", description: "Labeled centralized exchange address" },
  contract: { label: "Contract", description: "Smart contract the wallet interacted with" },
  cluster: { label: "Suspected cluster", description: "Wallet grouped by shared funding and timing" },
  shared: { label: "Shared interaction", description: "Wallet that used the same contracts or counterparties" },
};

export const EDGE_META: Record<EdgeKind, { label: string; color: string; dash?: string }> = {
  funding: { label: "Funding", color: "var(--color-success)" },
  transfer: { label: "Transfer", color: "#7d8594" },
  token: { label: "Token transfer", color: "#9fd8ff", dash: "5 4" },
  contract: { label: "Contract call", color: "#5d6472", dash: "1.5 3.5" },
  shared: { label: "Shared interaction", color: "var(--color-warning)", dash: "7 5" },
};

const NODE_RADIUS: Record<NodeKind, number> = { target: 17, funder: 11, receiver: 10, exchange: 11, contract: 11, cluster: 9, shared: 7 };

function NodeShape({ node, active }: { node: GraphNode; active: boolean }) {
  const r = NODE_RADIUS[node.kind];
  const stroke = active ? 2 : 1.4;
  switch (node.kind) {
    case "target":
      return (
        <g>
          <circle r={r + 8} fill="none" stroke="var(--color-accent)" strokeOpacity={0.35} strokeDasharray="2 4" />
          <circle r={r} fill="var(--color-bg-2)" stroke="var(--color-accent)" strokeWidth={stroke + 0.3} />
          <rect x={-3.5} y={-3.5} width={7} height={7} rx={1} transform="rotate(45)" fill="var(--color-accent)" />
        </g>
      );
    case "exchange":
      return <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={3} fill="var(--color-bg-2)" stroke="var(--color-fg)" strokeOpacity={0.75} strokeWidth={stroke} />;
    case "contract": {
      const pts = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        return `${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`;
      }).join(" ");
      return <polygon points={pts} fill="var(--color-bg-2)" stroke="var(--color-muted)" strokeWidth={stroke} />;
    }
    case "funder":
      return (
        <g>
          <circle r={r} fill="var(--color-bg-2)" stroke="var(--color-success)" strokeWidth={stroke} />
          <path d={`M${-r * 0.35},0H${r * 0.35}M${r * 0.05},${-r * 0.3}L${r * 0.38},0L${r * 0.05},${r * 0.3}`} stroke="var(--color-success)" strokeWidth={1.2} fill="none" strokeLinecap="round" />
        </g>
      );
    case "cluster":
      return <circle r={r} fill="color-mix(in srgb, var(--color-danger) 12%, var(--color-bg-2))" stroke="var(--color-danger)" strokeWidth={stroke} />;
    case "shared":
      return <circle r={r} fill="var(--color-bg-2)" stroke="var(--color-warning)" strokeOpacity={0.8} strokeWidth={stroke} />;
    default:
      return <circle r={r} fill="var(--color-bg-2)" stroke="#8a919d" strokeWidth={stroke} />;
  }
}

export function NodeGlyph({ kind, size = 16 }: { kind: NodeKind; size?: number }) {
  const r = NODE_RADIUS[kind];
  const box = (r + (kind === "target" ? 9 : 2)) * 2;
  return (
    <svg width={size} height={size} viewBox={`${-box / 2} ${-box / 2} ${box} ${box}`} aria-hidden>
      <NodeShape node={{ kind } as GraphNode} active={false} />
    </svg>
  );
}

/* ------------------------------ Component ------------------------------ */

interface View {
  x: number;
  y: number;
  k: number;
}

type Drag =
  | { type: "pan"; sx: number; sy: number; x0: number; y0: number; moved: boolean }
  | { type: "node"; id: string; sx: number; sy: number; nx: number; ny: number; moved: boolean };

export function RelationshipGraph({
  graph,
  height = 600,
  showInspector = true,
  wheelRequiresModifier = false,
  className,
}: {
  graph: Graph;
  height?: number;
  showInspector?: boolean;
  wheelRequiresModifier?: boolean;
  className?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: height });
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [hover, setHover] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hiddenEdges, setHiddenEdges] = useState<Set<EdgeKind>>(new Set());
  const [legendOpen, setLegendOpen] = useState(false);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    setPositions(Object.fromEntries(graph.nodes.map((n) => [n.id, { x: n.x, y: n.y }])));
    setSelected(null);
  }, [graph]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pos = useCallback((n: GraphNode) => positions[n.id] ?? { x: n.x, y: n.y }, [positions]);
  const nodeById = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const visibleEdges = useMemo(() => graph.edges.filter((e) => !hiddenEdges.has(e.kind)), [graph, hiddenEdges]);

  const neighbors = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of visibleEdges) {
      if (!m.has(e.source)) m.set(e.source, new Set());
      if (!m.has(e.target)) m.set(e.target, new Set());
      m.get(e.source)!.add(e.target);
      m.get(e.target)!.add(e.source);
    }
    return m;
  }, [visibleEdges]);

  const fit = useCallback(() => {
    if (!size.w || !graph.nodes.length) return;
    const xs = graph.nodes.map((n) => n.x);
    const ys = graph.nodes.map((n) => n.y);
    const pad = 70;
    const bw = Math.max(...xs) - Math.min(...xs) + pad * 2;
    const bh = Math.max(...ys) - Math.min(...ys) + pad * 2;
    const usableH = size.h - 56; // keep clear of the legend
    const k = Math.min(size.w / bw, usableH / bh, 1.3);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    setView({ k, x: size.w / 2 - cx * k, y: 8 + usableH / 2 - cy * k });
  }, [size.w, size.h, graph]);

  useEffect(() => fit(), [fit]);

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    setView((v) => {
      const k = Math.max(0.35, Math.min(3, v.k * factor));
      const px = cx ?? size.w / 2;
      const py = cy ?? size.h / 2;
      const wx = (px - v.x) / v.k;
      const wy = (py - v.y) / v.k;
      return { k, x: px - wx * k, y: py - wy * k };
    });
  }, [size.w, size.h]);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (wheelRequiresModifier && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, wheelRequiresModifier]);

  const onPointerDown = (e: RPointerEvent, nodeId?: string) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    if (nodeId) {
      e.stopPropagation();
      const p = positions[nodeId];
      drag.current = { type: "node", id: nodeId, sx: e.clientX, sy: e.clientY, nx: p.x, ny: p.y, moved: false };
    } else {
      drag.current = { type: "pan", sx: e.clientX, sy: e.clientY, x0: view.x, y0: view.y, moved: false };
    }
  };
  const onPointerMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (d.type === "pan") setView((v) => ({ ...v, x: d.x0 + dx, y: d.y0 + dy }));
    else setPositions((p) => ({ ...p, [d.id]: { x: d.nx + dx / view.k, y: d.ny + dy / view.k } }));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    if (d.type === "node") setSelected(d.id);
    else setSelected(null);
  };

  const focusId = hover ?? selected;
  const isLit = (id: string) => !focusId || id === focusId || neighbors.get(focusId)?.has(id);
  const edgeLit = (s: string, t: string) => !focusId || s === focusId || t === focusId;

  const clusterHulls = graph.clusters.map((c) => {
    const members = graph.nodes.filter((n) => n.clusterId === c.id).map(pos);
    if (!members.length) return null;
    const cx = members.reduce((s, p) => s + p.x, 0) / members.length;
    const cy = members.reduce((s, p) => s + p.y, 0) / members.length;
    const r = Math.max(...members.map((p) => Math.hypot(p.x - cx, p.y - cy))) + 30;
    return { ...c, cx, cy, r, count: members.length };
  });

  const sel = selected ? nodeById.get(selected) : undefined;
  const ready = size.w > 0 && Object.keys(positions).length > 0;

  return (
    <div className={cn("flex min-w-0 flex-col lg:flex-row", className)} style={{ minHeight: height }}>
      <div className="relative min-w-0 flex-1 overflow-hidden bg-bg" style={{ height }}>
        <div ref={wrap} className="hairline-grid absolute inset-0">
          <svg
            ref={svg}
            width={size.w}
            height={size.h}
            className="cursor-grab touch-none active:cursor-grabbing"
            onPointerDown={(e) => onPointerDown(e)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            role="application"
            aria-label="Wallet relationship graph. Drag to pan, scroll to zoom, select a node to inspect it."
          >
            <defs>
              {(Object.keys(EDGE_META) as EdgeKind[]).map((k) => (
                <marker key={k} id={`arrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M0,1.5 L8.5,5 L0,8.5" fill="none" stroke={EDGE_META[k].color} strokeWidth="1.5" />
                </marker>
              ))}
            </defs>
            {ready && (
              <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
                {clusterHulls.map(
                  (h) =>
                    h && (
                      <g key={h.id} opacity={!focusId || graph.nodes.some((n) => n.clusterId === h.id && isLit(n.id)) ? 1 : 0.35}>
                        <circle cx={h.cx} cy={h.cy} r={h.r} fill="var(--color-danger)" fillOpacity={0.03} stroke="var(--color-danger)" strokeOpacity={0.5} strokeDasharray="4 5" />
                        <text x={h.cx} y={h.cy + h.r + 16} textAnchor="middle" className="fill-danger font-mono text-[10px] tracking-wide uppercase">
                          {h.label} · {h.count} wallets · {Math.round(h.confidence * 100)}%
                        </text>
                      </g>
                    ),
                )}

                {visibleEdges.map((e) => {
                  const s = nodeById.get(e.source)!;
                  const t = nodeById.get(e.target)!;
                  const a = pos(s);
                  const b = pos(t);
                  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
                  const ux = (b.x - a.x) / len;
                  const uy = (b.y - a.y) / len;
                  const rs = NODE_RADIUS[s.kind] + 3;
                  const rt = NODE_RADIUS[t.kind] + (t.kind === "target" ? 10 : 4);
                  const lit = edgeLit(e.source, e.target);
                  const meta = EDGE_META[e.kind];
                  const w = Math.max(1, Math.min(3, 0.6 + Math.log10(e.valueUsd / 5000) * 0.55));
                  const showLabel = hover && (e.source === hover || e.target === hover);
                  return (
                    <g key={e.id} opacity={lit ? 1 : 0.12} style={{ transition: "opacity 150ms" }}>
                      <line
                        x1={a.x + ux * rs}
                        y1={a.y + uy * rs}
                        x2={b.x - ux * rt}
                        y2={b.y - uy * rt}
                        stroke={meta.color}
                        strokeOpacity={e.kind === "transfer" ? 0.8 : 0.7}
                        strokeWidth={w}
                        strokeDasharray={meta.dash}
                        markerEnd={e.kind === "shared" ? undefined : `url(#arrow-${e.kind})`}
                      />
                      {showLabel && e.kind !== "shared" && e.kind !== "contract" && (
                        <g transform={`translate(${(a.x + b.x) / 2},${(a.y + b.y) / 2})`}>
                          <rect x={-30} y={-9} width={60} height={18} rx={3} fill="var(--color-card)" stroke="var(--color-line)" />
                          <text textAnchor="middle" y={3.5} className="tabular fill-fg font-mono text-[9.5px]">
                            {formatUsd(e.valueUsd)}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {graph.nodes.map((n) => {
                  const p = pos(n);
                  const lit = isLit(n.id);
                  const active = n.id === selected || n.id === hover;
                  const showLabel = n.kind === "target" || !!n.label || active || view.k > 1.35;
                  const r = NODE_RADIUS[n.kind];
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${p.x},${p.y})`}
                      opacity={lit ? 1 : 0.25}
                      style={{ transition: "opacity 150ms" }}
                      className="cursor-pointer outline-none"
                      tabIndex={0}
                      role="button"
                      aria-label={`${NODE_META[n.kind].label} ${n.label ?? shortAddr(n.address)}`}
                      aria-pressed={n.id === selected}
                      onPointerDown={(e) => onPointerDown(e, n.id)}
                      onPointerEnter={() => setHover(n.id)}
                      onPointerLeave={() => setHover(null)}
                      onFocus={() => setHover(n.id)}
                      onBlur={() => setHover(null)}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSelected(n.id))}
                    >
                      {n.id === selected && <circle r={r + (n.kind === "target" ? 13 : 6)} fill="none" stroke="var(--color-fg)" strokeOpacity={0.55} strokeWidth={1} />}
                      <NodeShape node={n} active={active} />
                      {(n.risk === "high" || n.risk === "critical") && n.kind !== "cluster" && (
                        <circle cx={r * 0.75} cy={-r * 0.75} r={3.2} fill="var(--color-danger)" stroke="var(--color-bg)" strokeWidth={1.5} />
                      )}
                      {showLabel && (
                        <text y={r + (n.kind === "target" ? 24 : 15)} textAnchor="middle" className={cn("pointer-events-none font-mono text-[10px]", n.kind === "target" ? "fill-fg" : "fill-muted")} paintOrder="stroke" stroke="var(--color-bg)" strokeWidth={3}>
                          {n.label ?? shortAddr(n.address, 6, 4)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
        </div>

        {/* Controls */}
        <div className="absolute top-3 right-3 flex flex-col overflow-hidden rounded-md border border-line bg-card/95">
          <IconButton label="Zoom in" className="rounded-none" onClick={() => zoomAt(1.25)}><Plus className="size-3.5" /></IconButton>
          <IconButton label="Zoom out" className="rounded-none border-t border-line" onClick={() => zoomAt(0.8)}><Minus className="size-3.5" /></IconButton>
          <IconButton label="Fit to view" className="rounded-none border-t border-line" onClick={fit}><Maximize2 className="size-3.5" /></IconButton>
          <IconButton
            label="Reset layout"
            className="rounded-none border-t border-line"
            onClick={() => {
              setPositions(Object.fromEntries(graph.nodes.map((n) => [n.id, { x: n.x, y: n.y }])));
              fit();
            }}
          >
            <Crosshair className="size-3.5" />
          </IconButton>
        </div>

        {/* Legend + filters */}
        <div className="absolute right-3 bottom-3 left-3 flex flex-col items-start gap-2">
          {legendOpen && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-md border border-line bg-card/95 p-3">
              {(Object.keys(NODE_META) as NodeKind[]).map((k) => (
                <span key={k} className="flex items-center gap-1.5 text-2xs text-muted" title={NODE_META[k].description}>
                  <NodeGlyph kind={k} size={12} />
                  {NODE_META[k].label}
                </span>
              ))}
            </div>
          )}
          <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-line bg-card/95 px-3 py-2">
            <button type="button" onClick={() => setLegendOpen((o) => !o)} aria-expanded={legendOpen} className="eyebrow pr-1 transition-colors hover:text-fg">
              {legendOpen ? "Hide nodes" : "Node types"}
            </button>
            <span aria-hidden className="h-3 w-px bg-line" />
            {(Object.keys(EDGE_META) as EdgeKind[]).map((k) => {
              const on = !hiddenEdges.has(k);
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  title={on ? `Hide ${EDGE_META[k].label.toLowerCase()} edges` : `Show ${EDGE_META[k].label.toLowerCase()} edges`}
                  onClick={() =>
                    setHiddenEdges((s) => {
                      const n = new Set(s);
                      if (n.has(k)) n.delete(k);
                      else n.add(k);
                      return n;
                    })
                  }
                  className={cn("flex items-center gap-1.5 text-2xs transition-opacity", on ? "text-fg" : "text-subtle line-through opacity-60")}
                >
                  <svg width="16" height="6" aria-hidden>
                    <line x1="0" y1="3" x2="16" y2="3" stroke={EDGE_META[k].color} strokeWidth="1.5" strokeDasharray={EDGE_META[k].dash} />
                  </svg>
                  {EDGE_META[k].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-line bg-card/95 px-2.5 py-1.5 font-mono text-2xs text-muted">
          {graph.nodes.length} nodes · {visibleEdges.length} edges · {graph.clusters.length} cluster · {Math.round(view.k * 100)}%
        </div>
      </div>

      {showInspector && (
        <aside aria-label="Node inspector" className="w-full shrink-0 border-t border-line bg-card lg:w-80 lg:border-t-0 lg:border-l">
          {sel ? <Inspector node={sel} graph={graph} onClose={() => setSelected(null)} onSelect={setSelected} /> : <InspectorEmpty graph={graph} />}
        </aside>
      )}
    </div>
  );
}

function InspectorEmpty({ graph }: { graph: Graph }) {
  return (
    <div className="p-5">
      <p className="eyebrow">Inspector</p>
      <p className="mt-3 text-[13px] text-fg">Select a node to inspect it.</p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">Drag the canvas to pan, scroll to zoom and drag nodes to rearrange. Toggle edge types in the legend.</p>
      {graph.clusters.map((c) => (
        <div key={c.id} className="mt-5 rounded-md border border-danger/25 bg-danger/[0.04] p-3">
          <p className="text-xs font-medium text-danger">{c.label}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">{c.reason}</p>
        </div>
      ))}
    </div>
  );
}

function Inspector({ node, graph, onClose, onSelect }: { node: GraphNode; graph: Graph; onClose: () => void; onSelect: (id: string) => void }) {
  const links = graph.edges
    .filter((e) => e.source === node.id || e.target === node.id)
    .map((e) => {
      const otherId = e.source === node.id ? e.target : e.source;
      return { e, other: graph.nodes.find((n) => n.id === otherId)!, dir: e.source === node.id ? "out" : "in" };
    })
    .sort((a, b) => b.e.valueUsd - a.e.valueUsd);
  const cluster = node.clusterId ? graph.clusters.find((c) => c.id === node.clusterId) : undefined;
  const inflow = links.filter((l) => l.dir === "in" && l.e.kind !== "shared").reduce((s, l) => s + l.e.valueUsd, 0);
  const outflow = links.filter((l) => l.dir === "out" && l.e.kind !== "shared").reduce((s, l) => s + l.e.valueUsd, 0);
  const isWallet = node.kind !== "contract";

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-line p-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-2xs text-muted">
            <NodeGlyph kind={node.kind} size={12} /> {NODE_META[node.kind].label}
          </p>
          <p className="mt-1.5 truncate text-sm font-medium">{node.label ?? shortAddr(node.address, 8, 6)}</p>
          <p className="mt-0.5 flex items-center gap-1">
            <span className="truncate font-mono text-2xs text-subtle">{shortAddr(node.address, 12, 8)}</span>
            <CopyButton value={node.address} label="Copy address" />
          </p>
        </div>
        <IconButton label="Close inspector" onClick={onClose} className="size-7">
          <X className="size-3.5" />
        </IconButton>
      </div>

      <dl className="grid grid-cols-2 gap-px border-b border-line bg-line">
        {[
          { k: "Risk", v: <RiskBadge level={node.risk} /> },
          { k: "First seen", v: formatDate(node.firstSeen) },
          { k: "Inflow (graph)", v: formatUsd(inflow) },
          { k: "Outflow (graph)", v: formatUsd(outflow) },
        ].map((r) => (
          <div key={r.k} className="bg-card px-4 py-3">
            <dt className="text-2xs text-subtle">{r.k}</dt>
            <dd className="tabular mt-1 text-[13px]">{r.v}</dd>
          </div>
        ))}
      </dl>

      {(node.note || cluster) && (
        <div className="space-y-2 border-b border-line p-4">
          {node.note && <p className="text-xs text-muted">{node.note}</p>}
          {cluster && (
            <div className="rounded-md border border-danger/25 bg-danger/[0.04] p-3">
              <p className="flex items-center justify-between text-xs font-medium text-danger">
                {cluster.label} <span className="font-mono">{Math.round(cluster.confidence * 100)}%</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{cluster.reason}</p>
            </div>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        <p className="eyebrow px-4 pt-4 pb-2">Connections · {links.length}</p>
        <ul className="pb-2">
          {links.map(({ e, other, dir }) => (
            <li key={e.id}>
              <button type="button" onClick={() => onSelect(other.id)} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-raised">
                <span className="w-7 shrink-0 font-mono text-2xs text-subtle">{e.kind === "shared" ? "↔" : dir === "in" ? "← in" : "out →"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs text-fg">{other.label ?? shortAddr(other.address)}</span>
                  <span className="block text-2xs" style={{ color: EDGE_META[e.kind].color }}>
                    {EDGE_META[e.kind].label}
                    {e.symbol ? ` · ${e.symbol}` : ""} · {e.txCount} tx
                  </span>
                </span>
                {e.kind !== "shared" && <span className="tabular shrink-0 text-xs">{formatUsd(e.valueUsd)}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {isWallet && (
        <div className="flex gap-2 border-t border-line p-3">
          <Link href={`/app/wallet?q=${node.address}`} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-line bg-bg-2 text-xs text-fg hover:bg-raised">
            <ScanSearch className="size-3.5" /> Investigate
          </Link>
          {node.kind !== "target" && (
            <Link href={`/app/graph?q=${node.address}`} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-line bg-bg-2 text-xs text-fg hover:bg-raised">
              <Share2 className="size-3.5" /> Expand from here
            </Link>
          )}
        </div>
      )}
      {!isWallet && (
        <div className="border-t border-line p-3">
          <Badge>Contract · not a wallet</Badge>
        </div>
      )}
    </div>
  );
}
