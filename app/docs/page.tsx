import { Suspense } from "react";
import { DocsView } from "@/components/views/docs";

export const metadata = { title: "Documentation" };

export default function Page() {
  return (
    <Suspense>
      <DocsView />
    </Suspense>
  );
}
