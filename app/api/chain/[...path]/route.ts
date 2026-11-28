/*
 * Server-side proxy to the Robinhood Chain Blockscout API.
 *
 * - Keeps an optional API key on the server (BLOCKSCOUT_API_KEY).
 * - Only forwards an allow-listed set of read-only endpoints.
 * - Caches responses briefly so many visitors share one upstream request.
 */
import { NextResponse, type NextRequest } from "next/server";

const HEX = "0x[0-9a-fA-F]{40}";
const ALLOWED = new RegExp(
  "^(" +
    [
      "stats",
      "stats/charts/transactions",
      "main-page/blocks",
      "main-page/transactions",
      "blocks",
      "transactions",
      "token-transfers",
      "search",
      "tokens",
      `tokens/${HEX}`,
      `tokens/${HEX}/(holders|counters|transfers)`,
      `addresses/${HEX}`,
      `addresses/${HEX}/(counters|token-balances|transactions|token-transfers)`,
      `smart-contracts/${HEX}`,
      `smart-contracts/${HEX}/methods-read`,
    ].join("|") +
    ")$",
);

function ttlFor(path: string) {
  if (path.startsWith("stats")) return 30;
  if (path.startsWith("tokens") || path.startsWith("smart-contracts")) return 60;
  if (path.startsWith("addresses")) return 20;
  return 8;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await ctx.params;
  const path = parts.join("/");
  if (!ALLOWED.test(path)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const key = process.env.BLOCKSCOUT_API_KEY?.trim();
  const chainId = process.env.CHAIN_ID ?? "4663";
  const instance = `${process.env.BLOCKSCOUT_URL ?? "https://robinhoodchain.blockscout.com"}/api/v2`;
  const pro = `https://api.blockscout.com/${chainId}/api/v2`;

  const query = new URLSearchParams(req.nextUrl.search);
  query.delete("apikey");
  const ttl = ttlFor(path);

  // With a key, the official PRO API is tried first; the public instance is the fallback.
  const targets: { url: string; keyed: boolean }[] = key
    ? [{ url: pro, keyed: true }, { url: instance, keyed: false }]
    : [{ url: instance, keyed: false }];

  let last: { status: number; body: string; type: string } | null = null;
  for (const t of targets) {
    const qs = new URLSearchParams(query);
    if (t.keyed) qs.set("apikey", key!);
    const q = qs.toString();
    try {
      const upstream = await fetch(`${t.url}/${path}${q ? `?${q}` : ""}`, {
        headers: {
          accept: "application/json",
          "user-agent": "Mozilla/5.0 (compatible; SENTINEL/1.0; +https://x.com/usesentinel_)",
          ...(t.keyed ? { authorization: `Bearer ${key}` } : {}),
        },
        next: { revalidate: ttl },
        signal: AbortSignal.timeout(15_000),
      });
      const body = await upstream.text();
      last = { status: upstream.status, body, type: upstream.headers.get("content-type") ?? "application/json" };
      // Refused or unauthorised: try the next target.
      if (upstream.status === 401 || upstream.status === 403) continue;
      return new NextResponse(body, {
        status: upstream.status,
        headers: {
          "content-type": last.type,
          "cache-control": upstream.ok ? `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 4}` : "no-store",
        },
      });
    } catch (err) {
      const timeout = err instanceof Error && err.name === "TimeoutError";
      last = { status: 502, body: JSON.stringify({ message: timeout ? "The Robinhood Chain explorer took too long to respond." : "Could not reach the Robinhood Chain explorer." }), type: "application/json" };
    }
  }

  // Every target refused. Tell the browser so it can fall back to a direct request.
  return NextResponse.json(
    { message: "The explorer refused the server's request.", upstreamStatus: last?.status ?? 502, fallback: "direct" },
    { status: 502, headers: { "x-sentinel-fallback": "direct", "cache-control": "no-store" } },
  );
}
