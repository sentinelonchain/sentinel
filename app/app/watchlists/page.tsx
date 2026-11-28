import { Suspense } from "react";
import { WatchlistsView } from "@/components/views/secondary";

export const metadata = { title: "Watchlists" };

export default function Page() {
  return (
    <Suspense>
      <WatchlistsView />
    </Suspense>
  );
}
