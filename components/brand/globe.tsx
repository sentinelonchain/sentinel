"use client";

/* Night-side planet with city lights and a glowing on-chain network. Pure canvas, no assets. */
import { useEffect, useRef } from "react";

export function Globe({ className, height = 420 }: { className?: string; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0, H = 0, cx = 0, cy = 0, R = 0;
    let lights: { x: number; y: number; a: number; s: number }[] = [];
    let nodes: { x: number; y: number }[] = [];
    const pairs = [[0, 3], [1, 4], [2, 6], [3, 5], [4, 8], [5, 9], [6, 10], [7, 9], [2, 5], [1, 7], [8, 10], [0, 6]];

    const setup = () => {
      W = c.clientWidth; H = c.clientHeight;
      c.width = W * dpr; c.height = H * dpr;
      R = Math.max(W * 0.78, 700); cx = W / 2; cy = H * 0.42 + R;
      let s = 7;
      const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      const rim = (px: number) => { const dx = px - cx; return cy - Math.sqrt(Math.max(0, R * R - dx * dx)); };
      const clusters = Array.from({ length: 40 }, () => { const px = cx + (r() * 2 - 1) * Math.min(R * 0.85, W * 0.55); return { x: px, y: rim(px) + 20 + r() * (H - rim(px)), s: 10 + r() * 40 }; });
      lights = [];
      for (let i = 0; i < 7000; i++) {
        const k = clusters[Math.floor(r() * clusters.length)];
        const ang = r() * 6.283, d = Math.pow(r(), 1.6) * k.s;
        const px = k.x + Math.cos(ang) * d * 1.8, py = k.y + Math.sin(ang) * d * 0.7;
        const ry = rim(px);
        if (py < ry + 6 || py > H) continue;
        const b = r();
        lights.push({ x: px, y: py, a: b > 0.985 ? 0.95 : (0.18 + b * 0.5) * Math.min(1, (py - ry) / 90), s: b > 0.985 ? 1.4 : 0.7 });
      }
      nodes = Array.from({ length: 11 }, (_, i) => { const px = cx + (-0.82 + i * 0.164 + (r() - 0.5) * 0.08) * Math.min(R, W * 0.62); const ry = rim(px); return { x: px, y: ry + 25 + r() * Math.max(10, H - ry - 35) }; });
    };

    const draw = (time: number) => {
      const x = c.getContext("2d")!;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      let g = x.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.12);
      g.addColorStop(0, "rgba(80,230,160,.45)"); g.addColorStop(0.35, "rgba(60,200,140,.14)"); g.addColorStop(1, "rgba(40,160,110,0)");
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 1.12, 0, 7); x.fill();
      g = x.createRadialGradient(cx, cy - R * 0.6, R * 0.2, cx, cy, R);
      g.addColorStop(0, "#0b1613"); g.addColorStop(1, "#020403");
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
      x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.clip();
      g = x.createRadialGradient(cx, cy + R * 0.15, R * 0.86, cx, cy, R * 1.02);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.8, "rgba(70,220,150,.08)"); g.addColorStop(1, "rgba(140,255,200,.5)");
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (const l of lights) { x.fillStyle = l.a > 0.9 ? "rgba(255,240,200,.95)" : `rgba(255,205,140,${l.a})`; x.fillRect(l.x, l.y, l.s, l.s); }
      x.restore();
      x.lineCap = "round";
      pairs.forEach(([i, j], n) => {
        const a = nodes[i], b = nodes[j];
        if (!a || !b) return;
        const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - d * 0.28;
        x.strokeStyle = "rgba(110,240,180,.08)"; x.lineWidth = 5;
        x.beginPath(); x.moveTo(a.x, a.y); x.quadraticCurveTo(mx, my, b.x, b.y); x.stroke();
        x.strokeStyle = "rgba(150,255,205,.45)"; x.lineWidth = 1;
        x.beginPath(); x.moveTo(a.x, a.y); x.quadraticCurveTo(mx, my, b.x, b.y); x.stroke();
        // travelling pulse
        const k = ((time / 2600 + n * 0.17) % 1);
        const px = (1 - k) * (1 - k) * a.x + 2 * (1 - k) * k * mx + k * k * b.x;
        const py = (1 - k) * (1 - k) * a.y + 2 * (1 - k) * k * my + k * k * b.y;
        const pg = x.createRadialGradient(px, py, 0, px, py, 8);
        pg.addColorStop(0, "rgba(200,255,225,.9)"); pg.addColorStop(1, "rgba(94,230,166,0)");
        x.fillStyle = pg; x.beginPath(); x.arc(px, py, 8, 0, 7); x.fill();
      });
      nodes.forEach((n2) => {
        const gg = x.createRadialGradient(n2.x, n2.y, 0, n2.x, n2.y, 16);
        gg.addColorStop(0, "rgba(170,255,215,.9)"); gg.addColorStop(1, "rgba(90,230,160,0)");
        x.fillStyle = gg; x.beginPath(); x.arc(n2.x, n2.y, 16, 0, 7); x.fill();
        x.fillStyle = "#E6FFF3"; x.beginPath(); x.arc(n2.x, n2.y, 2.2, 0, 7); x.fill();
      });
      if (!reduce) raf = requestAnimationFrame(draw);
    };

    setup();
    raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(() => setup());
    ro.observe(c);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} aria-hidden className={className} style={{ width: "100%", height }} />;
}
