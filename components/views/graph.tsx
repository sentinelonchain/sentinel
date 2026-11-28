"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Share2 } from "lucide-react";
import { PageHeader } from "@/components/app/app-shell";
import { RelationshipGraph } from "@/components/graph/relationship-graph";
import { Button, inputClass, Panel, SourceBadge } from "@/components/ui/primitives";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { getGraph } from "@/lib/chain/intel";
import { classifyQuery, cn, shortAddr } from "@/lib/format";
import { useAsync } from "@/lib/use-async";

export function GraphView() {
  const params = useSearchParams();
  const router = useRouter();
  const q = (params.get("q") ?? "").toLowerCase();
  const valid = classifyQuery(q).kind === "address";
  const res = useAsync(() => getGraph(q), [q], valid);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const c = classifyQuery(value);
    if (c.kind === "invalid") return setError("Enter a 42-character 0x address.");
    setError(null);
    setValue("");
    router.push(`/app/graph?q=${encodeURIComponent(c.value)}`);
  };

  return (
    <>
      <PageHeader
        title="Wallet Connections"
        description="Map funding, transfers, contract interactions and suspected clusters around a wallet."
        meta={<SourceBadge />}
        actions={
          <form onSubmit={submit} noValidate className="flex w-full flex-col gap-1 sm:w-auto">
            <div className="flex gap-2">
              <input
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(null);
                }}
                aria-label="Wallet to graph"
                aria-invalid={!!error}
                placeholder="Graph another wallet…"
                spellCheck={false}
                className={cn(inputClass, "font-mono text-[13px] sm:w-72", error && "border-danger/60")}
              />
              <Button type="submit" variant="primary">
                <Share2 className="size-3.5" /> Map
              </Button>
            </div>
            {error && <p className="text-xs text-danger">{error}</p>}
          </form>
        }
      />
      <div className="p-4 sm:p-6 lg:p-8">
        {!valid ? (
          <Panel>
            <EmptyState
              icon={<Share2 className="size-4.5" strokeWidth={1.6} />}
              title={q ? "That isn't a valid address" : "Map a wallet's connections"}
              description="Enter a Robinhood Chain address above. SENTINEL traces who funded it, who it paid, which contracts it used, and whether its funder also funded other wallets at the same time."
            />
          </Panel>
        ) : (
        <Panel
          title={<>Root: <span className="font-mono text-[13px] font-normal text-muted">{shortAddr(q, 10, 6)}</span></>}
          description="Built from the wallet's recent transactions and token transfers · edges weighted by USD value"
          bodyClassName="overflow-hidden rounded-b-lg"
        >
          {res.status === "error" ? (
            <ErrorState title="Couldn't build the graph" error={res.error} onRetry={res.reload} />
          ) : res.status === "success" && res.data === null ? (
            <EmptyState title="No on-chain activity found" description="This address has never sent or received anything on Robinhood Chain." />
          ) : res.data && res.data.nodes.length <= 1 ? (
            <EmptyState title="Nothing to map yet" description="This wallet has no counterparties in its recent history." />
          ) : res.data ? (
            <RelationshipGraph graph={res.data} height={640} />
          ) : (
            <div className="relative h-[640px]" role="status" aria-label="Building graph">
              <Skeleton className="absolute inset-0 rounded-none opacity-40" />
              <p className="absolute inset-0 flex items-center justify-center px-6 text-center font-mono text-xs text-muted">Reading history · tracing counterparties · checking the funder for clusters…</p>
            </div>
          )}
        </Panel>
        )}
      </div>
    </>
  );
}
