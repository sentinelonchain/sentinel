"use client";

/*
 * Lightweight SVG charts. Purpose-built for the SENTINEL visual language:
 * hairline grids, a single accent series, right-aligned tabular axis labels.
 * No charting dependency is required.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/format";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * exp;
}

const PAD = { top: 12, right: 52, bottom: 26, left: 4 };

export interface Series {
  key: string;
  label: string;
  color: string;
  fill?: boolean;
}

export function AreaChart<T extends { t: string }>({
  data,
  series,
  height = 220,
  formatY,
  formatX,
  formatTooltipX,
  className,
}: {
  data: T[];
  series: Series[];
  height?: number;
  formatY: (v: number) => string;
  formatX: (t: string) => string;
  formatTooltipX?: (t: string) => string;
  className?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;

  const { max, paths } = useMemo(() => {
    const vals = data.flatMap((d) => series.map((s) => Number((d as Record<string, unknown>)[s.key]) || 0));
    const max = niceMax(Math.max(...vals, 0) * 1.08);
    const x = (i: number) => PAD.left + (data.length <= 1 ? 0 : (i / (data.length - 1)) * innerW);
    const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
    const paths = series.map((s) => {
      const pts = data.map((d, i) => [x(i), y(Number((d as Record<string, unknown>)[s.key]) || 0)] as const);
      const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
      const area = pts.length ? `${line}L${pts[pts.length - 1][0].toFixed(1)},${PAD.top + innerH}L${pts[0][0].toFixed(1)},${PAD.top + innerH}Z` : "";
      return { ...s, line, area, pts };
    });
    return { max, paths };
  }, [data, series, innerW, innerH]);

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const xTickEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 90))));

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - PAD.left;
    const i = Math.round((px / Math.max(1, innerW)) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };

  const hx = hover !== null && paths[0]?.pts[hover] ? paths[0].pts[hover][0] : 0;

  return (
    <div ref={ref} className={cn("relative w-full select-none", className)} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={`Chart of ${series.map((s) => s.label).join(" and ")}`}>
          {ticks.map((t) => {
            const y = PAD.top + innerH - t * innerH;
            return (
              <g key={t}>
                <line x1={PAD.left} x2={PAD.left + innerW} y1={y} y2={y} stroke="var(--color-line-soft)" strokeDasharray={t === 0 ? undefined : "2 4"} />
                <text x={width - 4} y={y + 3.5} textAnchor="end" className="tabular fill-subtle font-mono text-[10px]">
                  {formatY(max * t)}
                </text>
              </g>
            );
          })}
          {data.map((d, i) =>
            i % xTickEvery === 0 ? (
              <text key={d.t} x={paths[0]?.pts[i]?.[0] ?? 0} y={height - 8} textAnchor={i === 0 ? "start" : "middle"} className="fill-subtle font-mono text-[10px]">
                {formatX(d.t)}
              </text>
            ) : null,
          )}
          {paths.map((p) => (
            <g key={p.key}>
              {p.fill && <path d={p.area} fill={p.color} fillOpacity={0.07} />}
              <path d={p.line} fill="none" stroke={p.color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          ))}
          {hover !== null && (
            <g>
              <line x1={hx} x2={hx} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--color-muted)" strokeOpacity={0.4} />
              {paths.map((p) => (
                <circle key={p.key} cx={p.pts[hover][0]} cy={p.pts[hover][1]} r={3.5} fill="var(--color-card)" stroke={p.color} strokeWidth={1.5} />
              ))}
            </g>
          )}
        </svg>
      )}
      {hover !== null && data[hover] && (
        <ChartTooltip x={hx} width={width}>
          <p className="mb-1 font-mono text-2xs text-subtle">{(formatTooltipX ?? formatX)(data[hover].t)}</p>
          {series.map((s) => (
            <p key={s.key} className="flex items-center justify-between gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-muted">
                <span className="size-1.5 rounded-full" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="tabular font-medium text-fg">{formatY(Number((data[hover] as Record<string, unknown>)[s.key]))}</span>
            </p>
          ))}
        </ChartTooltip>
      )}
    </div>
  );
}

function ChartTooltip({ x, width, children }: { x: number; width: number; children: ReactNode }) {
  const left = x > width * 0.6 ? x - 172 : x + 12;
  return (
    <div className="pointer-events-none absolute top-2 z-10 w-40 rounded-md border border-line bg-raised px-2.5 py-2 shadow-xl shadow-black/40" style={{ left }}>
      {children}
    </div>
  );
}

/** Paired bars (e.g. buy vs sell volume) per time bucket. */
export function PairedBars<T extends { t: string }>({
  data,
  a,
  b,
  height = 180,
  formatY,
  formatX,
}: {
  data: T[];
  a: Series;
  b: Series;
  height?: number;
  formatY: (v: number) => string;
  formatX: (t: string) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const get = (d: T, k: string) => Number((d as Record<string, unknown>)[k]) || 0;
  const max = niceMax(Math.max(...data.flatMap((d) => [get(d, a.key), get(d, b.key)]), 0) * 1.08);
  const slot = innerW / Math.max(1, data.length);
  const bw = Math.max(1.5, Math.min(8, slot * 0.32));
  const xTickEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 80))));

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`${a.label} and ${b.label} by period`} onPointerLeave={() => setHover(null)}>
          {[0, 0.5, 1].map((t) => {
            const y = PAD.top + innerH - t * innerH;
            return (
              <g key={t}>
                <line x1={PAD.left} x2={PAD.left + innerW} y1={y} y2={y} stroke="var(--color-line-soft)" strokeDasharray={t ? "2 4" : undefined} />
                <text x={width - 4} y={y + 3.5} textAnchor="end" className="tabular fill-subtle font-mono text-[10px]">
                  {formatY(max * t)}
                </text>
              </g>
            );
          })}
          {data.map((d, i) => {
            const cx = PAD.left + slot * i + slot / 2;
            const ha = (get(d, a.key) / max) * innerH;
            const hb = (get(d, b.key) / max) * innerH;
            return (
              <g key={d.t} onPointerEnter={() => setHover(i)}>
                <rect x={cx - slot / 2} y={PAD.top} width={slot} height={innerH} fill={hover === i ? "var(--color-raised)" : "transparent"} />
                <rect x={cx - bw - 0.75} y={PAD.top + innerH - ha} width={bw} height={ha} rx={1} fill={a.color} />
                <rect x={cx + 0.75} y={PAD.top + innerH - hb} width={bw} height={hb} rx={1} fill={b.color} fillOpacity={0.85} />
                {i % xTickEvery === 0 && (
                  <text x={cx} y={height - 8} textAnchor="middle" className="fill-subtle font-mono text-[10px]">
                    {formatX(d.t)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && data[hover] && (
        <ChartTooltip x={PAD.left + slot * hover + slot / 2} width={width}>
          <p className="mb-1 font-mono text-2xs text-subtle">{formatX(data[hover].t)}</p>
          {[a, b].map((s) => (
            <p key={s.key} className="flex items-center justify-between gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-muted">
                <span className="size-1.5 rounded-full" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="tabular font-medium text-fg">{formatY(get(data[hover], s.key))}</span>
            </p>
          ))}
        </ChartTooltip>
      )}
    </div>
  );
}

export function Sparkline({ values, width = 84, height = 24, color = "var(--color-muted)" }: { values: number[]; width?: number; height?: number; color?: string }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const d = values
    .map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - min) / (max - min || 1)) * (height - 4)).toFixed(1)}`)
    .join("");
  return (
    <svg width={width} height={height} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={1.25} strokeLinejoin="round" />
    </svg>
  );
}

/** Horizontal share bar, e.g. holder distribution. */
export function ShareBar({ pct, tone = "accent", className }: { pct: number; tone?: "accent" | "warning" | "danger" | "muted"; className?: string }) {
  const color = { accent: "bg-accent", warning: "bg-warning", danger: "bg-danger", muted: "bg-muted" }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-bg-2", className)}>
      <div className={cn("h-full rounded-full", color)} style={{ width: `${Math.max(0.5, Math.min(100, pct))}%` }} />
    </div>
  );
}
