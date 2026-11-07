import type { ReactNode } from "react";
import { Plane } from "lucide-react";
import { cn } from "@/lib/cn";

/** Brand mark used in nav + footer. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-flare to-ember text-ink shadow-[0_8px_24px_-8px_rgba(255,152,61,0.6)]">
        <Plane className="size-5 -rotate-45" strokeWidth={2.4} />
      </span>
      {!compact && (
        <span className="font-display text-lg font-semibold tracking-tight">
          Flight<span className="text-flare">Pool</span>
        </span>
      )}
    </span>
  );
}

export function PageShell({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-5 py-10 sm:px-8", className)}>{children}</div>;
}

const STATUS_THEME: Record<string, { label: string; classes: string; dot: string }> = {
  pooling: { label: "Forming pool", classes: "bg-ice/10 text-ice border-ice/25", dot: "bg-ice" },
  forming: { label: "Forming", classes: "bg-ice/10 text-ice border-ice/25", dot: "bg-ice" },
  assigned: { label: "Driver assigned", classes: "bg-flare/10 text-flare border-flare/25", dot: "bg-flare" },
  active: { label: "Ride in progress", classes: "bg-mint/10 text-mint border-mint/25", dot: "bg-mint" },
  in_ride: { label: "In ride", classes: "bg-mint/10 text-mint border-mint/25", dot: "bg-mint" },
  completed: { label: "Completed", classes: "bg-mint/10 text-mint border-mint/25", dot: "bg-mint" },
  cancelled: { label: "Cancelled", classes: "bg-rose-400/10 text-rose-300 border-rose-400/25", dot: "bg-rose-400" },
  captured: { label: "Paid", classes: "bg-mint/10 text-mint border-mint/25", dot: "bg-mint" },
  created: { label: "Payment pending", classes: "bg-flare/10 text-flare border-flare/25", dot: "bg-flare" },
  open: { label: "Open", classes: "bg-rose-400/10 text-rose-300 border-rose-400/25", dot: "bg-rose-400" },
  investigating: { label: "Investigating", classes: "bg-flare/10 text-flare border-flare/25", dot: "bg-flare" },
  resolved: { label: "Resolved", classes: "bg-mint/10 text-mint border-mint/25", dot: "bg-mint" },
  active_acc: { label: "Active", classes: "bg-mint/10 text-mint border-mint/25", dot: "bg-mint" },
  suspended: { label: "Suspended", classes: "bg-rose-400/10 text-rose-300 border-rose-400/25", dot: "bg-rose-400" },
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const key = status === "active" && label === "Account" ? "active_acc" : status;
  const theme = STATUS_THEME[key] ?? STATUS_THEME.pooling;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-wide", theme.classes)}>
      <span className={cn("size-1.5 rounded-full", theme.dot)} />
      {label ?? theme.label}
    </span>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-5">
      <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-mist">{label}</p>
      <p className="mt-2 font-display text-2xl font-semibold tabular">{value}</p>
      {sub && <p className="mt-1 text-xs text-mist">{sub}</p>}
    </div>
  );
}

export function SectionHeading({ eyebrow, title, copy }: { eyebrow: string; title: string; copy?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-flare">{eyebrow}</p>
      <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {copy && <p className="mt-3 text-sm leading-relaxed text-mist">{copy}</p>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("size-4 animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
  );
}

export function EmptyState({ icon, title, copy }: { icon: ReactNode; title: string; copy: string }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-2xl border border-line bg-panel text-flare">{icon}</span>
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="max-w-sm text-sm text-mist">{copy}</p>
    </div>
  );
}
