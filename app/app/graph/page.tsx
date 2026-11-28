import { Suspense } from "react";
import { GraphView } from "@/components/views/graph";

export const metadata = { title: "Wallet Connections" };

export default function Page() {
  return (
    <Suspense>
      <GraphView />
    </Suspense>
  );
}
