import * as React from "react";
import { Plus, Pencil, Trash2, Search, ShieldAlert, Ban } from "lucide-react";
import { useActive } from "@/store/AppStore";
import { PageHeader, Kpi, Callout, NoProject } from "@/components/shared/common";
import { useToast } from "@/components/shared/toast";
import { Card, CardContent } from "@/components/ui/card";
import { Input, NumberInput, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch, TableWrap, Th, Td, EmptyState } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { GATES } from "@/engine/wbs";
import type { GateId, RaidItem, RaidType } from "@/domain/types";
import { fmtDate } from "@/lib/dates";
import { fmtHours, round1, uid } from "@/lib/utils";

const TYPES: RaidType[] = ["Risk", "Assumption", "Issue", "Dependency", "Decision", "Clarification"];
const STATUSES: RaidItem["status"][] = ["Open", "In progress", "Closed", "Accepted"];

const blank = (type: RaidType): RaidItem => ({ id: uid("raid"), type, title: "", description: "", owner: "", dueDate: "", status: "Open", priority: "Medium", storyIds: [], ...(type === "Risk" ? { probability: 0.3, impactHours: 16, coveredInTaskRange: false } : {}) });

export function Raid() {
  const { project, est, update } = useActive();
  const toast = useToast();
  const [type, setType] = React.useState<RaidType | "All">("All");
  const [status, setStatus] = React.useState<"Active" | "All" | RaidItem["status"]>("Active");
  const [q, setQ] = React.useState("");
  const [edit, setEdit] = React.useState<RaidItem | null>(null);
  const [isNew, setIsNew] = React.useState(false);
  const [del, setDel] = React.useState<RaidItem | null>(null);
  if (!project) return <NoProject />;

  const items = project.raid.filter((r) => (type === "All" || r.type === type) && (status === "All" || (status === "Active" ? r.status !== "Closed" : r.status === status)) && (!q || `${r.title} ${r.description} ${r.owner}`.toLowerCase().includes(q.toLowerCase())));
  const open = project.raid.filter((r) => r.status !== "Closed");
  const blockers = open.filter((r) => r.blocker);
  const ext = open.filter((r) => r.type === "Dependency" && (r.leadTimeDays ?? 0) > 0);
  const overdue = open.filter((r) => r.dueDate && r.dueDate < project.plan.startDate && r.type === "Clarification");
  const ev = (r: RaidItem): number | null => (r.type === "Risk" ? round1((r.probability ?? 0) * (r.impactHours ?? 0)) : null);

  const save = (item: RaidItem): void => {
    update((p) => ({ ...p, raid: isNew ? [...p.raid, item] : p.raid.map((r) => (r.id === item.id ? item : r)) }), { area: "RAID", message: `${isNew ? "Added" : "Updated"} ${item.type.toLowerCase()} "${item.title}"` });
    toast(isNew ? `${item.type} added` : `${item.type} updated`);
    setEdit(null);
  };

  return (
    <div>
      <PageHeader
        title="RAID & decisions"
        description="Risks, assumptions, issues, dependencies, decisions and open questions. Risk expected values feed the estimate's risk reserve unless already covered inside task ranges; external lead times feed the plan."
        actions={<Button onClick={() => { setIsNew(true); setEdit(blank("Risk")); }}><Plus /> Add item</Button>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<ShieldAlert />} label="Risk reserve" value={fmtHours(est?.riskReserve.hours ?? 0)} sub={`${est?.riskReserve.items.length ?? 0} risks · ${est?.riskReserve.excludedAsCovered.length ?? 0} covered in ranges`} />
        <Kpi icon={<Ban />} label="Open blockers" value={blockers.length} tone={blockers.length ? "danger" : undefined} sub={blockers[0]?.title} />
        <Kpi label="External dependencies" value={ext.length} sub={ext.length ? `longest ${Math.max(...ext.map((d) => d.leadTimeDays ?? 0))} working days` : "none with lead time"} />
        <Kpi label="Open questions" value={open.filter((r) => r.type === "Clarification").length} sub={overdue.length ? `${overdue.length} due before start` : "Unknowns lower confidence"} tone={overdue.length ? "warning" : undefined} />
      </div>
      <Card>
        <CardContent className="pt-5">
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input aria-label="Search RAID" placeholder="Search title, description, owner" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
            </div>
            <Select aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value as RaidType | "All")} className="w-40"><option value="All">All types</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
            <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-36"><option value="Active">Not closed</option><option value="All">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Select>
          </div>
          {items.length === 0 ? <EmptyState title="Nothing matches">Change the filters, or add an item.</EmptyState> : (
            <TableWrap label="RAID log">
              <table className="w-full min-w-[980px] border-collapse text-sm">
                <thead><tr><Th>Type</Th><Th>Title</Th><Th>Owner</Th><Th>Due</Th><Th>Priority</Th><Th>Status</Th><Th className="text-right">EV (h)</Th><Th>Plan effect</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r.id} className="align-top">
                      <Td><Badge variant={r.type === "Risk" ? "warning" : r.type === "Issue" ? "danger" : r.type === "Decision" ? "navy" : "muted"}>{r.type}</Badge></Td>
                      <Td className="max-w-[340px]"><div className="font-medium">{r.title}</div>{r.description && <div className="line-clamp-2 text-xs text-muted-foreground">{r.description}</div>}</Td>
                      <Td className="text-xs">{r.owner || <span className="text-warning">Unassigned</span>}</Td>
                      <Td className="text-xs tabular-nums">{r.dueDate ? fmtDate(r.dueDate) : "—"}</Td>
                      <Td><Badge variant={r.priority === "High" ? "danger" : r.priority === "Medium" ? "warning" : "muted"}>{r.priority}</Badge></Td>
                      <Td className="text-xs">{r.status}</Td>
                      <Td className="text-right tabular-nums">{ev(r) == null ? "—" : r.coveredInTaskRange ? <span className="text-muted-foreground line-through" title="Covered in task ranges; excluded from reserve">{ev(r)}</span> : ev(r)}</Td>
                      <Td className="text-xs">
                        {r.blocker && <Badge variant="danger" className="mr-1">Blocker</Badge>}
                        {r.type === "Dependency" && (r.leadTimeDays ?? 0) > 0 && <span>{r.leadTimeDays} wd lead time{r.blocksGate ? ` → ${r.blocksGate}` : r.systemId ? " → linked build" : ""}</span>}
                      </Td>
                      <Td>
                        <span className="flex justify-end gap-1">
                          <Button size="iconSm" variant="ghost" aria-label={`Edit ${r.title}`} onClick={() => { setIsNew(false); setEdit(r); }}><Pencil /></Button>
                          <Button size="iconSm" variant="ghost" aria-label={`Delete ${r.title}`} onClick={() => setDel(r)}><Trash2 /></Button>
                        </span>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </CardContent>
      </Card>
      <Callout className="mt-4">Do not record secrets, credentials or personal data here. This log is stored in this browser only.</Callout>
      <RaidDialog item={edit} isNew={isNew} systems={project.intake.systems.map((s) => ({ id: s.id, name: s.name }))} stories={project.stories.map((s) => ({ id: s.id, label: `${s.sourceId} ${s.title}` }))} onClose={() => setEdit(null)} onSave={save} />
      <Dialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <DialogContent>
          <DialogTitle>Delete “{del?.title}”?</DialogTitle>
          <DialogDescription>Consider closing it instead so the decision trail stays visible. Deleting removes it from the reserve and the plan.</DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => { if (del) update((p) => ({ ...p, raid: p.raid.map((r) => (r.id === del.id ? { ...r, status: "Closed" } : r)) }), { area: "RAID", message: `Closed "${del.title}"` }); setDel(null); }}>Close instead</Button>
            <Button variant="destructive" onClick={() => { if (del) update((p) => ({ ...p, raid: p.raid.filter((r) => r.id !== del.id) }), { area: "RAID", message: `Deleted "${del.title}"` }); setDel(null); }}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RaidDialog({ item, isNew, systems, stories, onClose, onSave }: { item: RaidItem | null; isNew: boolean; systems: { id: string; name: string }[]; stories: { id: string; label: string }[]; onClose: () => void; onSave: (r: RaidItem) => void }) {
  const [d, setD] = React.useState<RaidItem | null>(item);
  React.useEffect(() => setD(item), [item]);
  if (!d) return null;
  const set = (patch: Partial<RaidItem>): void => setD({ ...d, ...patch });
  const titleErr = d.title.trim() ? null : "Title is required";
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent wide>
        <DialogTitle>{isNew ? "Add RAID item" : `Edit ${d.type.toLowerCase()}`}</DialogTitle>
        <DialogDescription>Synthetic data only. Owners are role names, not real people.</DialogDescription>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Type">{(a) => <Select {...a} value={d.type} onChange={(e) => set({ type: e.target.value as RaidType })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select>}</Field>
          <Field label="Title" error={titleErr}>{(a) => <Input {...a} value={d.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
          <Field label="Description" className="sm:col-span-2">{(a) => <Textarea {...a} rows={3} value={d.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
          <Field label="Owner (role)">{(a) => <Input {...a} value={d.owner} onChange={(e) => set({ owner: e.target.value })} />}</Field>
          <Field label="Due date">{(a) => <Input {...a} type="date" value={d.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />}</Field>
          <Field label="Priority">{(a) => <Select {...a} value={d.priority} onChange={(e) => set({ priority: e.target.value as RaidItem["priority"] })}><option>High</option><option>Medium</option><option>Low</option></Select>}</Field>
          <Field label="Status">{(a) => <Select {...a} value={d.status} onChange={(e) => set({ status: e.target.value as RaidItem["status"] })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
          <Field label="Impact" className="sm:col-span-2">{(a) => <Input {...a} value={d.impact ?? ""} onChange={(e) => set({ impact: e.target.value })} />}</Field>
          {d.type === "Risk" && (
            <fieldset className="grid gap-3 rounded-md border p-3 sm:col-span-2 sm:grid-cols-3">
              <legend className="px-1 text-xs font-semibold">Risk reserve</legend>
              <Field label="Probability (0–1)">{(a) => <NumberInput {...a} value={d.probability ?? 0} min={0} max={1} step={0.05} onCommit={(v) => set({ probability: v ?? 0 })} />}</Field>
              <Field label="Impact hours">{(a) => <NumberInput {...a} value={d.impactHours ?? 0} min={0} onCommit={(v) => set({ impactHours: v ?? 0 })} />}</Field>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-foreground/80">Already in task ranges?</span>
                <div className="flex h-9 items-center gap-2"><Switch label="Covered in task ranges" checked={!!d.coveredInTaskRange} onCheckedChange={(v) => set({ coveredInTaskRange: v })} /><span className="text-xs text-muted-foreground">{d.coveredInTaskRange ? "Excluded (no double count)" : `Adds ${round1((d.probability ?? 0) * (d.impactHours ?? 0))} h`}</span></div>
              </div>
            </fieldset>
          )}
          {d.type === "Dependency" && (
            <fieldset className="grid gap-3 rounded-md border p-3 sm:col-span-2 sm:grid-cols-2">
              <legend className="px-1 text-xs font-semibold">External dependency</legend>
              <Field label="External team">{(a) => <Input {...a} value={d.externalTeam ?? ""} onChange={(e) => set({ externalTeam: e.target.value })} />}</Field>
              <Field label="Lead time (working days)" hint="Elapsed time, not internal hours">{(a) => <NumberInput {...a} value={d.leadTimeDays ?? 0} min={0} max={250} onCommit={(v) => set({ leadTimeDays: v ?? 0 })} />}</Field>
              <Field label="Requested at gate">{(a) => <Select {...a} value={d.raisedAtGate ?? "G0"} onChange={(e) => set({ raisedAtGate: e.target.value as GateId })}>{GATES.map((g) => <option key={g.id} value={g.id}>{g.id} · {g.name}</option>)}</Select>}</Field>
              <Field label="Linked system" hint="Build tasks for this system wait for it">{(a) => <Select {...a} value={d.systemId ?? ""} onChange={(e) => set({ systemId: e.target.value || undefined })}><option value="">None — blocks a gate instead</option>{systems.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}</Field>
              {!d.systemId && <Field label="Blocks gate">{(a) => <Select {...a} value={d.blocksGate ?? "G3"} onChange={(e) => set({ blocksGate: e.target.value as GateId })}>{GATES.map((g) => <option key={g.id} value={g.id}>{g.id} · {g.name}</option>)}</Select>}</Field>}
            </fieldset>
          )}
          <div className="flex items-center gap-2 sm:col-span-2"><Switch label="Blocker" checked={!!d.blocker} onCheckedChange={(v) => set({ blocker: v })} /><span className="text-sm">Blocker — must be resolved before the affected work can start</span></div>
          {stories.length > 0 && (
            <Field label="Linked stories" className="sm:col-span-2" hint="Ctrl/Cmd-click to select several">{(a) => (
              <select {...a} multiple value={d.storyIds} onChange={(e) => set({ storyIds: [...e.target.selectedOptions].map((o) => o.value) })} className="h-28 rounded-md border border-input bg-card px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {stories.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            )}</Field>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!!titleErr} onClick={() => onSave({ ...d, title: d.title.trim() })}>{isNew ? "Add item" : "Save changes"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
