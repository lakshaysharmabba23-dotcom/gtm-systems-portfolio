import type { ReactNode } from "react";
import type { SignalType } from "@/lib/types";
import { SIGNAL_HUE, SIGNAL_LABEL } from "@/lib/format";

/** Circular score gauge. The ring colour carries the meaning (qualified /
 * close / low) and the number carries the value, so it reads without colour. */
export function ScoreRing({ score, qualified, size = 52 }: { score: number | null | undefined; qualified?: boolean; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const value = score ?? 0;
  const tone = score === null || score === undefined ? "text-faint" : qualified ? "text-accent" : value >= 40 ? "text-warn" : "text-faint";
  return (
    <div className={`relative shrink-0 ${tone}`} style={{ width: size, height: size }} aria-label={score === null || score === undefined ? "Not scored" : `Score ${score} out of 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="3" />
        {score !== null && score !== undefined && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - Math.min(value, 100) / 100)}
          />
        )}
      </svg>
      <span className="tnum absolute inset-0 flex items-center justify-center font-mono text-[13px] font-medium text-ink">
        {score === null || score === undefined ? "–" : Math.round(value)}
      </span>
    </div>
  );
}

export function SignalBadge({ type }: { type: SignalType }) {
  return (
    <span className="chip bg-sunken text-muted">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: `hsl(${SIGNAL_HUE[type] ?? 90} 45% 48%)` }} />
      {SIGNAL_LABEL[type] ?? type}
    </span>
  );
}

export function StatusChip({ qualified }: { qualified: boolean | undefined }) {
  return qualified ? (
    <span className="chip bg-accent-soft text-accent">Qualified</span>
  ) : (
    <span className="chip bg-sunken text-muted">Needs review</span>
  );
}

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <h1 className="font-display text-[2.6rem] leading-[1.05] sm:text-5xl">{title}</h1>
        {children && <p className="mt-3 text-[15px] leading-relaxed text-muted">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 className="font-display text-2xl">{children}</h2>
      {aside && <div className="text-sm text-muted">{aside}</div>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-start gap-3 px-6 py-10 sm:items-center sm:text-center">
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden className="text-faint">
        <path d="M3 24h8l4-12 6 20 5-14 3 6h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <h3 className="font-display text-2xl">{title}</h3>
      <p className="max-w-md text-[15px] leading-relaxed text-muted">{children}</p>
      {action}
    </div>
  );
}
