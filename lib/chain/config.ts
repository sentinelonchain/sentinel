export const CHAIN = {
  id: 4663,
  name: "Robinhood Chain",
  short: "Robinhood",
  native: "ETH",
  explorer: "https://robinhoodchain.blockscout.com",
};

/** Where the browser sends API calls. The default is this app's own proxy route. */
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api/chain";

export const explorerTx = (hash: string) => `${CHAIN.explorer}/tx/${hash}`;
export const explorerAddress = (addr: string) => `${CHAIN.explorer}/address/${addr}`;
export const explorerToken = (addr: string) => `${CHAIN.explorer}/token/${addr}`;

/** Public explorer API, used directly from the browser if the server proxy is refused. */
export const DIRECT_API = `${CHAIN.explorer}/api/v2`;
