"use client";

/* Small persistent stores kept in the visitor's browser (watchlists, history, alert settings). */
import { useCallback, useEffect, useState } from "react";
import type { Watchlist } from "./types";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const listeners = new Map<string, Set<() => void>>();

export function useStored<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setValue(read(key, fallback));
    setLoaded(true);
    const sync = () => setValue(read(key, fallback));
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key)!.add(sync);
    const onStorage = (e: StorageEvent) => e.key === key && sync();
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.get(key)?.delete(sync);
      window.removeEventListener("storage", onStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      const current = read(key, fallback);
      const v = typeof next === "function" ? (next as (p: T) => T)(current) : next;
      try {
        window.localStorage.setItem(key, JSON.stringify(v));
      } catch {
        /* storage unavailable: keep in memory */
      }
      setValue(v);
      listeners.get(key)?.forEach((l) => l());
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, update, loaded] as const;
}

export const DEFAULT_WATCHLISTS: Watchlist[] = [{ id: "wl-default", name: "My watchlist", wallets: [] }];

export interface RecentItem {
  address: string;
  kind: "wallet" | "token";
  label?: string;
  at: string;
}

export function pushRecent(item: Omit<RecentItem, "at">) {
  try {
    const key = "sentinel:recent";
    const list: RecentItem[] = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    const next = [{ ...item, at: new Date().toISOString() }, ...list.filter((r) => !(r.address === item.address && r.kind === item.kind))].slice(0, 12);
    window.localStorage.setItem(key, JSON.stringify(next));
    listeners.get(key)?.forEach((l) => l());
  } catch {
    /* ignore */
  }
}

export interface AlertSettings {
  minUsd: number;
}
