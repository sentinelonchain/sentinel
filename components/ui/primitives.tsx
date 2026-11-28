"use client";

import Link from "next/link";
import { forwardRef, useId, useState, type ComponentProps, type ReactNode } from "react";
import { Check, Copy, Info } from "lucide-react";
import { cn, RISK_LABEL, RISK_TONE } from "@/lib/format";
import type { RiskLevel } from "@/lib/types";

/* ------------------------------ Button ------------------------------ */

type Variant = "primary" | "secondary" | "ghost" | "accent";
type Size = "sm" | "md" | "lg";

const buttonBase =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-45 select-none";
const buttonVariant: Record<Variant, string> = {
  primary: "bg-fg text-bg hover:bg-white",
  accent: "bg-accent text-bg hover:bg-[#7ff0bb]",
  secondary: "border border-line bg-bg-2 text-fg hover:border-[#2c3c35] hover:bg-card",
  ghost: "text-muted hover:text-fg hover:bg-card",
};
const buttonSize: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-9 px-3.5 text-sm",
  lg: "h-11 px-5 text-sm",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md", className?: string) {
  return cn(buttonBase, buttonVariant[variant], buttonSize[size], className);
}

export const Button = forwardRef<HTMLButtonElement, ComponentProps<"button"> & { variant?: Variant; size?: Size }>(
  function Button({ variant = "secondary", size = "md", className, type = "button", ...props }, ref) {
    return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />;
  },
);

export function ButtonLink({
  href,
  variant = "secondary",
  size = "md",
  className,
  children,
  ...rest
}: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode } & Omit<ComponentProps<"a">, "href">) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

export function IconButton({ label, className, children, ...props }: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn("inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-card hover:text-fg", className)}
      {...props}
    >
      {children}
    </button>
  );
}

/* ------------------------------ Badge ------------------------------ */

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger";
const toneClass: Record<Tone, string> = {
  neutral: "border-line text-muted",
  accent: "border-accent/30 text-accent bg-accent/[0.06]",
  success: "border-success/30 text-success bg-success/[0.06]",
  warning: "border-warning/30 text-warning bg-warning/[0.06]",
  danger: "border-danger/35 text-danger bg-danger/[0.07]",
};
const dotClass: Record<Tone, string> = {
  neutral: "bg-muted",
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
};

export function Badge({ tone = "neutral", dot, className, children }: { tone?: Tone; dot?: boolean; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex h-5 items-center gap-1.5 rounded border px-1.5 text-2xs font-medium whitespace-nowrap", toneClass[tone], className)}>
      {dot && <span className={cn("size-1.5 rounded-full", dotClass[tone])} />}
      {children}
    </span>
  );
}

export function Dot({ tone = "neutral", className }: { tone?: Tone; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-1.5 shrink-0 rounded-full", dotClass[tone], className)} />;
}

export function RiskBadge({ level, className }: { level: RiskLevel; className?: string }) {
  return (
    <Badge tone={RISK_TONE[level]} dot className={className}>
      {RISK_LABEL[level]}
    </Badge>
  );
}

/** Provenance label: every data surface states where its numbers come from. */
export function SourceBadge({ className }: { className?: string }) {
  return (
    <Tooltip content="Read live from Robinhood Chain (chain ID 4663) through its public Blockscout explorer.">
      <Badge tone="success" dot className={cn("cursor-help", className)}>Live · Robinhood Chain</Badge>
    </Tooltip>
  );
}

/* ------------------------------ Tooltip ------------------------------ */

export function Tooltip({ content, children, side = "top", className }: { content: ReactNode; children: ReactNode; side?: "top" | "bottom"; className?: string }) {
  const id = useId();
  return (
    <span className={cn("group/tt relative inline-flex", className)}>
      <span aria-describedby={id} tabIndex={-1} className="inline-flex">
        {children}
      </span>
      <span
        role="tooltip"
        id={id}
        className={cn(
          "pointer-events-none absolute left-1/2 z-50 w-max max-w-64 -translate-x-1/2 rounded-md border border-line bg-raised px-2.5 py-1.5 text-xs leading-relaxed font-normal normal-case tracking-normal text-fg opacity-0 shadow-xl shadow-black/40 transition-opacity duration-150 group-hover/tt:opacity-100 group-focus-within/tt:opacity-100",
          side === "top" ? "bottom-full mb-2" : "top-full mt-2",
        )}
      >
        {content}
      </span>
    </span>
  );
}

export function InfoTip({ content, label = "More information" }: { content: ReactNode; label?: string }) {
  return (
    <Tooltip content={content}>
      <button type="button" aria-label={label} className="inline-flex text-subtle transition-colors hover:text-muted">
        <Info className="size-3.5" strokeWidth={1.75} />
      </button>
    </Tooltip>
  );
}

/* ------------------------------ Panel ------------------------------ */

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  id,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("min-w-0 rounded-lg border border-line bg-card", className)}>
      {(title || actions) && (
        <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2.5">
          <div className="min-w-0">
            {title && <h2 className="flex items-center gap-2 text-sm font-medium text-fg">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn(bodyClassName)}>{children}</div>
    </section>
  );
}

/* ------------------------------ Inputs ------------------------------ */

export const inputClass =
  "h-9 w-full rounded-md border border-line bg-bg-2 px-3 text-sm text-fg placeholder:text-subtle transition-colors hover:border-[#2c3c35] focus:border-accent/60 focus:outline-none";

export function Select<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
  className?: string;
}) {
  return (
    <label className={cn("relative inline-flex", className)}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-8 w-full cursor-pointer appearance-none rounded-md border border-line bg-bg-2 pr-8 pl-3 text-[13px] text-fg transition-colors hover:border-[#2c3c35] focus:border-accent/60 focus:outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg aria-hidden viewBox="0 0 16 16" className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-subtle">
        <path d="M4.5 6.5 8 10l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "sm",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
  size?: "xs" | "sm";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-line bg-bg-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-[5px] font-medium transition-colors",
            size === "xs" ? "h-6 px-2 text-2xs" : "h-7 px-2.5 text-xs",
            value === o.value ? "bg-raised text-fg shadow-[inset_0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors", checked ? "border-accent/40 bg-accent/25" : "border-line bg-bg-2")}
    >
      <span className={cn("size-3.5 rounded-full transition-transform", checked ? "translate-x-[18px] bg-accent" : "translate-x-[2px] bg-muted")} />
    </button>
  );
}

/* ------------------------------ Address ------------------------------ */

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <IconButton
      label={done ? "Copied" : label}
      className="size-6"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(value).catch(() => undefined);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
    >
      {done ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" strokeWidth={1.75} />}
    </IconButton>
  );
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[12.5px] tracking-tight", className)}>{children}</span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-bg px-1 font-mono text-2xs text-subtle">{children}</kbd>;
}

/* ------------------------------ Stat ------------------------------ */

export function Delta({ value, suffix = "%", className }: { value: number; suffix?: string; className?: string }) {
  const up = value >= 0;
  return (
    <span className={cn("tabular text-xs font-medium", up ? "text-success" : "text-danger", className)}>
      {up ? "+" : "−"}
      {Math.abs(value).toFixed(1)}
      {suffix}
    </span>
  );
}
