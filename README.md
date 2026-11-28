# SENTINEL

On-chain intelligence for **Robinhood Chain** (chain ID 4663): a marketing site plus a working investigation app with live data. Dashboard, wallet investigation, relationship graph with cluster detection, whale tracker, token risk analysis, token directory, watchlists and alerts.

All data is read live from Robinhood Chain through its official Blockscout explorer API. No API key is required.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

Requires Node 18.18+ (Node 20+ recommended).

## Deploy (Vercel)

1. Push this folder to a GitHub repository.
2. Import it at vercel.com/new. Framework: Next.js. No settings needed.
3. Recommended: add `BLOCKSCOUT_API_KEY` (free at dev.blockscout.com) under Environment Variables. The public explorer may refuse requests from servers (HTTP 403); with a key, requests go through the official API. Without one, the app falls back to requests from the visitor's browser.

## How data flows

```
Browser ──► /api/chain/[...path]  (Next.js route, allow-listed, cached 8–60 s)
                 └──► robinhoodchain.blockscout.com/api/v2/…   (or api.blockscout.com with a key)
```

- `lib/chain/api.ts`: fetch client with request de-duplication and pagination.
- `lib/chain/intel.ts`: all analysis: movement classification, wallet profiles, risk indicators, relationship graph and cluster detection, token risk reports, search.
- `lib/alerts.ts`: polls watched wallets for movements above the alert threshold.
- `lib/store.ts`: watchlists, history and settings, saved in the visitor's browser.

## Stack

- Next.js 15 (App Router), React 19, TypeScript (strict)
- Tailwind CSS v4 (design tokens in `app/globals.css` → `@theme`)
- Lucide icons
- Charts and the relationship graph are purpose-built SVG components (`components/charts`, `components/graph`), with no charting dependency.

## What is heuristic

- **Labels**: exchanges, pools and bridges are recognised from names published on the explorer. Pool → wallet transfers count as buys, wallet → pool as sells.
- **Risk scores**: averages of named indicators, each explained in the UI. Not an audit.
- **Clusters**: wallets funded by the same wallet within 6 hours of the investigated wallet. Suggests, does not prove, common control.
- **Coverage**: wallet analysis reads the latest 150 transactions and 100 token transfers; older history is marked as partial.

## Before launch

- Set your domain and check `lib/site.ts`.
- Add a Blockscout API key if you expect heavy traffic.
