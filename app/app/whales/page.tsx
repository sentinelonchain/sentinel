import { Suspense } from "react";
import { WhalesView } from "@/components/views/whales";

export const metadata = { title: "Whale Activity" };

export default function Page() {
  return (
    <Suspense>
      <WhalesView />
    </Suspense>
  );
}
