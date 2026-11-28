import type { ReactNode } from "react";
import { AppShell } from "@/components/app/app-shell";

export const metadata = { title: "App" };

export default function Layout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
