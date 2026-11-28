import { Suspense } from "react";
import { WalletView } from "@/components/views/wallet";

export const metadata = { title: "Wallet Investigation" };

export default function Page() {
  return (
    <Suspense>
      <WalletView />
    </Suspense>
  );
}
