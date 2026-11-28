import { useId } from "react";
import { cn } from "@/lib/format";

/**
 * SENTINEL mark: a faceted watch-diamond (two chevrons) around an iris ring.
 */
export function LogoMark({ className, glow }: { className?: string; glow?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={cn("size-6", glow && "drop-shadow-[0_0_14px_rgba(94,230,166,0.45)]", className)}>
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#C9FBE2" />
          <stop offset=".5" stopColor="#5EE6A6" />
          <stop offset="1" stopColor="#1E9E66" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#0F6B45" />
          <stop offset="1" stopColor="#2FBF7F" />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8FF5C4" />
          <stop offset="1" stopColor="#22A86C" />
        </linearGradient>
      </defs>
      <polygon points="6,50 50,14 94,50 82,50 50,24 18,50" fill={`url(#${id}a)`} />
      <polygon points="18,50 50,24 82,50 72,50 50,32 28,50" fill={`url(#${id}b)`} opacity=".85" />
      <polygon points="12,56 50,87 88,56 100,56 50,97 0,56" fill={`url(#${id}b)`} />
      <polygon points="12,56 24,56 50,77 76,56 88,56 50,87" fill={`url(#${id}a)`} />
      <circle cx="50" cy="53" r="10.5" fill="none" stroke={`url(#${id}c)`} strokeWidth="6.5" />
      <circle cx="50" cy="53" r="3.2" fill="#040706" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={cn("font-display font-medium tracking-[0.38em] text-fg", className)}>SENTINEL</span>;
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-fg", className)}>
      <LogoMark />
      {!compact && <Wordmark className="text-[13px]" />}
    </span>
  );
}
