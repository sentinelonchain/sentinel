import { Suspense } from "react";
import { SettingsView } from "@/components/views/secondary";

export const metadata = { title: "Settings" };

export default function Page() {
  return (
    <Suspense>
      <SettingsView />
    </Suspense>
  );
}
