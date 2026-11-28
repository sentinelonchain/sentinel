"use client";

/* Personal wallet nicknames, stored in this browser and shown wherever an address appears. */
import { useCallback } from "react";
import { useStored } from "./store";

export function useLabels() {
  const [labels, setLabels] = useStored<Record<string, string>>("sentinel:labels", {});
  const setLabel = useCallback(
    (address: string, label: string) =>
      setLabels((m) => {
        const next = { ...m };
        const v = label.trim().slice(0, 40);
        if (v) next[address.toLowerCase()] = v;
        else delete next[address.toLowerCase()];
        return next;
      }),
    [setLabels],
  );
  return { labels, setLabel, labelOf: (a?: string) => (a ? labels[a.toLowerCase()] : undefined) };
}
