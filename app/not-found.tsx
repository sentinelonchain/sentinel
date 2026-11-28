import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <div>
        <p className="font-mono text-xs text-subtle">404</p>
        <h1 className="mt-2 text-xl font-semibold">Nothing indexed at this address.</h1>
        <p className="mt-2 text-sm text-muted">The page you requested doesn&apos;t exist.</p>
      </div>
      <Link href="/" className="text-sm text-accent hover:underline">Return home</Link>
    </main>
  );
}
