import { Suspense } from "react";
import { AlertsView } from "@/components/views/secondary";

export const metadata = { title: "Alerts" };

export default function Page() {
  return (
    <Suspense>
      <AlertsView />
    </Suspense>
  );
}
