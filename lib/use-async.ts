"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AsyncState<T> =
  | { status: "idle"; data: null; error: null }
  | { status: "loading"; data: T | null; error: null }
  | { status: "success"; data: T; error: null }
  | { status: "error"; data: null; error: Error };

/**
 * Runs an async loader whenever `deps` change and exposes a typed state.
 * Stale responses are discarded. Pass `enabled: false` to stay idle.
 */
export function useAsync<T>(loader: () => Promise<T>, deps: unknown[], enabled = true) {
  const [state, setState] = useState<AsyncState<T>>({ status: enabled ? "loading" : "idle", data: null, error: null } as AsyncState<T>);
  const run = useRef(0);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState({ status: "idle", data: null, error: null });
      return;
    }
    const id = ++run.current;
    setState((s) => ({ status: "loading", data: s.data, error: null }) as AsyncState<T>);
    loader().then(
      (data) => id === run.current && setState({ status: "success", data, error: null }),
      (error: unknown) =>
        id === run.current &&
        setState({ status: "error", data: null, error: error instanceof Error ? error : new Error(String(error)) }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}

/**
 * Like useAsync, but refreshes every `intervalMs` while the tab is visible.
 * Keeps the last good data if a refresh fails.
 */
export function usePolling<T>(loader: () => Promise<T>, intervalMs: number, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    const run = () =>
      loaderRef.current().then(
        (d) => {
          if (!alive) return;
          setData(d);
          setError(null);
          setUpdatedAt(Date.now());
        },
        (e: unknown) => alive && setError(e instanceof Error ? e : new Error(String(e))),
      );
    run();
    const id = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") run();
    }, intervalMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, intervalMs, nonce]);

  const status: "loading" | "success" | "error" = data !== null ? "success" : error ? "error" : "loading";
  return { data, error, status, updatedAt, reload: () => setNonce((n) => n + 1) };
}
