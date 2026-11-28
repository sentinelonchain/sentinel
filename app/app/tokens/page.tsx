import { Suspense } from "react";
import { TokensView } from "@/components/views/secondary";

export const metadata = { title: "Token Intelligence" };

export default function Page() {
  return (
    <Suspense>
      <TokensView />
    </Suspense>
  );
}
