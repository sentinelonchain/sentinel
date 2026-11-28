/*
 * Thin client for the Blockscout v2 REST API (via this app's proxy).
 * Field names differ slightly between Blockscout releases, so every
 * reader below accepts both spellings.
 */
import { API_BASE, DIRECT_API } from "./config";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Json = any;

const inflight = new Map<string, Promise<Json>>();
let useDirect = false;
const cache = new Map<string, { at: number; data: Json }>();
const CACHE_MS = 10_000;

/** GET a Blockscout v2 path. Identical concurrent calls share one request; results are reused for 10 s. */
export function bs<T = Json>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const url = `${API_BASE}/${path}${qs.toString() ? `?${qs}` : ""}`;

  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return Promise.resolve(hit.data as T);
  const pending = inflight.get(url);
  if (pending) return pending as Promise<T>;

  const p = (async () => {
    let res: Response | null = null;
    if (!useDirect) {
      try {
        res = await fetch(url, { headers: { accept: "application/json" } });
      } catch {
        res = null;
      }
      // Proxy refused upstream (or is missing): switch this session to direct browser requests.
      if (!res || res.headers.get("x-sentinel-fallback") === "direct" || res.status === 401 || res.status === 403) useDirect = true;
    }
    if (useDirect) {
      try {
        res = await fetch(`${DIRECT_API}/${path}${qs.toString() ? `?${qs}` : ""}`, { headers: { accept: "application/json" } });
      } catch {
        throw new ApiError(0, "Could not reach Robinhood Chain. Check your connection and try again.");
      }
    }
    if (!res) throw new ApiError(0, "Could not reach Robinhood Chain.");
    if (res.status === 404) throw new ApiError(404, "Not found on Robinhood Chain.");
    if (res.status === 429) throw new ApiError(429, "The explorer is rate limiting requests. Try again in a few seconds.");
    if (res.status === 422) throw new ApiError(422, "The explorer rejected this query.");
    if (res.status === 401 || res.status === 403)
      throw new ApiError(res.status, "The Robinhood Chain explorer refused the request. Add a free Blockscout API key (BLOCKSCOUT_API_KEY) to the server to fix this permanently.");
    if (!res.ok) {
      let msg = `The Robinhood Chain explorer returned an error (${res.status}).`;
      try {
        const j = await res.json();
        if (j?.message && res.status >= 500) msg = j.message;
      } catch {
        /* ignore */
      }
      throw new ApiError(res.status, msg);
    }
    const data = await res.json();
    cache.set(url, { at: Date.now(), data });
    return data;
  })().finally(() => inflight.delete(url));

  inflight.set(url, p);
  return p as Promise<T>;
}

/** Fetch up to `maxPages` pages of a paginated list endpoint. */
export async function bsPages(path: string, query: Record<string, string | number | undefined>, maxPages: number) {
  const items: Json[] = [];
  let params: Record<string, string | number | undefined> = { ...query };
  let complete = false;
  for (let i = 0; i < maxPages; i++) {
    const page: Json = await bs(path, params);
    const list = Array.isArray(page) ? page : page?.items ?? [];
    items.push(...list);
    const next = Array.isArray(page) ? null : page?.next_page_params;
    if (!next) {
      complete = true;
      break;
    }
    params = { ...query, ...next };
  }
  return { items, complete };
}

/* ---------- field readers ---------- */

export const lc = (s: unknown) => (typeof s === "string" ? s.toLowerCase() : "");
export const addrOf = (x: Json): string => lc(typeof x === "string" ? x : x?.hash ?? x?.address_hash ?? x?.address);
export const tokenAddrOf = (t: Json): string => lc(t?.address_hash ?? t?.address ?? t?.hash);
export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
/** Convert a raw integer string with `decimals` to a JS number. Precision loss is acceptable for display. */
export const units = (raw: unknown, decimals: unknown = 18): number => {
  const s = typeof raw === "string" ? raw : raw == null ? "0" : String(raw);
  const d = Number(decimals ?? 18) || 0;
  if (!/^-?\d+$/.test(s)) return Number(s) || 0;
  const neg = s.startsWith("-");
  const digits = neg ? s.slice(1) : s;
  const whole = digits.length > d ? digits.slice(0, digits.length - d) : "0";
  const frac = digits.length > d ? digits.slice(digits.length - d) : digits.padStart(d, "0");
  const n = Number(`${whole}.${frac.slice(0, 18) || "0"}`);
  return neg ? -n : n;
};
export const nameOf = (x: Json): string | undefined => {
  if (!x || typeof x !== "object") return undefined;
  const tag = x.public_tags?.[0]?.display_name ?? x.metadata?.tags?.[0]?.name;
  return x.name || x.ens_domain_name || tag || undefined;
};
export const holdersOf = (t: Json) => num(t?.holders_count ?? t?.holders);
