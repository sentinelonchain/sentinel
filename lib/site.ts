/** Site-wide configuration. Update links here. */
export const SITE = {
  name: "SENTINEL",
  tagline: "See What Others Miss.",
  description:
    "An advanced intelligence platform for investigating wallets, monitoring on-chain movements, and uncovering connections across blockchain networks.",
  xUrl: "https://x.com/usesentinel_",
  xHandle: "@usesentinel_",
  contactEmail: "contact@example.com",
  token: {
    ticker: "$SENTINEL",
    // Robinhood Chain contract address (CA)
    address: "0xa2c703a680c90c7c885dccad1989ba7866853414",
  },
};

export const APP_NAV = [
  { href: "/app", label: "Overview", icon: "LayoutGrid" },
  { href: "/app/wallet", label: "Wallet Tracker", icon: "ScanSearch" },
  { href: "/app/whales", label: "Whale Activity", icon: "Waves" },
  { href: "/app/graph", label: "Wallet Connections", icon: "Share2" },
  { href: "/app/tokens", label: "Token Intelligence", icon: "Coins" },
  { href: "/app/risk", label: "Risk Analysis", icon: "ShieldAlert" },
  { href: "/app/alerts", label: "Alerts", icon: "Bell" },
  { href: "/app/watchlists", label: "Watchlists", icon: "Star" },
  { href: "/app/settings", label: "Settings", icon: "Settings" },
] as const;
