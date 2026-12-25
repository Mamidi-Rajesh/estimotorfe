import * as React from "react";
import { Plus, Trash2, CalendarOff, Users, Grid3x3, Flame } from "lucide-react";
import { useStore } from "@/store/AppStore";
import { PageHeader, Callout, Computing } from "@/components/shared/common";
import { Heatmap } from "@/components/shared/Heatmap";
import { useToast } from "@/components/shared/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input, NumberInput, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch, TableWrap, Th, Td } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { ROLES, ROLE_LABEL, type Resource, type Role } from "@/domain/types";
import { dailyCapacity, mergeUsed, weekSum, weeksBetween } from "@/lib/capacity";
import { addDays } from "@/lib/dates";
import { uid, fmtNum, cn } from "@/lib/utils";

export function Resources() {
  return (
    <div>
      <PageHeader
        title="Resource pool"
        description="One shared pool for all projects. Allocations above 100% are flagged, and the portfolio scheduler gives lower-priority projects only the capacity that is actually left — no false parallel capacity. Names are synthetic role placeholders."
      />
      <Tabs defaultValue="pool">
        <TabsList aria-label="Resource sections">
          <TabsTrigger value="pool"><Users /> Pool</TabsTrigger>
          <TabsTrigger value="alloc"><Grid3x3 /> Allocation matrix</TabsTrigger>
          <TabsTrigger value="heat"><Flame /> Portfolio utilisation</TabsTrigger>
        </TabsList>
        <TabsContent value="pool"><Pool /></TabsContent>
        <TabsContent value="alloc"><Allocation /></TabsContent>
        <TabsContent value="heat"><PortfolioHeat /></TabsContent>
      </Tabs>
    </div>
  );
}

function Pool() {
  const { state, setResources, updateProject } = useStore();
  const toast = useToast();
  const [leaveFor, setLeaveFor] = React.useState<Resource | null>(null);
  const [del, setDel] = React.useState<string | null>(null);
  const upd = (id: string, patch: Partial<Resource>): void => setResources((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const usage = (id: string): number => state.projects.filter((p) => p.plan.team.some((m) => m.resourceId === id)).length;
  return (
    <Card>
      <CardHeader>
        <div><CardTitle>People & roles</CardTitle><CardDescription>Availability % × hours/day = daily capacity across all projects. Leave and holidays remove capacity.</CardDescription></div>
        <Button size="sm" onClick={() => setResources((rs) => [...rs, { id: uid("r"), name: `New resource ${rs.length + 1}`, role: "DEV", skills: [], availabilityPct: 100, hoursPerDay: 8, rate: state.settings.defaultRates.DEV, timeZone: "UTC+00:00", leave: [], external: false }])}><Plus /> Add resource</Button>
      </CardHeader>
      <CardContent>
        <TableWrap label="Resource pool">
          <table className="w-full min-w-[1120px] border-collapse">
            <thead><tr><Th>Name (synthetic)</Th><Th>Role</Th><Th>Skills</Th><Th className="w-24">Avail. %</Th><Th className="w-20">h/day</Th><Th className="w-24">Rate / h</Th><Th>Time zone</Th><Th>External</Th><Th>Leave</Th><Th>Projects</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {state.resources.map((r) => (
                <tr key={r.id}>
                  <Td><Input aria-label="Name" value={r.name} onChange={(e) => upd(r.id, { name: e.target.value })} className="h-8 min-w-[170px]" /></Td>
                  <Td><Select aria-label="Role" value={r.role} onChange={(e) => upd(r.id, { role: e.target.value as Role })} className="h-8 w-40">{ROLES.map((x) => <option key={x} value={x}>{ROLE_LABEL[x]}</option>)}</Select></Td>
                  <Td><Input aria-label="Skills" value={r.skills.join(", ")} onChange={(e) => upd(r.id, { skills: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} className="h-8 min-w-[150px]" /></Td>
                  <Td><NumberInput aria-label="Availability percent" value={r.availabilityPct} min={0} max={100} className="h-8" onCommit={(v) => upd(r.id, { availabilityPct: v ?? 0 })} /></Td>
                  <Td><NumberInput aria-label="Hours per day" value={r.hoursPerDay} min={0} max={12} step={0.5} className="h-8" onCommit={(v) => upd(r.id, { hoursPerDay: v ?? 0 })} /></Td>
                  <Td><NumberInput aria-label="Rate" value={r.rate} min={0} className="h-8" onCommit={(v) => upd(r.id, { rate: v ?? 0 })} /></Td>
                  <Td><Input aria-label="Time zone" value={r.timeZone} onChange={(e) => upd(r.id, { timeZone: e.target.value })} className="h-8 w-28" /></Td>
                  <Td><Switch label={`${r.name} external`} checked={r.external} onCheckedChange={(v) => upd(r.id, { external: v })} /></Td>
                  <Td><Button size="sm" variant="outline" onClick={() => setLeaveFor(r)}><CalendarOff /> {r.leave.length}</Button></Td>
                  <Td className="text-xs">{usage(r.id)}</Td>
                  <Td>
                    {del === r.id ? (
                      <span className="flex gap-1">
                        <Button size="sm" variant="destructive" onClick={() => { setResources((rs) => rs.filter((x) => x.id !== r.id)); state.projects.forEach((p) => p.plan.team.some((m) => m.resourceId === r.id) && updateProject(p.id, (x) => ({ ...x, plan: { ...x.plan, team: x.plan.team.filter((m) => m.resourceId !== r.id) } }), { area: "Team", message: `Removed ${r.name} (deleted from pool)` })); setDel(null); toast(`${r.name} removed`); }}>Delete</Button>
                        <Button size="sm" variant="ghost" onClick={() => setDel(null)}>Cancel</Button>
                      </span>
                    ) : <Button variant="ghost" size="iconSm" aria-label={`Delete ${r.name}`} onClick={() => setDel(r.id)}><Trash2 /></Button>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        {del && <p role="alert" className="mt-2 text-sm text-destructive">Deleting removes this resource from {usage(del)} project team(s). Their work will need another resource.</p>}
      </CardContent>
      <LeaveDialog resource={leaveFor} onClose={() => setLeaveFor(null)} onSave={(leave) => { if (leaveFor) upd(leaveFor.id, { leave }); setLeaveFor(null); }} />
    </Card>
  );
}

function LeaveDialog({ resource, onClose, onSave }: { resource: Resource | null; onClose: () => void; onSave: (l: Resource["leave"]) => void }) {
  const [list, setList] = React.useState<Resource["leave"]>([]);
  React.useEffect(() => setList(resource?.leave ?? []), [resource]);
  const bad = list.some((l) => !l.from || !l.to || l.to < l.from);
  return (
    <Dialog open={!!resource} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Leave — {resource?.name}</DialogTitle>
        <DialogDescription>Dates are inclusive. Capacity is zero on these days.</DialogDescription>
        <ul className="mt-4 space-y-2">
          {list.map((l, i) => (
            <li key={l.id} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
              <Field label="From">{(a) => <Input {...a} type="date" value={l.from} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />}</Field>
              <Field label="To" error={l.to && l.from && l.to < l.from ? "Before start" : null}>{(a) => <Input {...a} type="date" value={l.to} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} />}</Field>
              <Field label="Label">{(a) => <Input {...a} value={l.label} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />}</Field>
              <Button variant="ghost" size="icon" aria-label="Remove leave" onClick={() => setList(list.filter((_, j) => j !== i))}><Trash2 /></Button>
            </li>
          ))}
        </ul>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setList([...list, { id: uid("lv"), from: "2027-03-01", to: "2027-03-05", label: "Leave" }])}><Plus /> Add leave</Button>
        <DialogFooter><Button disabled={bad} onClick={() => onSave(list)}>Save leave</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Allocation() {
  const { state, updateProject } = useStore();
  const projects = state.projects.filter((p) => p.status !== "Archived");
  return (
    <Card>
      <CardHeader><div><CardTitle>Allocation across projects</CardTitle><CardDescription>Share of each person's availability given to each project. Totals above 100% are over-allocation; the scheduler won't invent capacity.</CardDescription></div></CardHeader>
      <CardContent>
        <TableWrap label="Allocation matrix">
          <table className="w-full min-w-[820px] border-collapse">
            <thead><tr><Th>Resource</Th>{projects.map((p) => <Th key={p.id} className="text-center" title={p.name}>{p.code}<div className="font-normal">P{p.plan.priority}</div></Th>)}<Th className="text-right">Total</Th></tr></thead>
            <tbody>
              {state.resources.map((r) => {
                const total = projects.reduce((s, p) => s + (p.plan.team.find((m) => m.resourceId === r.id)?.allocationPct ?? 0), 0);
                return (
                  <tr key={r.id}>
                    <Td><span className="font-medium">{r.name}</span><div className="text-[11px] text-muted-foreground">{ROLE_LABEL[r.role]}</div></Td>
                    {projects.map((p) => {
                      const m = p.plan.team.find((x) => x.resourceId === r.id);
                      return (
                        <Td key={p.id} className="text-center">
                          <NumberInput aria-label={`${r.name} allocation to ${p.code}`} value={m?.allocationPct ?? 0} min={0} max={100} step={5} className={cn("mx-auto h-8 w-[72px] text-center", !m && "text-muted-foreground")}
                            onCommit={(v) => updateProject(p.id, (x) => {
                              const val = v ?? 0;
                              const team = x.plan.team.filter((t) => t.resourceId !== r.id);
                              return { ...x, plan: { ...x.plan, team: val > 0 ? [...team, { resourceId: r.id, allocationPct: val }] : team } };
                            }, { area: "Team", message: `${r.name} allocation ${v ?? 0}%` })} />
                        </Td>
                      );
                    })}
                    <Td className="text-right">{total > 100 ? <Badge variant="danger">{total}%</Badge> : total === 0 ? <span className="text-xs text-muted-foreground">Unassigned</span> : <span className="tabular-nums">{total}%</span>}</Td>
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

function PortfolioHeat() {
  const { state, derived } = useStore();
  const projects = state.projects.filter((p) => p.status !== "Archived");
  const scheds = projects.map((p) => derived.schedules[p.id]).filter((x): x is NonNullable<typeof x> => !!x);
  if (scheds.length !== projects.length) return <Computing />;
  const used = mergeUsed(scheds.map((s) => s.used));
  const start = projects.map((p) => p.plan.startDate).sort()[0] ?? "2027-01-04";
  const end = scheds.map((s) => s.finish).filter((x): x is string => !!x).sort().pop() ?? addDays(start, 120);
  const weeks = weeksBetween(start, end, 70);
  const holidays = new Set(projects.flatMap((p) => p.plan.holidays.map((h) => h.date)));
  const active = state.resources.filter((r) => Object.keys(used[r.id] ?? {}).length > 0);
  const capWeek = (r: Resource, w: string): number => { let c = 0; for (let i = 0; i < 7; i++) c += dailyCapacity(r, addDays(w, i), holidays); return c; };
  const peaks = active.map((r) => ({ r, peak: Math.max(0, ...weeks.map((w) => { const c = capWeek(r, w); return c > 0 ? weekSum(used[r.id], w) / c : 0; })) })).sort((a, b) => b.peak - a.peak);
  return (
    <div className="space-y-4">
      <Callout>Combined assignments from the portfolio schedule (all projects, priority order). Each project only received capacity left by higher-priority projects, so values never exceed 100% from task work; level-of-effort shortfalls are reported in each project's planner.</Callout>
      <Card>
        <CardHeader><div><CardTitle>Weekly utilisation — all projects</CardTitle><CardDescription>{weeks.length} weeks from {start}. Scroll horizontally; values are % of total availability.</CardDescription></div></CardHeader>
        <CardContent>
          <div className="hidden sm:block">
            <Heatmap label="Portfolio utilisation heatmap" rows={active.map((r) => ({ id: r.id, label: r.name, role: r.role, sub: `${r.availabilityPct}% × ${r.hoursPerDay} h` }))} weeks={weeks} cell={(rid, w) => { const r = state.resources.find((x) => x.id === rid)!; return { used: weekSum(used[rid], w), cap: capWeek(r, w) }; }} />
          </div>
          <ul className="space-y-1.5 sm:hidden" aria-label="Peak utilisation per resource">
            {peaks.map(({ r, peak }) => (
              <li key={r.id} className="flex items-center justify-between rounded border px-3 py-2 text-sm"><span>{r.name}</span><Badge variant={peak > 0.95 ? "danger" : peak > 0.75 ? "warning" : "muted"}>peak {fmtNum(peak * 100)}%</Badge></li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
