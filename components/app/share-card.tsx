"use client";

/*
 * Shareable Risk Card: renders a token's live risk report into a 1200×675 image
 * that can be downloaded, copied or posted to X.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Share2, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/primitives";
import { SITE } from "@/lib/site";
import type { RiskLevel, TokenRiskReport } from "@/lib/types";

const CW = 1200, CH = 675;
const LEVEL: Record<RiskLevel, { label: string; color: string }> = {
  low: { label: "LOW", color: "#36C98F" },
  medium: { label: "MEDIUM", color: "#E6B75C" },
  high: { label: "HIGH", color: "#F06B75" },
  critical: { label: "CRITICAL", color: "#F06B75" },
};

const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C9FBE2"/><stop offset=".5" stop-color="#5EE6A6"/><stop offset="1" stop-color="#1E9E66"/></linearGradient><linearGradient id="b" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0F6B45"/><stop offset="1" stop-color="#2FBF7F"/></linearGradient><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FF5C4"/><stop offset="1" stop-color="#22A86C"/></linearGradient></defs><polygon points="6,50 50,14 94,50 82,50 50,24 18,50" fill="url(#a)"/><polygon points="18,50 50,24 82,50 72,50 50,32 28,50" fill="url(#b)" opacity=".85"/><polygon points="12,56 50,87 88,56 100,56 50,97 0,56" fill="url(#b)"/><polygon points="12,56 24,56 50,77 76,56 88,56 50,87" fill="url(#a)"/><circle cx="50" cy="53" r="10.5" fill="none" stroke="url(#c)" stroke-width="6.5"/><circle cx="50" cy="53" r="3.2" fill="#040706"/></svg>`;

function loadMark(): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(MARK_SVG)}`;
  });
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}

async function drawCard(canvas: HTMLCanvasElement, r: TokenRiskReport) {
  const ctx = canvas.getContext("2d")!;
  canvas.width = CW;
  canvas.height = CH;
  await document.fonts?.ready;
  const sans = "Inter, ui-sans-serif, system-ui, sans-serif";
  const mono = "'JetBrains Mono', ui-monospace, Menlo, monospace";
  const display = "Montserrat, Inter, sans-serif";

  // Background
  ctx.fillStyle = "#040706";
  ctx.fillRect(0, 0, CW, CH);
  const glow = ctx.createRadialGradient(CW * 0.2, -80, 40, CW * 0.2, -80, 700);
  glow.addColorStop(0, "rgba(94,230,166,.16)");
  glow.addColorStop(1, "rgba(94,230,166,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CW, CH);
  ctx.strokeStyle = "rgba(255,255,255,.035)";
  ctx.lineWidth = 1;
  for (let x = 0; x < CW; x += 48) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, CH); ctx.stroke(); }
  for (let y = 0; y < CH; y += 48) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(CW, y + 0.5); ctx.stroke(); }

  // Header: brand
  try {
    const mark = await loadMark();
    ctx.drawImage(mark, 56, 44, 44, 44);
  } catch { /* ignore */ }
  ctx.fillStyle = "#EEF5F1";
  ctx.font = `500 20px ${display}`;
  ctx.letterSpacing = "8px";
  ctx.fillText("SENTINEL", 114, 74);
  ctx.letterSpacing = "0px";
  ctx.textAlign = "right";
  ctx.fillStyle = "#8fa199";
  ctx.font = `500 15px ${mono}`;
  ctx.fillText(`TOKEN RISK CARD · ${new Date().toISOString().slice(0, 10)}`, CW - 56, 72);
  ctx.textAlign = "left";

  // Token identity
  const t = r.token;
  ctx.fillStyle = "#EEF5F1";
  ctx.font = `700 54px ${sans}`;
  ctx.fillText(fit(ctx, t.name, 640), 56, 172);
  ctx.fillStyle = "#5EE6A6";
  ctx.font = `600 26px ${sans}`;
  ctx.fillText(t.symbol, 56, 214);
  ctx.fillStyle = "#5c6b65";
  ctx.font = `400 17px ${mono}`;
  ctx.fillText(`${t.address.slice(0, 10)}…${t.address.slice(-8)} · Robinhood Chain`, 56 + ctx.measureText(t.symbol).width * 0 + 0, 246);

  // Score panel
  const lv = LEVEL[r.level];
  const px = 56, py = 286, pw = 400, ph = 330;
  ctx.fillStyle = "#0d1311";
  ctx.strokeStyle = "#1e2a25";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 18); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#8fa199";
  ctx.font = `500 15px ${mono}`;
  ctx.letterSpacing = "3px";
  ctx.fillText("RISK SCORE", px + 32, py + 50);
  ctx.letterSpacing = "0px";
  ctx.fillStyle = "#EEF5F1";
  ctx.font = `700 132px ${sans}`;
  ctx.fillText(String(r.score), px + 28, py + 182);
  const sw = ctx.measureText(String(r.score)).width;
  ctx.fillStyle = "#5c6b65";
  ctx.font = `500 34px ${sans}`;
  ctx.fillText("/100", px + 38 + sw, py + 182);
  // level pill
  ctx.font = `700 18px ${sans}`;
  const lw = ctx.measureText(lv.label).width + 44;
  ctx.fillStyle = lv.color + "22";
  ctx.strokeStyle = lv.color + "88";
  ctx.beginPath(); ctx.roundRect(px + 32, py + 210, lw, 38, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = lv.color;
  ctx.beginPath(); ctx.arc(px + 50, py + 229, 5, 0, 7); ctx.fill();
  ctx.fillText(lv.label, px + 64, py + 236);
  // segmented bar
  const segs = 28;
  for (let i = 0; i < segs; i++) {
    const on = i < Math.round((r.score / 100) * segs);
    const zone = i < 7 ? "#36C98F" : i < 14 ? "#E6B75C" : "#F06B75";
    ctx.fillStyle = on ? zone : "#16201c";
    ctx.beginPath(); ctx.roundRect(px + 32 + i * 12.1, py + 274, 9, 14, 2); ctx.fill();
  }

  // Indicators
  const order: RiskLevel[] = ["critical", "high", "medium", "low"];
  const inds = [...r.indicators].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level)).slice(0, 5);
  const ix = 500, iw = CW - ix - 56;
  inds.forEach((ind, i) => {
    const y = py + i * 66;
    ctx.fillStyle = "#0b100e";
    ctx.strokeStyle = "#1a2520";
    ctx.beginPath(); ctx.roundRect(ix, y, iw, 56, 12); ctx.fill(); ctx.stroke();
    const c = LEVEL[ind.level].color;
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(ix + 24, y + 28, 6, 0, 7); ctx.fill();
    ctx.fillStyle = "#EEF5F1";
    ctx.font = `600 20px ${sans}`;
    ctx.fillText(fit(ctx, ind.label, 250), ix + 44, y + 35);
    ctx.textAlign = "right";
    ctx.fillStyle = c;
    ctx.font = `600 17px ${mono}`;
    ctx.fillText(fit(ctx, ind.value, iw - 330), ix + iw - 22, y + 34);
    ctx.textAlign = "left";
  });

  // Footer
  ctx.fillStyle = "#5c6b65";
  ctx.font = `400 15px ${sans}`;
  ctx.fillText("Automated heuristic assessment of live on-chain data. Not a security audit or financial advice.", 56, CH - 30);
  ctx.textAlign = "right";
  ctx.fillStyle = "#5EE6A6";
  ctx.font = `600 16px ${mono}`;
  ctx.fillText(SITE.xHandle, CW - 56, CH - 30);
  ctx.textAlign = "left";
}

export function ShareRiskCard({ report }: { report: TokenRiskReport }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="accent" onClick={() => setOpen(true)}>
        <Share2 className="size-3.5" /> Share risk card
      </Button>
      {open && <ShareDialog report={report} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareDialog({ report, onClose }: { report: TokenRiskReport; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState<"img" | "link" | null>(null);
  const t = report.token;
  const pageUrl = typeof window !== "undefined" ? `${window.location.origin}/app/risk?contract=${t.address}` : "";

  useEffect(() => {
    if (ref.current) drawCard(ref.current, report).then(() => setReady(true));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [report, onClose]);

  const flash = (k: "img" | "link") => {
    setCopied(k);
    setTimeout(() => setCopied(null), 1600);
  };
  const download = () =>
    ref.current?.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `sentinel-risk-${t.symbol.toLowerCase().replace(/[^a-z0-9]/g, "") || "token"}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, "image/png");
  const copyImage = () =>
    ref.current?.toBlob(async (b) => {
      if (!b) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]);
        flash("img");
      } catch {
        download();
      }
    }, "image/png");
  const copyLink = () => navigator.clipboard?.writeText(pageUrl).then(() => flash("link"), () => undefined);
  const tweet = `${t.name} ($${t.symbol.replace(/^\$/, "")}) scored ${report.score}/100 on SENTINEL's risk check.\n\nRun your own check before you buy:`;
  const intent = `https://x.com/intent/post?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent(pageUrl)}`;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Share risk card">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-3xl overflow-hidden rounded-xl border border-line bg-card shadow-2xl shadow-black/60">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <p className="text-sm font-medium">Share risk card</p>
            <p className="text-xs text-muted">{t.name} · generated from live Robinhood Chain data</p>
          </div>
          <IconButton label="Close" onClick={onClose}><X className="size-4" /></IconButton>
        </div>
        <div className="bg-bg p-4">
          <canvas ref={ref} className={`block aspect-[16/9] w-full rounded-lg border border-line transition-opacity ${ready ? "opacity-100" : "opacity-0"}`} />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3.5">
          <Button size="sm" onClick={copyLink}>{copied === "link" ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />} {copied === "link" ? "Link copied" : "Copy link"}</Button>
          <Button size="sm" onClick={copyImage} disabled={!ready}>{copied === "img" ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />} {copied === "img" ? "Image copied" : "Copy image"}</Button>
          <Button size="sm" onClick={download} disabled={!ready}><Download className="size-3.5" /> Download PNG</Button>
          <a href={intent} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-2 rounded-md bg-accent px-3 text-[13px] font-medium text-bg transition-colors hover:bg-[#7ff0bb]">
            Post on X
          </a>
        </div>
      </div>
    </div>
  );
}
