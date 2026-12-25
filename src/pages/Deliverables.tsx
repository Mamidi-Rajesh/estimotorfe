import * as React from "react";
import { Plus, Trash2, PackageCheck } from "lucide-react";
import { useActive } from "@/store/AppStore";
import { PageHeader, Kpi, NoProject, RoleChip } from "@/components/shared/common";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input, NumberInput, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch, TableWrap, Th, Td, Progress } from "@/components/ui/misc";
import { PHASES, PHASE_LABEL, ROLES, ROLE_LABEL, type Deliverable, type Phase, type Role } from "@/domain/types";
import { fmtDate } from "@/lib/dates";
import { cn, fmtHours, uid } from "@/lib/utils";

const STATUSES: Deliverable["status"][] = ["Not started", "In progress", "In review", "Accepted", "N/A"];

export function Deliverables() {
  const { project, est, sched, update } = useActive();
  const [confirm, setConfirm] = React.useState<string | null>(null);
  if (!project) return <NoProject />;

  const taskHours = new Map((est?.counted ?? []).map((t) => [t.key, t.expected]));
  const liveHours = (d: Deliverable): number | null => {
    const hits = d.taskKeys.filter((k) => taskHours.has(k));
    return hits.length ? hits.reduce((s, k) => s + (taskHours.get(k) ?? 0), 0) : null;
  };
  const due = (d: Deliverable): string | null => {
    const ends = d.taskKeys.map((k) => sched?.tasks[k]?.end).filter((x): x is string => !!x).sort();
    return ends[ends.length - 1] ?? null;
  };
  const set = (id: string, patch: Partial<Deliverable>, msg?: string): void =>
    update((p) => ({ ...p, deliverables: p.deliverables.map((d) => (d.id === id ? { ...d, ...patch } : d)) }), msg ? { area: "Deliverables", message: msg } : undefined);

  const applicable = project.deliverables.filter((d) => d.applicable);
  const accepted = applicable.filter((d) => d.status === "Accepted").length;
  const noOwnerTask = applicable.filter((d) => liveHours(d) == null && d.hours === 0);

  return (
    <div>
      <PageHeader
        title="Deliverables"
        description="SDLC documents and artefacts. Mark what applies to this engagement; hours come live from the estimate tasks that produce each deliverable, so nothing is counted twice."
        actions={<Button onClick={() => update((p) => ({ ...p, deliverables: [...p.deliverables, { id: uid("dl"), name: "New deliverable", phase: "BUILD", owner: "ARCH", applicable: true, hours: 0, status: "Not started", dependencies: "", acceptance: "", storyIds: [], taskKeys: [] }] }), { area: "Deliverables", message: "Added deliverable" })}><Plus /> Add deliverable</Button>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<PackageCheck />} label="Applicable" value={`${applicable.length} / ${project.deliverables.length}`} />
        <Kpi label="Accepted" value={accepted} sub={<Progress value={applicable.length ? (accepted / applicable.length) * 100 : 0} label="Deliverables accepted" />} />
        <Kpi label="Hours (from tasks)" value={fmtHours(applicable.reduce((s, d) => s + (liveHours(d) ?? d.hours), 0))} sub="Already inside the estimate" />
        <Kpi label="No linked effort" value={noOwnerTask.length} tone={noOwnerTask.length ? "warning" : undefined} sub="Add hours or link tasks" />
      </div>
      {PHASES.map((ph: Phase) => {
        const list = project.deliverables.filter((d) => d.phase === ph);
        if (!list.length) return null;
        return (
          <Card key={ph} className="mb-4">
            <CardHeader><div><CardTitle>{PHASE_LABEL[ph]}</CardTitle><CardDescription>{list.filter((d) => d.applicable).length} applicable</CardDescription></div></CardHeader>
            <CardContent>
              <TableWrap label={`${PHASE_LABEL[ph]} deliverables`}>
                <table className="w-full min-w-[1000px] border-collapse text-sm">
                  <thead><tr><Th className="w-16">Applies</Th><Th>Deliverable</Th><Th>Owner</Th><Th className="text-right">Hours</Th><Th>Planned end</Th><Th>Status</Th><Th>Acceptance criteria</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
                  <tbody>
                    {list.map((d) => {
                      const live = liveHours(d);
                      return (
                        <tr key={d.id} className={cn("align-top", !d.applicable && "opacity-55")}>
                          <Td><Switch label={`${d.name} applicable`} checked={d.applicable} onCheckedChange={(v) => set(d.id, { applicable: v, status: v ? (d.status === "N/A" ? "Not started" : d.status) : "N/A" }, `${d.name}: ${v ? "applicable" : "not applicable"}`)} /></Td>
                          <Td className="min-w-[220px]">
                            <Input aria-label="Deliverable name" value={d.name} onChange={(e) => set(d.id, { name: e.target.value })} className="h-8" />
                            {d.dependencies && <div className="mt-1 text-[11px] text-muted-foreground">Depends on: {d.dependencies}</div>}
                          </Td>
                          <Td><Select aria-label="Owner role" value={d.owner} onChange={(e) => set(d.id, { owner: e.target.value as Role })} className="h-8 w-36">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select><div className="mt-1"><RoleChip role={d.owner} short /></div></Td>
                          <Td className="text-right">
                            {live != null ? <span className="tabular-nums" title={`From tasks: ${d.taskKeys.filter((k) => taskHours.has(k)).join(", ")}`}>{fmtHours(live)}<div className="text-[10px] text-muted-foreground">from estimate</div></span>
                              : <><NumberInput aria-label={`${d.name} extra hours`} value={d.hours} min={0} className="ml-auto h-8 w-20" onCommit={(v) => set(d.id, { hours: v ?? 0 }, `${d.name} hours ${v}`)} /><div className="text-[10px] text-warning">not in estimate</div></>}
                          </Td>
                          <Td className="text-xs tabular-nums">{fmtDate(due(d))}</Td>
                          <Td><Select aria-label="Status" value={d.status} onChange={(e) => set(d.id, { status: e.target.value as Deliverable["status"] }, `${d.name} → ${e.target.value}`)} className="h-8 w-32">{STATUSES.map((s) => <option key={s}>{s}</option>)}</Select></Td>
                          <Td className="min-w-[240px]"><Input aria-label="Acceptance criteria" value={d.acceptance} onChange={(e) => set(d.id, { acceptance: e.target.value })} className="h-8" /></Td>
                          <Td>
                            {confirm === d.id ? (
                              <span className="flex gap-1"><Button size="sm" variant="destructive" onClick={() => { update((p) => ({ ...p, deliverables: p.deliverables.filter((x) => x.id !== d.id) }), { area: "Deliverables", message: `Deleted ${d.name}` }); setConfirm(null); }}>Delete</Button><Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button></span>
                            ) : <Button size="iconSm" variant="ghost" aria-label={`Delete ${d.name}`} onClick={() => setConfirm(d.id)}><Trash2 /></Button>}
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableWrap>
            </CardContent>
          </Card>
        );
      })}
      <p className="text-xs text-muted-foreground">Manual hours on a deliverable without linked tasks are shown for visibility only and are not added to the estimate. Add a manual WBS task in the Estimation Studio to include them.</p>
    </div>
  );
}
