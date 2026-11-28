import { Suspense } from "react";
import { RiskView } from "@/components/views/risk";

export const metadata = { title: "Risk Analysis" };

export default function Page() {
  return (
    <Suspense>
      <RiskView />
    </Suspense>
  );
}
