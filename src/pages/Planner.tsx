import * as React from "react";
import { CalendarRange, Flag, Gauge, Clock, Coins, Plus, Trash2, AlertTriangle, GitCompare, CalendarDays, Grid3x3, ListTree, Flame, Table2 } from "lucide-react";
import { useActive } from "@/store/AppStore";
import { PageHeader, Kpi, Callout, NoProject, Computing, RoleChip } from "@/components/shared/common";
import { Gantt } from "@/components/planner/Gantt";
import { Heatmap } from "@/components/shared/Heatmap";
import { useToast } from "@/components/shared/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input, NumberInput, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TableWrap, Th, Td, EmptyState } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { buildWbs, planProject, GATES } from "@/engine/wbs";
import type { ScheduleResult } from "@/engine/scheduler";
import type { EstimateResult } from "@/engine/estimation";
import { PHASES, PHASE_LABEL, ROLES, ROLE_LABEL, type Phase, type PlanScenario, type Project, type Resource, type Role, type TeamMember } from "@/domain/types";
import { ILLUSTRATIVE_HOLIDAYS_2027 } from "@/data/seed";
import { weeksBetween, weekSum } from "@/lib/capacity";
import { addDays, diffDays, fmtDate, fmtShort, isValidISO, weekStart } from "@/lib/dates";
import { cn, fmtHours, fmtMoney, fmtNum, uid, round1 } from "@/lib/utils";

export function Planner() {
  const { project, est, sched, state } = useActive();
  if (!project) return <NoProject />;
  return (
    <div>
      <PageHeader
        title="Project planner"
        description="Resource-loaded schedule: dependencies, gates, calendars, leave and allocations are applied together. The finish date comes from levelled capacity, not hours ÷ people."
      />
      <PlanControls />
      {!est || !sched ? <Computing /> : <PlanBody project={project} est={est} sched={sched} pool={state.resources} currency={project.cost.currency || state.settings.currency} />}
    </div>
  );
}

/* ---------------- controls: dates, team, holidays ---------------- */

function PlanControls() {
  const { project, update, state } = useActive();
  const [holOpen, setHolOpen] = React.useState(false);
  const [addId, setAddId] = React.useState("");
  if (!project) return null;
  const plan = project.plan;
  const team = plan.team.map((m) => ({ m, r: state.resources.find((r) => r.id === m.resourceId) })).filter((x): x is { m: TeamMember; r: Resource } => !!x.r);
  const otherAlloc = (rid: string): number => state.projects.filter((p) => p.id !== project.id && p.status !== "Archived").reduce((s, p) => s + (p.plan.team.find((m) => m.resourceId === rid)?.allocationPct ?? 0), 0);
  const setTeam = (t: TeamMember[], msg: string): void => update((p) => ({ ...p, plan: { ...p.plan, team: t } }), { area: "Team", message: msg });
  const startErr = !isValidISO(plan.startDate) ? "Enter a valid date" : null;
  const targetErr = plan.targetDate && isValidISO(plan.targetDate) && plan.targetDate < plan.startDate ? "Target is before start" : null;
  const missingRoles = ROLES.filter((r) => r !== "BUSINESS" && r !== "UX" && !team.some((x) => x.r.role === r));
  return (
    <Card className="mb-4">
      <CardContent className="grid gap-5 pt-5 lg:grid-cols-[minmax(0,320px)_1fr]">
        <div className="grid grid-cols-2 gap-3 self-start">
          <Field label="Start date" error={startErr}>{(a) => <Input {...a} type="date" value={plan.startDate} onChange={(e) => e.target.value && update((p) => ({ ...p, plan: { ...p.plan, startDate: e.target.value } }), { area: "Plan", message: `Start date ${e.target.value}` })} />}</Field>
          <Field label="Target date" hint="Optional" error={targetErr}>{(a) => <Input {...a} type="date" value={plan.targetDate} onChange={(e) => update((p) => ({ ...p, plan: { ...p.plan, targetDate: e.target.value } }), { area: "Plan", message: `Target date ${e.target.value || "cleared"}` })} />}</Field>
          <Field label="Portfolio priority" hint="1 = scheduled first on the shared pool">{(a) => <NumberInput {...a} value={plan.priority} min={1} max={99} onCommit={(v) => update((p) => ({ ...p, plan: { ...p.plan, priority: v ?? 1 } }), { area: "Plan", message: `Priority ${v}` })} />}</Field>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-foreground/80">Holidays</span>
            <Button variant="outline" onClick={() => setHolOpen(true)}><CalendarDays /> {plan.holidays.length} days</Button>
          </div>
        </div>
        <div>
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Team for this project</h3>
              <p className="text-xs text-muted-foreground">Allocation is the share of each person's availability. Other-project load is shown so double booking is visible.</p>
            </div>
            <div className="flex items-end gap-2">
              <Select aria-label="Resource to add" value={addId} onChange={(e) => setAddId(e.target.value)} className="h-8 w-56">
                <option value="">Add from pool…</option>
                {state.resources.filter((r) => !plan.team.some((m) => m.resourceId === r.id)).map((r) => <option key={r.id} value={r.id}>{r.name} — {ROLE_LABEL[r.role]}</option>)}
              </Select>
              <Button size="sm" disabled={!addId} onClick={() => { const r = state.resources.find((x) => x.id === addId); if (!r) return; setTeam([...plan.team, { resourceId: r.id, allocationPct: Math.max(0, Math.min(100, 100 - otherAlloc(r.id))) || 50 }], `Added ${r.name}`); setAddId(""); }}><Plus /> Add</Button>
            </div>
          </div>
          {team.length === 0 ? (
            <EmptyState title="No team yet">Add people from the resource pool. Tasks for roles without a person are reported as unschedulable.</EmptyState>
          ) : (
            <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
              {team.map(({ m, r }) => {
                const total = m.allocationPct + otherAlloc(r.id);
                return (
                  <li key={r.id} className={cn("flex items-center gap-2 rounded-md border bg-card px-2 py-1.5", total > 100 && "border-destructive/50 bg-destructive/5")}>
                    <RoleChip role={r.role} short />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{r.name}</div>
                      <div className={cn("text-[11px]", total > 100 ? "text-destructive" : "text-muted-foreground")}>{r.availabilityPct}% avail · other projects {otherAlloc(r.id)}%{total > 100 ? " · over-allocated" : ""}</div>
                    </div>
                    <NumberInput aria-label={`${r.name} allocation percent`} value={m.allocationPct} min={0} max={100} step={5} className="h-8 w-[68px]" onCommit={(v) => setTeam(plan.team.map((x) => (x.resourceId === r.id ? { ...x, allocationPct: v ?? 0 } : x)), `${r.name} allocation ${v}%`)} />
                    <span className="text-xs text-muted-foreground">%</span>
                    <Button variant="ghost" size="iconSm" aria-label={`Remove ${r.name}`} onClick={() => setTeam(plan.team.filter((x) => x.resourceId !== r.id), `Removed ${r.name}`)}><Trash2 /></Button>
                  </li>
                );
              })}
            </ul>
          )}
          {missingRoles.length > 0 && <p className="mt-2 text-xs text-warning">No team member for: {missingRoles.map((r) => ROLE_LABEL[r]).join(", ")}. Work for these roles cannot be scheduled.</p>}
        </div>
      </CardContent>
      <HolidayDialog open={holOpen} onClose={() => setHolOpen(false)} />
    </Card>
  );
}

function HolidayDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { project, update } = useActive();
  const [list, setList] = React.useState<{ date: string; label: string }[]>([]);
  React.useEffect(() => { if (open && project) setList(project.plan.holidays); }, [open, project]);
  const bad = list.some((h) => !isValidISO(h.date));
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Project holidays</DialogTitle>
        <DialogDescription>Non-working days for everyone on this project. The 2027 list is illustrative — confirm the client's calendar.</DialogDescription>
        <div className="mt-3 max-h-[50vh] space-y-1.5 overflow-y-auto pr-1">
          {list.map((h, i) => (
            <div key={i} className="grid grid-cols-[150px_1fr_auto] gap-2">
              <Input aria-label="Holiday date" type="date" value={h.date} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} />
              <Input aria-label="Holiday label" value={h.label} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <Button variant="ghost" size="icon" aria-label="Remove holiday" onClick={() => setList(list.filter((_, j) => j !== i))}><Trash2 /></Button>
            </div>
          ))}
          {list.length === 0 && <p className="text-sm text-muted-foreground">No holidays. Weekends are always non-working.</p>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setList([...list, { date: project?.plan.startDate ?? "2027-01-01", label: "Holiday" }])}><Plus /> Add day</Button>
          <Button variant="outline" size="sm" onClick={() => setList([...list.filter((h) => !ILLUSTRATIVE_HOLIDAYS_2027.some((x) => x.date === h.date)), ...ILLUSTRATIVE_HOLIDAYS_2027])}>Load illustrative 2027 list</Button>
        </div>
        <DialogFooter>
          <Button disabled={bad} onClick={() => { update((p) => ({ ...p, plan: { ...p.plan, holidays: [...list].sort((a, b) => a.date.localeCompare(b.date)) } }), { area: "Plan", message: `Holidays updated (${list.length})` }); onClose(); }}>Save holidays</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- body ---------------- */

function PlanBody({ project, est, sched, pool, currency }: { project: Project; est: EstimateResult; sched: ScheduleResult; pool: Resource[]; currency: string }) {
  const g = React.useMemo(() => buildWbs(project, est), [project, est]);
  const names = React.useMemo(() => Object.fromEntries([...g.tasks.map((t) => [t.id, t.name]), ...g.loe.map((l) => [l.id, l.name])]), [g]);
  const team = project.plan.team.map((m) => pool.find((r) => r.id === m.resourceId)).filter((r): r is Resource => !!r);
  const weeks = weeksBetween(project.plan.startDate, sched.finish ?? addDays(project.plan.startDate, 90), 104);

  const naiveDays = team.length ? Math.ceil(est.totals.expected / (team.length * 8)) : null;
  const schedDays = sched.finishIdx != null ? sched.finishIdx + 1 : null;
  const variance = sched.finish && project.plan.targetDate ? diffDays(project.plan.targetDate, sched.finish) : null;
  const errors = sched.issues.filter((i) => i.severity === "error");

  const util = team.map((r) => {
    const peakWeeks = weeks.filter((w) => { const c = weekSum(sched.capacity[r.id], w); return c > 0 && weekSum(sched.used[r.id], w) / c >= 0.95; }).length;
    const used = Object.values(sched.used[r.id] ?? {}).reduce((s, h) => s + h, 0);
    return { r, peakWeeks, used };
  });
  const bottlenecks = util.filter((u) => u.peakWeeks >= 3).sort((a, b) => b.peakWeeks - a.peakWeeks);

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={<Flag />} label="Earliest finish" value={sched.finish ? fmtDate(sched.finish) : "Not schedulable"} sub={schedDays ? `${schedDays} working days` : errors[0]?.message} tone={sched.finish ? undefined : "danger"} />
        <Kpi icon={<CalendarRange />} label="Target variance" value={variance == null ? "No target" : variance >= 0 ? `${variance} d early` : `${-variance} d late`} sub={project.plan.targetDate ? `Target ${fmtDate(project.plan.targetDate)}` : "Set a target date"} tone={variance == null ? undefined : variance >= 0 ? "success" : "danger"} />
        <Kpi icon={<Clock />} label="Scheduled hours" value={fmtHours(sched.hours)} sub={`Estimate base ${fmtHours(est.totals.expected)}`} />
        <Kpi icon={<Coins />} label="Scheduled labour cost" value={fmtMoney(sched.cost, currency)} sub="Assigned hours × person rate" />
        <Kpi icon={<Gauge />} label="Peak weekly utilisation" value={`${fmtNum(sched.peakUtilization * 100)}%`} sub="Of capacity allocated to this project" tone={sched.peakUtilization > 1 ? "danger" : undefined} />
        <Kpi icon={<AlertTriangle />} label="Unschedulable" value={sched.unscheduledCount} sub={`${sched.issues.filter((i) => i.severity === "warning").length} warnings`} tone={sched.unscheduledCount ? "danger" : undefined} />
      </div>

      <Callout className="mb-4" title="Why the dates look the way they do">
        Hours ÷ headcount would suggest about <b>{naiveDays ?? "—"}</b> working days. The dependency longest path alone is <b>{sched.cpmLength}</b> working days.
        After levelling against real capacity, roles, gates, holidays and leave the plan needs <b>{schedDays ?? "—"}</b> working days.
        {bottlenecks.length > 0 && <> Bottlenecks: {bottlenecks.map((b) => `${b.r.name} (${b.peakWeeks} weeks ≥95%)`).join(", ")}.</>}
      </Callout>

      <Tabs defaultValue="gantt">
        <TabsList aria-label="Planner views" className="flex-wrap">
          <TabsTrigger value="gantt"><ListTree /> Gantt</TabsTrigger>
          <TabsTrigger value="heat"><Flame /> Utilisation</TabsTrigger>
          <TabsTrigger value="grid"><Table2 /> Allocation grid</TabsTrigger>
          <TabsTrigger value="weekly"><CalendarDays /> Weekly plan</TabsTrigger>
          <TabsTrigger value="raci"><Grid3x3 /> RACI & roles</TabsTrigger>
          <TabsTrigger value="cal"><Flag /> Gates & release</TabsTrigger>
          <TabsTrigger value="scen"><GitCompare /> Scenarios</TabsTrigger>
          <TabsTrigger value="issues"><AlertTriangle /> Issues ({sched.issues.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="gantt"><Card><CardContent className="pt-5"><Gantt tasks={g.tasks} loe={g.loe} sched={sched} names={names} /></CardContent></Card></TabsContent>
        <TabsContent value="heat">
          <Card>
            <CardHeader><div><CardTitle>Weekly utilisation</CardTitle><CardDescription>Hours assigned ÷ capacity this project may use (allocation, minus what higher-priority projects already booked).</CardDescription></div></CardHeader>
            <CardContent>
              <Heatmap label="Team utilisation heatmap" weeks={weeks} rows={team.map((r) => ({ id: r.id, label: r.name, role: r.role, sub: `${project.plan.team.find((m) => m.resourceId === r.id)?.allocationPct}% allocated` }))} cell={(rid, w) => ({ used: weekSum(sched.used[rid], w), cap: weekSum(sched.capacity[rid], w) })} />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="grid"><AllocationGrid team={team} weeks={weeks} sched={sched} /></TabsContent>
        <TabsContent value="weekly"><WeeklyPlan weeks={weeks} sched={sched} names={names} tasks={g.tasks} pool={pool} /></TabsContent>
        <TabsContent value="raci"><Raci est={est} sched={sched} pool={pool} /></TabsContent>
        <TabsContent value="cal"><GateCalendar project={project} sched={sched} team={team} /></TabsContent>
        <TabsContent value="scen"><Scenarios project={project} est={est} sched={sched} pool={pool} currency={currency} /></TabsContent>
        <TabsContent value="issues"><Issues sched={sched} names={names} /></TabsContent>
      </Tabs>
    </>
  );
}

function AllocationGrid({ team, weeks, sched }: { team: Resource[]; weeks: string[]; sched: ScheduleResult }) {
  const [mode, setMode] = React.useState<"hours" | "pct">("hours");
  return (
    <Card>
      <CardHeader>
        <div><CardTitle>Allocation grid</CardTitle><CardDescription>Per person per week. Cells above 100% would be over-allocation; the scheduler never assigns beyond capacity.</CardDescription></div>
        <div role="group" aria-label="Units" className="inline-flex rounded-md border p-0.5">
          {(["hours", "pct"] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cn("h-7 rounded px-2.5 text-xs font-medium", mode === m ? "bg-navy text-white" : "hover:bg-muted")}>{m === "hours" ? "Hours" : "% of capacity"}</button>)}
        </div>
      </CardHeader>
      <CardContent>
        <TableWrap label="Weekly allocation grid">
          <table className="border-collapse text-xs">
            <thead><tr><Th className="sticky left-0 z-[1] min-w-[160px] bg-muted">Person</Th>{weeks.map((w) => <Th key={w} className="min-w-[52px] text-center">{fmtShort(w)}</Th>)}<Th className="text-right">Total</Th></tr></thead>
            <tbody>
              {team.map((r) => {
                const total = Object.values(sched.used[r.id] ?? {}).reduce((s, h) => s + h, 0);
                return (
                  <tr key={r.id}>
                    <Td className="sticky left-0 z-[1] bg-card font-medium">{r.name}<div className="text-[10px] font-normal text-muted-foreground">{ROLE_LABEL[r.role]}</div></Td>
                    {weeks.map((w) => {
                      const u = weekSum(sched.used[r.id], w);
                      const c = weekSum(sched.capacity[r.id], w);
                      const pct = c > 0 ? (u / c) * 100 : u > 0 ? Infinity : 0;
                      return <Td key={w} className={cn("text-center tabular-nums", u === 0 && "text-muted-foreground/50", pct > 100.1 && "bg-destructive/10 text-destructive")}>{mode === "hours" ? (u ? round1(u) : "·") : c > 0 ? `${fmtNum(pct)}%` : u ? "!" : "·"}</Td>;
                    })}
                    <Td className="text-right font-medium tabular-nums">{fmtHours(total)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </CardContent>
    </Card>
  );
}

function WeeklyPlan({ weeks, sched, names, tasks, pool }: { weeks: string[]; sched: ScheduleResult; names: Record<string, string>; tasks: ReturnType<typeof buildWbs>["tasks"]; pool: Resource[] }) {
  const byWeek = React.useMemo(() => {
    const m = new Map<string, { hours: Partial<Record<Role, number>>; taskIds: Set<string> }>();
    for (const a of sched.assignments) {
      const w = weekStart(a.date);
      const e = m.get(w) ?? { hours: {}, taskIds: new Set<string>() };
      const role = pool.find((r) => r.id === a.resourceId)?.role;
      if (role) e.hours[role] = (e.hours[role] ?? 0) + a.hours;
      e.taskIds.add(a.taskId);
      m.set(w, e);
    }
    return m;
  }, [sched, pool]);
  const gates = tasks.filter((t) => t.kind === "milestone");
  return (
    <div className="space-y-2">
      {weeks.map((w) => {
        const e = byWeek.get(w);
        const wEnd = addDays(w, 6);
        const ms = gates.filter((gt) => { const d = sched.tasks[gt.id]?.start; return d && d >= w && d <= wEnd; });
        const total = e ? Object.values(e.hours).reduce((s, h) => s + (h ?? 0), 0) : 0;
        return (
          <details key={w} className="rounded-md border bg-card">
            <summary className="flex min-h-[44px] cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <span className="w-28 font-medium">Week of {fmtShort(w)}</span>
              <span className="text-xs text-muted-foreground">{fmtHours(total)} · {e?.taskIds.size ?? 0} tasks</span>
              {ms.map((m) => <Badge key={m.id} variant="navy">{m.gate}</Badge>)}
              <span className="ml-auto flex flex-wrap gap-1">{e && (Object.entries(e.hours) as [Role, number][]).map(([r, h]) => <span key={r} className="text-[11px] text-muted-foreground">{ROLE_LABEL[r].split(" ")[0]} {round1(h)}h</span>)}</span>
            </summary>
            <ul className="divide-y border-t text-xs">
              {ms.map((m) => <li key={m.id} className="px-3 py-1.5 font-medium">◆ {m.name}</li>)}
              {e && [...e.taskIds].map((id) => {
                const hrs = sched.assignments.filter((a) => a.taskId === id && weekStart(a.date) === w).reduce((s, a) => s + a.hours, 0);
                const who = [...new Set(sched.assignments.filter((a) => a.taskId === id && weekStart(a.date) === w).map((a) => pool.find((r) => r.id === a.resourceId)?.name ?? a.resourceId))];
                return <li key={id} className="flex flex-wrap justify-between gap-2 px-3 py-1.5"><span>{names[id] ?? id}</span><span className="text-muted-foreground">{who.join(", ")} · {round1(hrs)} h</span></li>;
              })}
              {!e && ms.length === 0 && <li className="px-3 py-1.5 text-muted-foreground">No assigned work (waiting on dependencies, external lead times or holidays).</li>}
            </ul>
          </details>
        );
      })}
    </div>
  );
}

/** Deterministic RACI derived from where hours sit. Shown as guidance, not a contract. */
function raciFor(phase: Phase, hours: Partial<Record<Role, number>>): Partial<Record<Role, "R" | "A" | "C" | "I">> {
  const out: Partial<Record<Role, "R" | "A" | "C" | "I">> = {};
  const sorted = (Object.entries(hours) as [Role, number][]).filter(([, h]) => h > 0).sort((a, b) => b[1] - a[1]);
  const accountable: Role = phase === "ARCHITECTURE" || phase === "BUILD" || phase === "ALM" ? "ARCH" : phase === "TEST" ? "QA" : "PM";
  for (const r of ROLES) out[r] = "I";
  sorted.forEach(([r, h], i) => { out[r] = i === 0 || h >= (sorted[0]?.[1] ?? 0) * 0.4 ? "R" : "C"; });
  if (phase === "DISCOVERY" || phase === "TEST" || phase === "HYPERCARE") out.BUSINESS = out.BUSINESS === "R" ? "R" : "C";
  out[accountable] = "A";
  return out;
}

function Raci({ est, sched, pool }: { est: EstimateResult; sched: ScheduleResult; pool: Resource[] }) {
  const involvement = ROLES.map((role) => {
    const ids = new Set(pool.filter((r) => r.role === role).map((r) => r.id));
    const dates = sched.assignments.filter((a) => ids.has(a.resourceId)).map((a) => a.date).sort();
    return { role, hours: est.byRole[role]?.expected ?? 0, first: dates[0], last: dates[dates.length - 1] };
  }).filter((x) => x.hours > 0);
  const phaseRole = (ph: Phase): Partial<Record<Role, number>> => Object.fromEntries(est.counted.filter((t) => t.phase === ph || t.loePhase === ph).reduce((m, t) => m.set(t.role, (m.get(t.role) ?? 0) + t.expected), new Map<Role, number>()));
  return (
    <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
      <Card>
        <CardHeader><div><CardTitle>RACI by phase</CardTitle><CardDescription>Derived from where estimated hours sit: biggest contributors are Responsible; PM, technical lead or test lead Accountable by phase. Review with the client before baselining.</CardDescription></div></CardHeader>
        <CardContent>
          <TableWrap label="RACI matrix">
            <table className="w-full min-w-[720px] border-collapse text-xs">
              <thead><tr><Th>Phase</Th>{ROLES.map((r) => <Th key={r} className="text-center">{ROLE_LABEL[r].split(" ")[0]}</Th>)}</tr></thead>
              <tbody>
                {PHASES.map((ph) => {
                  const h = phaseRole(ph);
                  if (!Object.keys(h).length) return null;
                  const rc = raciFor(ph, h);
                  return (
                    <tr key={ph}>
                      <Td className="font-medium">{PHASE_LABEL[ph]}</Td>
                      {ROLES.map((r) => <Td key={r} className="text-center"><span className={cn("inline-flex size-6 items-center justify-center rounded text-[11px] font-semibold", rc[r] === "A" && "bg-navy text-white", rc[r] === "R" && "bg-primary/15 text-primary", rc[r] === "C" && "bg-muted text-foreground", rc[r] === "I" && "text-muted-foreground")}>{rc[r]}</span></Td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><div><CardTitle>Role involvement</CardTitle><CardDescription>When each role is first and last needed on the plan.</CardDescription></div></CardHeader>
        <CardContent>
          <TableWrap label="Role involvement">
            <table className="w-full border-collapse text-xs">
              <thead><tr><Th>Role</Th><Th className="text-right">Hours</Th><Th>From</Th><Th>To</Th></tr></thead>
              <tbody>{involvement.map((x) => <tr key={x.role}><Td><RoleChip role={x.role} /></Td><Td className="text-right tabular-nums">{fmtHours(x.hours)}</Td><Td>{x.first ? fmtShort(x.first) : "—"}</Td><Td>{x.last ? fmtShort(x.last) : "—"}</Td></tr>)}</tbody>
            </table>
          </TableWrap>
        </CardContent>
      </Card>
    </div>
  );
}

function GateCalendar({ project, sched, team }: { project: Project; sched: ScheduleResult; team: Resource[] }) {
  const goLive = sched.tasks.G6?.start;
  const hcExit = sched.tasks.G7?.start;
  const leave = team.flatMap((r) => r.leave.filter((l) => l.to >= project.plan.startDate && (!sched.finish || l.from <= sched.finish)).map((l) => ({ r, l })));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><div><CardTitle>Gates</CardTitle><CardDescription>Each gate waits for its phase exit tasks and the previous gate.</CardDescription></div></CardHeader>
        <CardContent>
          <ol className="relative space-y-3 border-l pl-5">
            {GATES.map((gt) => {
              const ts = sched.tasks[gt.id];
              return (
                <li key={gt.id} className="relative">
                  <span className="absolute -left-[27px] top-1 size-3 rotate-45 border-2 border-navy bg-card" aria-hidden />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">{gt.id} · {gt.name}</span>
                    <span className="text-sm tabular-nums">{ts?.start ? fmtDate(ts.start) : <Badge variant="danger">not reached</Badge>}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">Approver: {gt.owner}</div>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader><div><CardTitle>Release & hypercare</CardTitle></div></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Go-live (G6)</span><b>{fmtDate(goLive)}</b></div>
            <div className="flex justify-between"><span>Hypercare window</span><b>{goLive && hcExit ? `${fmtShort(goLive)} → ${fmtShort(hcExit)}` : "—"}</b></div>
            <div className="flex justify-between"><span>Configured hypercare</span><b>{project.hypercare.weeks} weeks</b></div>
            <div className="flex justify-between"><span>Project close (G8)</span><b>{fmtDate(sched.tasks.G8?.start)}</b></div>
            <p className="text-xs text-muted-foreground">Hypercare hours come from staffing (people × hours/day × window), not a fixed bucket.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Holidays & leave in window</CardTitle></div></CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {project.plan.holidays.filter((h) => h.date >= project.plan.startDate && (!sched.finish || h.date <= sched.finish)).map((h) => <li key={h.date} className="flex justify-between"><span>{h.label}</span><span className="tabular-nums text-muted-foreground">{fmtDate(h.date)}</span></li>)}
              {leave.map(({ r, l }) => <li key={l.id} className="flex justify-between"><span>{r.name} — {l.label}</span><span className="tabular-nums text-muted-foreground">{fmtShort(l.from)} – {fmtShort(l.to)}</span></li>)}
              {!project.plan.holidays.length && !leave.length && <li className="text-muted-foreground">None in the plan window.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ---------------- scenarios ---------------- */

function Scenarios({ project, est, sched, pool, currency }: { project: Project; est: EstimateResult; sched: ScheduleResult; pool: Resource[]; currency: string }) {
  const { update, derived } = useActive();
  const toast = useToast();
  const [name, setName] = React.useState("");
  const [start, setStart] = React.useState(project.plan.startDate);
  const [scope, setScope] = React.useState(100);
  const [team, setTeam] = React.useState<TeamMember[]>(project.plan.team);
  const [addId, setAddId] = React.useState("");
  const [applyId, setApplyId] = React.useState<string | null>(null);
  React.useEffect(() => { setTeam(project.plan.team); setStart(project.plan.startDate); }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const preview = React.useMemo(() => (isValidISO(start) ? planProject(project, est, pool, { startDate: start, team, scopeFactor: scope / 100, booked: derived.bookedBefore[project.id] }) : null), [project, est, pool, start, team, scope, derived.bookedBefore]);
  const summary = (r: ScheduleResult): PlanScenario["result"] => ({ finish: r.finish, cost: r.cost, hours: r.hours, peakUtil: r.peakUtilization, unscheduled: r.unscheduledCount });
  const rows: { id: string; name: string; start: string; scope: number; size: number; result: PlanScenario["result"]; baseline?: boolean }[] = [
    { id: "base", name: "Current plan", start: project.plan.startDate, scope: 1, size: project.plan.team.length, result: summary(sched), baseline: true },
    ...project.scenarios.map((s) => ({ id: s.id, name: s.name, start: s.startDate, scope: s.scopeFactor, size: s.team.length, result: s.result })),
  ];
  const delta = (f: string | null): string => (f && sched.finish ? (diffDays(sched.finish, f) === 0 ? "same" : diffDays(sched.finish, f) > 0 ? `+${diffDays(sched.finish, f)} d` : `${diffDays(sched.finish, f)} d`) : "—");
  const save = (): void => {
    if (!preview) return;
    const s: PlanScenario = { id: uid("sc"), name: name.trim() || `Scenario ${project.scenarios.length + 1}`, createdAt: new Date().toISOString(), startDate: start, team, scopeFactor: scope / 100, result: summary(preview) };
    update((p) => ({ ...p, scenarios: [...p.scenarios, s] }), { area: "Scenario", message: `Saved scenario "${s.name}"` });
    setName("");
    toast(`Scenario "${s.name}" saved`);
  };
  const target = applyId ? project.scenarios.find((s) => s.id === applyId) : undefined;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,420px)_1fr]">
      <Card>
        <CardHeader><div><CardTitle>What-if</CardTitle><CardDescription>Change start, scope or team. The preview reschedules with the same engine and the same shared-pool bookings.</CardDescription></div></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" error={isValidISO(start) ? null : "Invalid date"}>{(a) => <Input {...a} type="date" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
            <Field label="Scope %" hint="100 = as estimated">{(a) => <NumberInput {...a} value={scope} min={10} max={300} step={5} onCommit={(v) => setScope(v ?? 100)} />}</Field>
          </div>
          <div>
            <span className="text-xs font-medium text-foreground/80">Team</span>
            <ul className="mt-1 space-y-1">
              {team.map((m) => {
                const r = pool.find((x) => x.id === m.resourceId);
                if (!r) return null;
                return (
                  <li key={m.resourceId} className="flex items-center gap-2 text-sm">
                    <RoleChip role={r.role} short /><span className="min-w-0 flex-1 truncate">{r.name}</span>
                    <NumberInput aria-label={`${r.name} scenario allocation`} value={m.allocationPct} min={0} max={100} step={5} className="h-8 w-[68px]" onCommit={(v) => setTeam(team.map((x) => (x.resourceId === m.resourceId ? { ...x, allocationPct: v ?? 0 } : x)))} />
                    <Button variant="ghost" size="iconSm" aria-label={`Remove ${r.name} from scenario`} onClick={() => setTeam(team.filter((x) => x.resourceId !== m.resourceId))}><Trash2 /></Button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex gap-2">
              <Select aria-label="Add resource to scenario" value={addId} onChange={(e) => setAddId(e.target.value)} className="h-8 flex-1">
                <option value="">Add person…</option>
                {pool.filter((r) => !team.some((m) => m.resourceId === r.id)).map((r) => <option key={r.id} value={r.id}>{r.name} — {ROLE_LABEL[r.role]}</option>)}
              </Select>
              <Button size="sm" variant="outline" disabled={!addId} onClick={() => { setTeam([...team, { resourceId: addId, allocationPct: 100 }]); setAddId(""); }}><Plus /> Add</Button>
            </div>
          </div>
          {preview && (
            <div className="rounded-md border bg-muted/40 p-3 text-sm">
              <div className="flex justify-between"><span>Finish</span><b>{fmtDate(preview.finish)} <span className="font-normal text-muted-foreground">({delta(preview.finish)})</span></b></div>
              <div className="flex justify-between"><span>Labour cost</span><b>{fmtMoney(preview.cost, currency)}</b></div>
              <div className="flex justify-between"><span>Peak utilisation</span><b>{fmtNum(preview.peakUtilization * 100)}%</b></div>
              <div className="flex justify-between"><span>Unschedulable tasks</span><b>{preview.unscheduledCount}</b></div>
            </div>
          )}
          <div className="flex gap-2">
            <Input aria-label="Scenario name" placeholder="Scenario name, e.g. +1 developer" value={name} onChange={(e) => setName(e.target.value)} />
            <Button onClick={save} disabled={!preview}>Save scenario</Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><div><CardTitle>Compare</CardTitle><CardDescription>Saved results are snapshots; re-save after changing the estimate.</CardDescription></div></CardHeader>
        <CardContent>
          <TableWrap label="Scenario comparison">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead><tr><Th>Scenario</Th><Th>Start</Th><Th className="text-right">Scope</Th><Th className="text-right">Team</Th><Th>Finish</Th><Th className="text-right">Δ</Th><Th className="text-right">Cost</Th><Th className="text-right">Peak</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.baseline ? "bg-primary/5" : undefined}>
                    <Td className="font-medium">{r.name}</Td>
                    <Td>{fmtShort(r.start)}</Td>
                    <Td className="text-right">{fmtNum(r.scope * 100)}%</Td>
                    <Td className="text-right">{r.size}</Td>
                    <Td>{fmtDate(r.result.finish)}{r.result.unscheduled > 0 && <Badge variant="danger" className="ml-1">{r.result.unscheduled} unsched.</Badge>}</Td>
                    <Td className="text-right tabular-nums">{r.baseline ? "—" : delta(r.result.finish)}</Td>
                    <Td className="text-right tabular-nums">{fmtMoney(r.result.cost, currency)}</Td>
                    <Td className="text-right tabular-nums">{fmtNum(r.result.peakUtil * 100)}%</Td>
                    <Td>
                      {!r.baseline && (
                        <span className="flex justify-end gap-1">
                          <Button size="sm" variant="outline" onClick={() => setApplyId(r.id)}>Apply</Button>
                          <Button size="iconSm" variant="ghost" aria-label={`Delete scenario ${r.name}`} onClick={() => update((p) => ({ ...p, scenarios: p.scenarios.filter((s) => s.id !== r.id) }), { area: "Scenario", message: `Deleted scenario "${r.name}"` })}><Trash2 /></Button>
                        </span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          {project.scenarios.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No saved scenarios. Try adding a developer or moving the start date, then save.</p>}
        </CardContent>
      </Card>
      <Dialog open={!!target} onOpenChange={(o) => !o && setApplyId(null)}>
        <DialogContent>
          <DialogTitle>Apply “{target?.name}”?</DialogTitle>
          <DialogDescription>This replaces the plan's start date and team. Scope % is not applied to the estimate — change scope in the Estimation Studio. The change is audited and you can save a version first.</DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApplyId(null)}>Cancel</Button>
            <Button onClick={() => { if (target) { update((p) => ({ ...p, plan: { ...p.plan, startDate: target.startDate, team: target.team } }), { area: "Scenario", message: `Applied scenario "${target.name}"` }); toast(`Applied "${target.name}"`); } setApplyId(null); }}>Apply to plan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Issues({ sched, names }: { sched: ScheduleResult; names: Record<string, string> }) {
  if (!sched.issues.length) return <EmptyState title="No scheduling issues">Every task has a role, capacity and an acyclic path.</EmptyState>;
  const order = { error: 0, warning: 1, info: 2 } as const;
  return (
    <Card>
      <CardContent className="pt-5">
        {sched.cycle.length > 0 && <Callout tone="warning" className="mb-3" title="Dependency cycle">{sched.cycle.map((id) => names[id] ?? id).join(" → ")}</Callout>}
        <ul className="divide-y">
          {[...sched.issues].sort((a, b) => order[a.severity] - order[b.severity]).map((i, k) => (
            <li key={k} className="flex items-start gap-2 py-2 text-sm">
              <Badge variant={i.severity === "error" ? "danger" : i.severity === "warning" ? "warning" : "muted"}>{i.severity}</Badge>
              <div><div>{i.message}</div>{i.taskId && <div className="text-xs text-muted-foreground">{names[i.taskId] ?? i.taskId}</div>}</div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

