"use client";

/*
 * Browser-wallet connection (MetaMask, Rabby, Coinbase Wallet, OKX, …) with no extra dependencies.
 * Discovers wallets via EIP-6963, falls back to window.ethereum, and can add/switch to Robinhood Chain.
 * SENTINEL only reads the connected address: it never requests signatures or approvals.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { CHAIN } from "./chain/config";

interface Eip1193 {
  request(args: { method: string; params?: unknown[] | object }): Promise<unknown>;
  on?(event: string, fn: (...a: unknown[]) => void): void;
  removeListener?(event: string, fn: (...a: unknown[]) => void): void;
}
export interface WalletInfo {
  id: string;
  name: string;
  icon?: string;
  provider: Eip1193;
}

export const CHAIN_HEX = `0x${CHAIN.id.toString(16)}`;
const ADD_CHAIN_PARAMS = {
  chainId: CHAIN_HEX,
  chainName: CHAIN.name,
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: ["https://rpc.mainnet.chain.robinhood.com"],
  blockExplorerUrls: [CHAIN.explorer],
};

/* ---------- discovery (EIP-6963) ---------- */

let wallets: WalletInfo[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function startDiscovery() {
  if (typeof window === "undefined" || (window as unknown as { __sentinelDisc?: boolean }).__sentinelDisc) return;
  (window as unknown as { __sentinelDisc?: boolean }).__sentinelDisc = true;
  window.addEventListener("eip6963:announceProvider", (e: Event) => {
    const d = (e as CustomEvent).detail as { info: { uuid: string; name: string; icon: string; rdns: string }; provider: Eip1193 };
    if (!d?.provider || wallets.some((w) => w.id === d.info.rdns)) return;
    wallets = [...wallets, { id: d.info.rdns || d.info.uuid, name: d.info.name, icon: d.info.icon, provider: d.provider }];
    emit();
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  // Legacy injected provider, if no EIP-6963 wallet announced itself.
  setTimeout(() => {
    const eth = (window as unknown as { ethereum?: Eip1193 & { isMetaMask?: boolean; isRabby?: boolean; isCoinbaseWallet?: boolean } }).ethereum;
    if (!wallets.length && eth) {
      wallets = [{ id: "injected", name: eth.isRabby ? "Rabby" : eth.isCoinbaseWallet ? "Coinbase Wallet" : eth.isMetaMask ? "MetaMask" : "Browser wallet", provider: eth }];
      emit();
    }
  }, 400);
}

function useWallets() {
  useEffect(startDiscovery, []);
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => wallets,
    () => wallets,
  );
}

/* ---------- connection state (shared across components) ---------- */

interface State {
  address: string | null;
  chainId: string | null;
  wallet: WalletInfo | null;
  status: "idle" | "connecting" | "connected" | "error";
  error: string | null;
}
let state: State = { address: null, chainId: null, wallet: null, status: "idle", error: null };
const stateSubs = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  stateSubs.forEach((f) => f());
};
const STORE_KEY = "sentinel:wallet";

let detach: (() => void) | null = null;
function attach(w: WalletInfo) {
  detach?.();
  const onAccounts = (a: unknown) => {
    const list = a as string[];
    if (!list?.length) {
      set({ address: null, status: "idle", wallet: null });
      try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
    } else set({ address: list[0].toLowerCase() });
  };
  const onChain = (c: unknown) => set({ chainId: String(c).toLowerCase() });
  w.provider.on?.("accountsChanged", onAccounts);
  w.provider.on?.("chainChanged", onChain);
  detach = () => {
    w.provider.removeListener?.("accountsChanged", onAccounts);
    w.provider.removeListener?.("chainChanged", onChain);
  };
}

function friendly(e: unknown) {
  const err = e as { code?: number; message?: string };
  if (err?.code === 4001) return "Request rejected in your wallet.";
  if (err?.code === -32002) return "A request is already open in your wallet. Check the wallet window.";
  return err?.message?.slice(0, 140) || "The wallet did not respond.";
}

export function useWalletConnection() {
  const available = useWallets();
  const s = useSyncExternalStore(
    (f) => (stateSubs.add(f), () => stateSubs.delete(f)),
    () => state,
    () => state,
  );

  // Silent reconnect if the visitor connected before (no popup: eth_accounts).
  useEffect(() => {
    if (state.address || !available.length) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem(STORE_KEY); } catch { /* ignore */ }
    const w = available.find((x) => x.id === saved);
    if (!w) return;
    w.provider.request({ method: "eth_accounts" }).then(async (a) => {
      const list = a as string[];
      if (!list?.length) return;
      const chainId = String(await w.provider.request({ method: "eth_chainId" })).toLowerCase();
      attach(w);
      set({ address: list[0].toLowerCase(), chainId, wallet: w, status: "connected", error: null });
    }).catch(() => undefined);
  }, [available]);

  const connect = useCallback(async (w: WalletInfo) => {
    set({ status: "connecting", error: null });
    try {
      const a = (await w.provider.request({ method: "eth_requestAccounts" })) as string[];
      const chainId = String(await w.provider.request({ method: "eth_chainId" })).toLowerCase();
      attach(w);
      set({ address: a[0]?.toLowerCase() ?? null, chainId, wallet: w, status: "connected" });
      try { localStorage.setItem(STORE_KEY, w.id); } catch { /* ignore */ }
    } catch (e) {
      set({ status: "error", error: friendly(e) });
    }
  }, []);

  const switchChain = useCallback(async () => {
    const w = state.wallet;
    if (!w) return;
    set({ error: null });
    try {
      await w.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_HEX }] });
    } catch (e) {
      if ((e as { code?: number })?.code === 4902 || /unrecognized|not added|unknown chain/i.test((e as Error)?.message ?? "")) {
        try {
          await w.provider.request({ method: "wallet_addEthereumChain", params: [ADD_CHAIN_PARAMS] });
        } catch (e2) {
          set({ error: friendly(e2) });
        }
      } else set({ error: friendly(e) });
    }
  }, []);

  const disconnect = useCallback(async () => {
    const w = state.wallet;
    try { await w?.provider.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }); } catch { /* not all wallets support this */ }
    detach?.();
    try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
    set({ address: null, chainId: null, wallet: null, status: "idle", error: null });
  }, []);

  return { ...s, available, onRobinhood: s.chainId === CHAIN_HEX, connect, switchChain, disconnect };
}

export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => setH(true), []);
  return h;
}
