import * as React from "react";
import { AlertTriangle, Info, FolderOpen } from "lucide-react";
import type { Role } from "@/domain/types";
import { ROLE_LABEL } from "@/domain/types";
import { ROLE_COLOR, ROLE_SHORT } from "@/lib/roles";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs text-muted-foreground">{eyebrow}</div>}
        <h1 className="text-xl font-semibold text-navy sm:text-[22px]">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function RoleChip({ role, short }: { role: Role; short?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px]" title={ROLE_LABEL[role]}>
      <span className="inline-block size-2 rounded-full" style={{ background: ROLE_COLOR[role] }} aria-hidden />
      {short ? ROLE_SHORT[role] : ROLE_LABEL[role]}
    </span>
  );
}

export function ConfidenceChip({ level, score }: { level: "Low" | "Medium" | "High"; score?: number }) {
  const v = level === "High" ? "success" : level === "Medium" ? "warning" : "danger";
  return (
    <Badge variant={v} title="Confidence is a transparent score of requirement completeness, calibration data, dependencies and unknowns — not a probability.">
      {level} confidence{score !== undefined ? ` · ${score}` : ""}
    </Badge>
  );
}

export function Kpi({ label, value, sub, tone, icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "warning" | "danger" | "success"; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border bg-card px-3.5 py-3 shadow-card">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("mt-1 truncate text-lg font-semibold tabular-nums text-navy", tone === "warning" && "text-warning", tone === "danger" && "text-destructive", tone === "success" && "text-success")}>{value}</div>
      {sub && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

export function Callout({ tone = "info", title, children, className }: { tone?: "info" | "warning"; title?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex gap-2.5 rounded-md border px-3 py-2.5 text-sm", tone === "warning" ? "border-warning/30 bg-warning/5" : "border-primary/20 bg-secondary/60", className)}>
      {tone === "warning" ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> : <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />}
      <div className="min-w-0">
        {title && <p className="font-medium text-navy">{title}</p>}
        <div className="text-foreground/80">{children}</div>
      </div>
    </div>
  );
}

export function NoProject() {
  return (
    <EmptyState icon={<FolderOpen />} title="No project selected">
      Create a project from <b>New project / intake</b>, or restore the demo data in Settings.
    </EmptyState>
  );
}

export function Computing() {
  return (
    <div role="status" className="space-y-3" aria-live="polite">
      <span className="sr-only">Calculating…</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />
      ))}
    </div>
  );
}

export function Illustrative({ children }: { children?: React.ReactNode }) {
  return (
    <Badge variant="warning" title="Configurable demo example — not a Microsoft or industry benchmark.">
      {children ?? "Illustrative baseline"}
    </Badge>
  );
}
