import * as React from "react";
import { ChevronDown, ChevronRight, AlertTriangle, Diamond } from "lucide-react";
import type { SchedTask, LoeTask, ScheduleResult, TaskSchedule } from "@/engine/scheduler";
import { PHASE_LABEL, ROLE_LABEL, type Phase } from "@/domain/types";
import { ROLE_COLOR, ROLE_SHORT } from "@/lib/roles";
import { fmtDate, fmtShort, dayOfWeek } from "@/lib/dates";
import { cn, fmtHours } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Group = { id: string; label: string; tasks: SchedTask[]; loe: LoeTask[] };

const PHASE_ORDER: (Phase | "EXTERNAL" | "GATE")[] = ["DISCOVERY", "ARCHITECTURE", "DESIGN", "BUILD", "TEST", "ALM", "KT", "HYPERCARE", "PM", "EXTERNAL", "GATE"];

function groupLabel(id: string): string {
  if (id === "EXTERNAL") return "External dependencies (lead time, no internal hours)";
  if (id === "GATE") return "Gates & milestones";
  return PHASE_LABEL[id as Phase] ?? id;
}

export function buildGroups(tasks: SchedTask[], loe: LoeTask[]): Group[] {
  return PHASE_ORDER.map((ph) => ({
    id: ph,
    label: groupLabel(ph),
    tasks: tasks.filter((t) => t.phase === ph),
    loe: loe.filter((l) => l.phase === ph),
  })).filter((g) => g.tasks.length + g.loe.length > 0);
}

function span(list: (TaskSchedule | undefined)[]): { s: number; e: number } | null {
  let s = Infinity;
  let e = -Infinity;
  for (const t of list) {
    if (!t || t.startIdx == null || t.endIdx == null) continue;
    s = Math.min(s, t.startIdx);
    e = Math.max(e, t.endIdx);
  }
  return Number.isFinite(s) ? { s, e } : null;
}

/** Resource-loaded Gantt over working days (weekends/holidays removed from the axis). */
export function Gantt({ tasks, loe, sched, names }: { tasks: SchedTask[]; loe: LoeTask[]; sched: ScheduleResult; names: Record<string, string> }) {
  const groups = React.useMemo(() => buildGroups(tasks, loe), [tasks, loe]);
  const [open, setOpen] = React.useState<Set<string>>(() => new Set(["GATE", "EXTERNAL"]));
  const [scale, setScale] = React.useState<"week" | "day">("week");
  const [criticalOnly, setCriticalOnly] = React.useState(false);
  const px = scale === "week" ? 7 : 24;
  const lastIdx = Math.max(sched.finishIdx ?? 0, ...Object.values(sched.tasks).map((t) => t.endIdx ?? 0), ...Object.values(sched.loe).map((t) => t.endIdx ?? 0));
  const days = sched.workdays.slice(0, lastIdx + 1);
  const width = days.length * px;
  const toggle = (id: string): void => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const ticks = days.map((d, i) => ({ d, i })).filter(({ d, i }) => (scale === "day" ? true : i === 0 || dayOfWeek(d) === 1 || dayOfWeek(days[i - 1]!) > dayOfWeek(d)));

  const Bar = ({ ts, color, kind, critical }: { ts: TaskSchedule | undefined; color: string; kind: SchedTask["kind"] | "loe" | "summary"; critical?: boolean }) => {
    if (!ts || ts.startIdx == null || ts.endIdx == null) return null;
    const left = ts.startIdx * px;
    const w = Math.max(px, (ts.endIdx - ts.startIdx + 1) * px);
    if (kind === "milestone") return <div className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-navy bg-card" style={{ left: left + px / 2 }} aria-hidden />;
    return (
      <div
        aria-hidden
        className={cn("absolute top-1/2 -translate-y-1/2 rounded-[3px]", kind === "summary" ? "h-2 bg-navy/70" : "h-3.5", kind === "loe" && "opacity-45", critical && "ring-2 ring-destructive ring-offset-1")}
        style={{ left, width: w, background: kind === "external" ? "repeating-linear-gradient(45deg,#94A3B8 0 4px,#CBD5E1 4px 8px)" : kind === "summary" ? undefined : color }}
      />
    );
  };

  const Row = ({ label, sub, children, warn, indent, header, onClick, expanded }: { label: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; warn?: string; indent?: boolean; header?: boolean; onClick?: () => void; expanded?: boolean }) => (
    <div className={cn("flex border-b last:border-b-0", header && "bg-muted/50")} role="row">
      <div role="rowheader" className={cn("sticky left-0 z-[1] flex w-[260px] shrink-0 items-center gap-1.5 border-r bg-inherit px-2 py-1 text-xs", header ? "bg-muted font-semibold" : "bg-card", indent && "pl-7")}>
        {onClick ? (
          <button type="button" onClick={onClick} aria-expanded={expanded} className="flex min-h-[28px] min-w-0 flex-1 items-center gap-1 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {expanded ? <ChevronDown className="size-3.5 shrink-0" /> : <ChevronRight className="size-3.5 shrink-0" />}
            <span className="truncate">{label}</span>
          </button>
        ) : <span className="min-w-0 flex-1 truncate" title={typeof label === "string" ? label : undefined}>{label}</span>}
        {sub}
        {warn && <span title={warn} className="text-destructive"><AlertTriangle className="size-3.5" aria-label={warn} /></span>}
      </div>
      <div role="cell" className="relative h-8 shrink-0" style={{ width }}>{children}</div>
    </div>
  );

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Time scale" className="inline-flex rounded-md border p-0.5">
          {(["week", "day"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={scale === s} onClick={() => setScale(s)} className={cn("h-7 rounded px-2.5 text-xs font-medium", scale === s ? "bg-navy text-white" : "hover:bg-muted")}>{s === "week" ? "Weeks" : "Days"}</button>
          ))}
        </div>
        <Button size="sm" variant="outline" onClick={() => setOpen(new Set(groups.map((g) => g.id)))}>Expand all</Button>
        <Button size="sm" variant="outline" onClick={() => setOpen(new Set())}>Collapse all</Button>
        <label className="ml-1 inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={criticalOnly} onChange={(e) => setCriticalOnly(e.target.checked)} className="size-4 accent-[hsl(var(--primary))]" /> Critical tasks only</label>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground" aria-label="Legend">
          {(["PM", "BA", "ARCH", "UX", "DEV", "QA", "DEVOPS", "SUPPORT"] as const).map((r) => <span key={r} className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm" style={{ background: ROLE_COLOR[r] }} />{ROLE_SHORT[r]}</span>)}
          <span className="inline-flex items-center gap-1"><Diamond className="size-3" /> Gate</span>
          <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm ring-2 ring-destructive" /> Critical</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-4 rounded-sm" style={{ background: "repeating-linear-gradient(45deg,#94A3B8 0 3px,#CBD5E1 3px 6px)" }} /> External lead time</span>
        </div>
      </div>
      {/* desktop / tablet chart */}
      <div role="table" aria-label="Gantt chart" tabIndex={0} className="hidden max-h-[640px] overflow-auto rounded-md border bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:block">
        <div style={{ width: width + 260 }}>
          <div className="sticky top-0 z-[2] flex border-b bg-muted" role="row">
            <div role="columnheader" className="sticky left-0 z-[3] w-[260px] shrink-0 border-r bg-muted px-2 py-1.5 text-[11px] font-semibold text-muted-foreground">Task · role · hours</div>
            <div role="columnheader" className="relative h-7 shrink-0" style={{ width }}>
              {ticks.map(({ d, i }) => (
                <span key={d} className="absolute top-0 h-full border-l border-border/70 pl-1 pt-1.5 text-[10px] text-muted-foreground" style={{ left: i * px }}>{scale === "day" ? String(Number(d.slice(8))) : fmtShort(d)}</span>
              ))}
            </div>
          </div>
          {groups.map((g) => {
            const isOpen = open.has(g.id);
            const sp = span([...g.tasks.map((t) => sched.tasks[t.id]), ...g.loe.map((l) => sched.loe[l.id])]);
            const hours = g.tasks.reduce((s, t) => s + t.hours, 0) + g.loe.reduce((s, l) => s + l.hours, 0);
            const bad = g.tasks.some((t) => sched.tasks[t.id]?.status === "unschedulable");
            const visible = g.tasks.filter((t) => !criticalOnly || sched.tasks[t.id]?.critical || t.kind === "milestone");
            return (
              <React.Fragment key={g.id}>
                <Row header label={g.label} onClick={() => toggle(g.id)} expanded={isOpen} sub={<span className="shrink-0 text-[10px] font-normal text-muted-foreground">{hours > 0 ? fmtHours(hours) : `${g.tasks.length}`}</span>} warn={bad ? "Contains unschedulable tasks" : undefined}>
                  {sp && <Bar ts={{ startIdx: sp.s, endIdx: sp.e } as TaskSchedule} color="" kind="summary" />}
                </Row>
                {isOpen && visible.map((t) => {
                  const ts = sched.tasks[t.id];
                  const warn = ts?.status === "unschedulable" ? ts.reason ?? "Unschedulable" : ts?.shortfall ? `Shortfall ${fmtHours(ts.shortfall)}` : undefined;
                  return (
                    <Row key={t.id} indent label={names[t.id] ?? t.name} warn={warn} sub={t.role ? <span className="shrink-0 text-[10px] text-muted-foreground">{ROLE_SHORT[t.role]} · {fmtHours(t.hours)}</span> : t.kind === "external" ? <span className="shrink-0 text-[10px] text-muted-foreground">{t.durationDays} wd</span> : ts?.start ? <span className="shrink-0 text-[10px] text-muted-foreground">{fmtShort(ts.start)}</span> : null}>
                      <Bar ts={ts} color={t.role ? ROLE_COLOR[t.role] : "#64748B"} kind={t.kind} critical={ts?.critical && t.kind !== "milestone"} />
                    </Row>
                  );
                })}
                {isOpen && !criticalOnly && g.loe.map((l) => (
                  <Row key={l.id} indent label={<span className="italic">{l.name} (level of effort)</span>} warn={sched.loe[l.id]?.shortfall ? `LOE shortfall ${fmtHours(sched.loe[l.id]!.shortfall!)} — not hidden as over-allocation` : undefined} sub={<span className="shrink-0 text-[10px] text-muted-foreground">{ROLE_SHORT[l.role]} · {fmtHours(l.hours)}</span>}>
                    <Bar ts={sched.loe[l.id]} color={ROLE_COLOR[l.role]} kind="loe" />
                  </Row>
                ))}
              </React.Fragment>
            );
          })}
        </div>
      </div>
      {/* mobile accessible summary */}
      <div className="space-y-2 md:hidden">
        {groups.map((g) => {
          const sp = span(g.tasks.map((t) => sched.tasks[t.id]));
          return (
            <details key={g.id} className="rounded-md border bg-card">
              <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 px-3 text-sm font-medium">
                <span>{g.label}</span>
                <span className="text-xs font-normal text-muted-foreground">{sp ? `${fmtShort(sched.workdays[sp.s]!)} – ${fmtShort(sched.workdays[sp.e]!)}` : "—"}</span>
              </summary>
              <ul className="divide-y border-t">
                {g.tasks.map((t) => {
                  const ts = sched.tasks[t.id];
                  return (
                    <li key={t.id} className="px-3 py-2 text-xs">
                      <div className="font-medium">{names[t.id] ?? t.name}</div>
                      <div className="mt-0.5 flex flex-wrap gap-x-3 text-muted-foreground">
                        {t.role && <span>{ROLE_LABEL[t.role]} · {fmtHours(t.hours)}</span>}
                        <span>{ts?.start ? `${fmtDate(ts.start)} → ${fmtDate(ts.end)}` : "Not scheduled"}</span>
                        {ts?.critical && <Badge variant="danger">critical</Badge>}
                        {ts?.status === "unschedulable" && <Badge variant="danger">{ts.reason ?? "unschedulable"}</Badge>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">Axis shows working days only (weekends, project holidays removed). Bars come from the resource-levelled schedule; the red outline marks the dependency longest path before levelling.</p>
    </div>
  );
}
