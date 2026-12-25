import { fmtNum } from "@/lib/utils";
import { cn } from "@/lib/utils";

/**
 * Signature visual: the estimate as a range, not a number.
 * Track: Σ optimistic → Σ pessimistic; marker at PERT base; tick at most-likely;
 * explicit risk reserve and management contingency stacked after the base.
 */
export function EstimateBand({
  low,
  likely,
  expected,
  high,
  reserve = 0,
  contingency = 0,
  scaleMax,
  compact,
  className,
}: {
  low: number;
  likely: number;
  expected: number;
  high: number;
  reserve?: number;
  contingency?: number;
  scaleMax?: number;
  compact?: boolean;
  className?: string;
}) {
  const recommended = expected + reserve + contingency;
  const max = Math.max(scaleMax ?? 0, high, recommended) * 1.04 || 1;
  const pct = (v: number): string => `${(v / max) * 100}%`;
  const label = `Estimate range ${fmtNum(low)} to ${fmtNum(high)} hours; PERT base ${fmtNum(expected)} hours; risk reserve ${fmtNum(reserve)} hours; contingency ${fmtNum(contingency)} hours; recommended budget ${fmtNum(recommended)} hours.`;
  return (
    <div className={cn("w-full", className)}>
      <div role="img" aria-label={label} className={cn("relative w-full rounded bg-muted", compact ? "h-2.5" : "h-4")}>
        <div className="absolute inset-y-0 rounded bg-primary/20" style={{ left: pct(low), width: `calc(${pct(high)} - ${pct(low)})` }} />
        <div className="absolute inset-y-0 bg-warning/70" style={{ left: pct(expected), width: pct(reserve) }} />
        <div
          className="absolute inset-y-0 rounded-r bg-navy/35"
          style={{ left: pct(expected + reserve), width: pct(contingency), backgroundImage: "repeating-linear-gradient(135deg, transparent 0 3px, rgba(255,255,255,.55) 3px 5px)" }}
        />
        <div className="absolute -inset-y-0.5 w-px bg-navy/50" style={{ left: pct(likely) }} />
        <div className={cn("absolute -translate-x-1/2 rounded-sm bg-primary ring-2 ring-card", compact ? "-inset-y-0.5 w-1" : "-inset-y-1 w-1.5")} style={{ left: pct(expected) }} />
      </div>
      {!compact && (
        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-5">
          <Legend swatch="bg-primary/25" label="Low (Σ O)" value={low} />
          <Legend swatch="bg-navy/50 w-px" label="Most likely (Σ M)" value={likely} />
          <Legend swatch="bg-primary" label="PERT base" value={expected} strong />
          <Legend swatch="bg-primary/25" label="High (Σ P)" value={high} />
          <Legend swatch="bg-warning/70" label={`+ reserve ${fmtNum(reserve)} + contingency ${fmtNum(contingency)}`} value={recommended} strong />
        </div>
      )}
    </div>
  );
}

function Legend({ swatch, label, value, strong }: { swatch: string; label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex min-w-0 items-start gap-1.5">
      <span className={cn("mt-1 inline-block h-2 w-2 shrink-0 rounded-sm", swatch)} aria-hidden />
      <span className="min-w-0">
        <span className="block truncate text-muted-foreground" title={label}>
          {label}
        </span>
        <span className={cn("tabular-nums", strong ? "font-semibold text-navy" : "")}>{fmtNum(value)} h</span>
      </span>
    </div>
  );
}
