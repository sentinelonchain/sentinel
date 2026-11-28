import { Suspense } from "react";
import { OverviewView } from "@/components/views/overview";

export const metadata = { title: "Overview" };

export default function Page() {
  return (
    <Suspense>
      <OverviewView />
    </Suspense>
  );
}
