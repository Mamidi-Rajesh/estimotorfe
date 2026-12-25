import * as React from "react";
import { ChevronRight, Pencil, RotateCcw, EyeOff, Eye, Save, History, FileUp, Gauge, Table2, GitBranch, Layers, ShieldCheck, CopyMinus } from "lucide-react";
import { useActive, useStore } from "@/store/AppStore";
import { PageHeader, NoProject, Callout, Computing, ConfidenceChip, Illustrative, RoleChip, Kpi } from "@/components/shared/common";
import { EstimateBand } from "@/components/shared/EstimateBand";
import { useToast } from "@/components/shared/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input, NumberInput, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress, Switch, TableWrap, Th, Td, EmptyState } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { PHASES, PHASE_LABEL, ROLES, TECH_LABEL, type HistoricalActual, type OMP, type Phase, type Project, type Role } from "@/domain/types";
import { calibrationFactors, pert, validOmp, type EstimateResult, type EstimateTask } from "@/engine/estimation";
import { parseCSV } from "@/lib/csv";
import { fmtMoney, fmtNum, uid, cn, round2 } from "@/lib/utils";
import { makeVersion } from "@/lib/versions";

export function Estimation() {
  const { project, est, cost } = useActive();
  if (!project) return <NoProject />;
  if (!est || !cost) return <Computing />;
  return (
    <div>
      <PageHeader
        title="Estimation studio"
        eyebrow={`${project.code} · ${project.name}`}
        description="Every hour traces to a catalog rule, a quantity and a complexity band. Low/likely/high are scenario totals, not probabilities. Human review is required before any quote."
        actions={<ConfidenceChip level={est.confidence.level} score={est.confidence.score} />}
      />
      <Tabs defaultValue="summary">
        <TabsList aria-label="Estimation sections">
          <TabsTrigger value="summary"><Gauge /> Summary</TabsTrigger>
          <TabsTrigger value="wbs"><Table2 /> Work breakdown ({est.counted.length})</TabsTrigger>
          <TabsTrigger value="complexity"><Layers /> Complexity</TabsTrigger>
          <TabsTrigger value="trace"><GitBranch /> Traceability</TabsTrigger>
          <TabsTrigger value="calibration"><FileUp /> Calibration</TabsTrigger>
          <TabsTrigger value="versions"><History /> Versions & audit</TabsTrigger>
        </TabsList>
        <TabsContent value="summary"><Summary project={project} est={est} /></TabsContent>
        <TabsContent value="wbs"><WbsGrid project={project} est={est} /></TabsContent>
        <TabsContent value="complexity"><ComplexityTab project={project} est={est} /></TabsContent>
        <TabsContent value="trace"><Traceability project={project} est={est} /></TabsContent>
        <TabsContent value="calibration"><Calibration /></TabsContent>
        <TabsContent value="versions"><Versions project={project} est={est} /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------------- Summary ---------------- */

function Summary({ project, est }: { project: Project; est: EstimateResult }) {
  const { update, cost } = useActive();
  const s = project.estimate;
  const setE = (patch: Partial<Project["estimate"]>, msg: string): void => update((p) => ({ ...p, estimate: { ...p.estimate, ...patch } }), { area: "Estimate settings", message: msg });
  const h = project.hypercare;
  const setH = (patch: Partial<Project["hypercare"]>, msg: string): void => update((p) => ({ ...p, hypercare: { ...p.hypercare, ...patch } }), { area: "Hypercare", message: msg });
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Estimate range</CardTitle>
            <CardDescription>PERT expected per task = (O + 4M + P) / 6; base = Σ unique tasks. Risk reserve and management contingency are explicit and separate.</CardDescription>
          </div>
          <Illustrative>Illustrative catalog baselines</Illustrative>
        </CardHeader>
        <CardContent>
          <EstimateBand low={est.totals.low} likely={est.totals.likely} expected={est.totals.expected} high={est.totals.high} reserve={est.riskReserve.hours} contingency={est.contingency.hours} />
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
            <Kpi label="Fixed per-project" value={`${fmtNum(est.fixedExpected)} h`} sub={`${fmtNum((est.fixedExpected / Math.max(1, est.totals.expected)) * 100)}% of base`} />
            <Kpi label="Variable (story-level)" value={`${fmtNum(est.variableExpected)} h`} sub={`${project.stories.filter((x) => x.inScope && x.type === "Story").length} stories in scope`} />
            <Kpi label="Risk reserve" value={`${fmtNum(est.riskReserve.hours)} h`} sub={`${est.riskReserve.items.length} risk(s) · Σ p × impact`} />
            <Kpi label="Management contingency" value={`${fmtNum(est.contingency.hours)} h`} sub={`${est.contingency.pct}% of base`} />
            <Kpi label="Recommended budget" value={`${fmtNum(est.recommended)} h`} sub={cost ? fmtMoney(cost.oneTime, cost.currency) : ""} />
            <Kpi label="Suppressed duplicates" value={est.duplicates.length} sub={`${fmtNum(est.duplicates.reduce((a, t) => a + t.expected, 0))} h not double-counted`} />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><div><CardTitle>By phase</CardTitle><CardDescription>Scenario totals per SDLC phase (A–I).</CardDescription></div></CardHeader>
          <CardContent>
            <TableWrap label="Effort by phase">
              <table className="w-full min-w-[560px] border-collapse">
                <thead><tr><Th>Phase</Th><Th className="text-right">Low Σ O</Th><Th className="text-right">Likely Σ M</Th><Th className="text-right">PERT base</Th><Th className="text-right">High Σ P</Th><Th className="w-40">Share</Th></tr></thead>
                <tbody>
                  {PHASES.map((ph) => {
                    const t = est.byPhase[ph];
                    if (t.expected === 0) return null;
                    return (
                      <tr key={ph}>
                        <Td>{PHASE_LABEL[ph]}</Td>
                        <Td className="text-right">{fmtNum(t.low)}</Td><Td className="text-right">{fmtNum(t.likely)}</Td>
                        <Td className="text-right font-medium">{fmtNum(t.expected)}</Td><Td className="text-right">{fmtNum(t.high)}</Td>
                        <Td><Progress label={`${PHASE_LABEL[ph]} share`} value={(t.expected / est.totals.expected) * 100} /></Td>
                      </tr>
                    );
                  })}
                  <tr className="bg-muted/50 font-semibold"><Td>Total</Td><Td className="text-right">{fmtNum(est.totals.low)}</Td><Td className="text-right">{fmtNum(est.totals.likely)}</Td><Td className="text-right">{fmtNum(est.totals.expected)}</Td><Td className="text-right">{fmtNum(est.totals.high)}</Td><Td /></tr>
                </tbody>
              </table>
            </TableWrap>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Confidence factors</CardTitle><CardDescription>Transparent score, not a statistical probability.</CardDescription></div></CardHeader>
          <CardContent className="space-y-3">
            {est.confidence.factors.map((f) => (
              <div key={f.label}>
                <div className="flex justify-between text-sm"><span>{f.label}</span><span className="tabular-nums">{f.points}/{f.max}</span></div>
                <Progress label={f.label} value={(f.points / f.max) * 100} tone={f.points / f.max < 0.4 ? "danger" : f.points / f.max < 0.7 ? "warning" : "success"} className="mt-1" />
                <p className="mt-0.5 text-[11px] text-muted-foreground">{f.note}</p>
              </div>
            ))}
            <Callout tone="warning">Decision support only. An architect must review assumptions, overrides and open questions before this becomes a quote.</Callout>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>By role</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-1.5">
              {ROLES.filter((r) => est.byRole[r].expected > 0).map((r) => (
                <li key={r} className="flex items-center justify-between gap-2 text-sm">
                  <RoleChip role={r} />
                  <span className="tabular-nums">{fmtNum(est.byRole[r].low)}–{fmtNum(est.byRole[r].high)} <b className="text-navy">{fmtNum(est.byRole[r].expected)} h</b></span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Risk reserve</CardTitle><CardDescription>Open risks not already covered by task ranges (no double counting).</CardDescription></div></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {est.riskReserve.items.length === 0 ? <p className="text-muted-foreground">No quantified risks.</p> : est.riskReserve.items.map((r) => (
              <div key={r.id} className="flex justify-between gap-2"><span className="min-w-0 truncate" title={r.title}>{r.title}</span><span className="shrink-0 tabular-nums">{Math.round(r.probability * 100)}% × {r.impactHours} = <b>{fmtNum(r.ev, 1)} h</b></span></div>
            ))}
            {est.riskReserve.excludedAsCovered.length > 0 && <p className="text-xs text-muted-foreground">Excluded (covered in task ranges): {est.riskReserve.excludedAsCovered.join("; ")}</p>}
            <p className="text-xs text-muted-foreground">Probabilities are judgement inputs entered in RAID, not computed likelihoods.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Review & approval</CardTitle><CardDescription>Human sign-off on the estimate (local only — no notifications sent).</CardDescription></div></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Reviewer (role label)">{(a) => <Input {...a} value={project.approval.reviewer} onChange={(e) => update((p) => ({ ...p, approval: { ...p.approval, reviewer: e.target.value } }))} placeholder="e.g. Principal architect" />}</Field>
            <Field label="Decision">
              {(a) => (
                <Select {...a} value={project.approval.decision} onChange={(e) => update((p) => ({ ...p, approval: { ...p.approval, decision: e.target.value as Project["approval"]["decision"], at: new Date().toISOString() }, status: e.target.value === "Approved" ? "Approved" : e.target.value === "Changes requested" ? "Draft" : "In review" }), { area: "Approval", message: `Decision: ${e.target.value}` })}>
                  {["Pending", "Approved", "Changes requested"].map((x) => <option key={x}>{x}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Review note">{(a) => <Textarea {...a} value={project.approval.note} onChange={(e) => update((p) => ({ ...p, approval: { ...p.approval, note: e.target.value } }))} />}</Field>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><div><CardTitle>Estimate settings</CardTitle><CardDescription>All percentages are configurable assumptions.</CardDescription></div></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Field label="Management contingency %">{(a) => <NumberInput {...a} value={s.managementContingencyPct} min={0} max={100} onCommit={(v) => setE({ managementContingencyPct: v ?? 0 }, `Contingency ${v}%`)} />}</Field>
            <Field label="Defect buffer % (applied once)">{(a) => <NumberInput {...a} value={s.defectBufferPct} min={0} max={100} onCommit={(v) => setE({ defectBufferPct: v ?? 0 }, `Defect buffer ${v}%`)} />}</Field>
            <Field label="PM governance % per phase">{(a) => <NumberInput {...a} value={s.pmPct} min={0} max={100} onCommit={(v) => setE({ pmPct: v ?? 0 }, `PM ${v}%`)} />}</Field>
            <Field label="BA build support %">{(a) => <NumberInput {...a} value={s.baBuildSupportPct} min={0} max={100} onCommit={(v) => setE({ baBuildSupportPct: v ?? 0 }, `BA support ${v}%`)} />}</Field>
            <Field label="Tech lead oversight %">{(a) => <NumberInput {...a} value={s.archOversightPct} min={0} max={100} onCommit={(v) => setE({ archOversightPct: v ?? 0 }, `Lead oversight ${v}%`)} />}</Field>
            <div className="flex flex-col gap-2 pt-5">
              <label className="flex items-center gap-2 text-sm"><Switch label="Include SDLC phases" checked={s.includeSdlc} onCheckedChange={(v) => setE({ includeSdlc: v }, `SDLC ${v ? "included" : "excluded"}`)} /> Include fixed SDLC phases</label>
              <label className="flex items-center gap-2 text-sm"><Switch label="Manual WBS only" checked={s.useManualWbsOnly} onCheckedChange={(v) => setE({ useManualWbsOnly: v }, `Manual WBS only: ${v}`)} /> Manual WBS only</label>
            </div>
            <Field label="Contingency rationale" className="sm:col-span-2">{(a) => <Textarea {...a} value={s.contingencyRationale} onChange={(e) => update((p) => ({ ...p, estimate: { ...p.estimate, contingencyRationale: e.target.value } }))} />}</Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Hypercare</CardTitle><CardDescription>Effort = daily coverage hours × workdays + expected incidents × hours. Two calendar weeks is not 80 h per person.</CardDescription></div></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <Field label="Duration (weeks)">{(a) => <NumberInput {...a} value={h.weeks} min={0} max={26} step={0.5} onCommit={(v) => setH({ weeks: v ?? 0 }, `Hypercare ${v} weeks`)} />}</Field>
            <Field label="Expected incidents / week">{(a) => <NumberInput {...a} value={h.expectedIncidentsPerWeek} min={0} max={200} onCommit={(v) => setH({ expectedIncidentsPerWeek: v ?? 0 }, `Incidents/week ${v}`)} />}</Field>
            <Field label="Hours per incident">{(a) => <NumberInput {...a} value={h.hoursPerIncident} min={0} max={80} step={0.5} onCommit={(v) => setH({ hoursPerIncident: v ?? 0 }, `Hours/incident ${v}`)} />}</Field>
            {(["SUPPORT", "DEV", "QA", "ARCH", "PM"] as Role[]).map((r) => (
              <Field key={r} label={`Daily coverage h — ${r}`}>{(a) => <NumberInput {...a} value={h.dailySupportHours[r] ?? 0} min={0} max={12} step={0.5} onCommit={(v) => setH({ dailySupportHours: { ...h.dailySupportHours, [r]: v ?? 0 } }, `Hypercare ${r} ${v} h/day`)} />}</Field>
            ))}
            <Field label="Exit criteria" className="sm:col-span-3">{(a) => <Textarea {...a} value={h.exitCriteria} onChange={(e) => update((p) => ({ ...p, hypercare: { ...p.hypercare, exitCriteria: e.target.value } }))} />}</Field>
            <p className="text-xs text-muted-foreground sm:col-span-3">Post-hypercare maintenance is excluded here and priced separately in Cost & licensing (monthly support).</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ---------------- WBS grid ---------------- */

function WbsGrid({ project, est }: { project: Project; est: EstimateResult }) {
  const { update } = useActive();
  const toast = useToast();
  const [phase, setPhase] = React.useState<Phase | "">("");
  const [role, setRole] = React.useState<Role | "">("");
  const [q, setQ] = React.useState("");
  const [showHidden, setShowHidden] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  const [edit, setEdit] = React.useState<EstimateTask | null>(null);
  const qq = q.trim().toLowerCase();
  const rows = est.tasks.filter((t) => (showHidden || (!t.duplicateOf && !t.excluded)) && (!phase || t.phase === phase) && (!role || t.role === role) && (!qq || `${t.name} ${t.storySourceId ?? ""} ${t.key}`.toLowerCase().includes(qq)));
  const toggleExclude = (t: EstimateTask): void =>
    update((p) => ({ ...p, excludedTaskKeys: t.excluded ? p.excludedTaskKeys.filter((k) => k !== t.key) : [...p.excludedTaskKeys, t.key] }), { area: "Estimate", message: `${t.excluded ? "Included" : "Excluded"} task ${t.name}` });
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Editable work breakdown</CardTitle>
          <CardDescription>Override any task's O/M/P with a reason (audited). Duplicates of shared work are shown but not counted.</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input aria-label="Search tasks" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className="h-8 w-40" />
          <Select aria-label="Phase filter" value={phase} onChange={(e) => setPhase(e.target.value as Phase | "")} className="h-8 w-40"><option value="">All phases</option>{PHASES.map((p) => <option key={p} value={p}>{PHASE_LABEL[p]}</option>)}</Select>
          <Select aria-label="Role filter" value={role} onChange={(e) => setRole(e.target.value as Role | "")} className="h-8 w-32"><option value="">All roles</option>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</Select>
          <label className="flex items-center gap-1.5 text-xs"><Switch label="Show excluded and duplicates" checked={showHidden} onCheckedChange={setShowHidden} /> Excluded & duplicates</label>
        </div>
      </CardHeader>
      <CardContent>
        <TableWrap label="Work breakdown" className="max-h-[70vh]">
          <table className="w-full min-w-[1180px] border-collapse">
            <thead>
              <tr><Th>Task</Th><Th>Story / AC</Th><Th>Technology</Th><Th>Role</Th><Th className="text-right">Qty</Th><Th>Band</Th><Th className="text-right">O</Th><Th className="text-right">M</Th><Th className="text-right">P</Th><Th className="text-right">PERT</Th><Th>Type</Th><Th><span className="sr-only">Actions</span></Th></tr>
            </thead>
            {PHASES.map((ph) => {
              const list = rows.filter((t) => t.phase === ph);
              if (!list.length) return null;
              const total = list.filter((t) => !t.duplicateOf && !t.excluded).reduce((s, t) => s + t.expected, 0);
              const isCol = collapsed[ph];
              return (
                <tbody key={ph}>
                  <tr className="bg-secondary/60">
                    <td colSpan={12} className="border-b px-2.5 py-1.5">
                      <button className="flex w-full items-center gap-2 text-left text-[13px] font-semibold text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-expanded={!isCol} onClick={() => setCollapsed({ ...collapsed, [ph]: !isCol })}>
                        <ChevronRight className={cn("size-4 transition-transform", !isCol && "rotate-90")} aria-hidden />
                        {PHASE_LABEL[ph]} <span className="font-normal text-muted-foreground">· {list.length} tasks · {fmtNum(total)} h</span>
                      </button>
                    </td>
                  </tr>
                  {!isCol && list.map((t) => (
                    <tr key={t.key} className={cn("hover:bg-muted/40", (t.duplicateOf || t.excluded) && "text-muted-foreground line-through decoration-muted-foreground/50")}>
                      <Td className="max-w-[300px]"><span className="font-medium">{t.name}</span><div className="text-[11px] text-muted-foreground no-underline" title={t.rationale}>{t.rationale}</div></Td>
                      <Td className="text-xs">{t.storySourceId ?? (t.fixed ? "Project" : "—")}{t.acIds.length > 0 && <div className="text-muted-foreground">{t.acIds.join(", ")}</div>}</Td>
                      <Td className="text-xs">{TECH_LABEL[t.technology]}</Td>
                      <Td><RoleChip role={t.role} short /></Td>
                      <Td className="text-right text-xs">{fmtNum(t.qty, 1)} {t.unit}</Td>
                      <Td><Badge variant={t.complexity === "Complex" ? "danger" : t.complexity === "Medium" ? "warning" : "success"}>{t.complexity}</Badge></Td>
                      <Td className="text-right">{fmtNum(t.omp.o, 1)}</Td><Td className="text-right">{fmtNum(t.omp.m, 1)}</Td><Td className="text-right">{fmtNum(t.omp.p, 1)}</Td>
                      <Td className="text-right font-semibold">{fmtNum(t.expected, 1)}</Td>
                      <Td className="text-xs">
                        <div className="flex flex-wrap gap-1">
                          {t.fixed ? <Badge variant="muted">Fixed</Badge> : <Badge variant="outline">Variable</Badge>}
                          {t.kind !== "task" && <Badge variant="muted">{t.kind === "loe" ? "Level of effort" : "Window"}</Badge>}
                          {t.overridden && <Badge variant="warning" title={t.overrideReason}>Override</Badge>}
                          {t.duplicateOf && <Badge variant="muted" title={`Shared with ${t.duplicateOf}`}><CopyMinus className="size-3" aria-hidden /> Shared</Badge>}
                          {t.excluded && <Badge variant="danger">Excluded</Badge>}
                        </div>
                      </Td>
                      <Td className="whitespace-nowrap">
                        {!t.duplicateOf && <Button variant="ghost" size="iconSm" aria-label={`Override ${t.name}`} onClick={() => setEdit(t)}><Pencil /></Button>}
                        <Button variant="ghost" size="iconSm" aria-label={t.excluded ? `Include ${t.name}` : `Exclude ${t.name}`} onClick={() => toggleExclude(t)}>{t.excluded ? <Eye /> : <EyeOff />}</Button>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        </TableWrap>
        {rows.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No tasks match these filters.</p>}
      </CardContent>
      <OverrideDialog task={edit} onClose={() => setEdit(null)} onSave={(omp, reason) => { if (!edit) return; update((p) => ({ ...p, taskOverrides: { ...p.taskOverrides, [edit.key]: { omp, reason, at: new Date().toISOString() } } }), { area: "Estimate", message: `Override "${edit.name}" → O${omp.o}/M${omp.m}/P${omp.p}: ${reason}` }); toast("Override saved"); setEdit(null); }}
        onReset={() => { if (!edit) return; update((p) => { const o = { ...p.taskOverrides }; delete o[edit.key]; return { ...p, taskOverrides: o }; }, { area: "Estimate", message: `Reset override on "${edit.name}"` }); setEdit(null); }} hasOverride={!!(edit && project.taskOverrides[edit.key])} />
    </Card>
  );
}

function OverrideDialog({ task, onClose, onSave, onReset, hasOverride }: { task: EstimateTask | null; onClose: () => void; onSave: (o: OMP, reason: string) => void; onReset: () => void; hasOverride: boolean }) {
  const [o, setO] = React.useState<OMP>({ o: 0, m: 0, p: 0 });
  const [reason, setReason] = React.useState("");
  React.useEffect(() => {
    if (task) {
      setO({ o: round2(task.omp.o), m: round2(task.omp.m), p: round2(task.omp.p) });
      setReason(task.overrideReason ?? "");
    }
  }, [task]);
  const err = validOmp(o);
  return (
    <Dialog open={!!task} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        {task && (
          <>
            <DialogTitle>Override estimate</DialogTitle>
            <DialogDescription>{task.name}. Catalog value: O {fmtNum(task.baseOmp.o, 1)} / M {fmtNum(task.baseOmp.m, 1)} / P {fmtNum(task.baseOmp.p, 1)} h.</DialogDescription>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <Field label="Optimistic">{(a) => <NumberInput {...a} value={o.o} min={0} step={0.5} onCommit={(v) => setO({ ...o, o: v ?? 0 })} />}</Field>
              <Field label="Most likely">{(a) => <NumberInput {...a} value={o.m} min={0} step={0.5} onCommit={(v) => setO({ ...o, m: v ?? 0 })} />}</Field>
              <Field label="Pessimistic">{(a) => <NumberInput {...a} value={o.p} min={0} step={0.5} onCommit={(v) => setO({ ...o, p: v ?? 0 })} />}</Field>
            </div>
            <p className={cn("mt-2 text-sm", err ? "text-destructive" : "text-muted-foreground")} role={err ? "alert" : undefined}>{err ?? `PERT expected: ${fmtNum(pert(o), 2)} h`}</p>
            <Field label="Reason (required, audited)" className="mt-3">{(a) => <Textarea {...a} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Reuses approved component; lower UI effort" />}</Field>
            <p className="mt-2 text-xs text-muted-foreground">Don't also add this uncertainty as a RAID risk reserve — that would double count.</p>
            <DialogFooter>
              {hasOverride && <Button variant="ghost" onClick={onReset}><RotateCcw /> Reset to catalog</Button>}
              <Button disabled={!!err || !reason.trim()} onClick={() => onSave(o, reason.trim())}>Save override</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Complexity ---------------- */

function ComplexityTab({ project, est }: { project: Project; est: EstimateResult }) {
  const stories = project.stories.filter((s) => s.type === "Story");
  if (!stories.length) return <EmptyState title="No stories">Complexity is scored per story. This project has none (or uses a manual WBS).</EmptyState>;
  return (
    <Card>
      <CardHeader><div><CardTitle>Complexity by story</CardTitle><CardDescription>Independent drivers sum to a score: Simple &lt; 25 ≤ Medium &lt; 55 ≤ Complex. Override with a reason in Requirements.</CardDescription></div></CardHeader>
      <CardContent>
        <TableWrap label="Story complexity">
          <table className="w-full min-w-[860px] border-collapse">
            <thead><tr><Th>Story</Th><Th className="text-right">Score</Th><Th>Computed</Th><Th>Used</Th><Th>Top drivers</Th><Th className="text-right">Story hours</Th></tr></thead>
            <tbody>
              {stories.map((s) => {
                const c = est.complexity[s.id];
                if (!c) return null;
                const hours = est.counted.filter((t) => t.storyId === s.id).reduce((a, t) => a + t.expected, 0);
                return (
                  <tr key={s.id} className={!s.inScope ? "opacity-50" : ""}>
                    <Td><span className="text-xs text-muted-foreground">{s.sourceId}</span> {s.title}</Td>
                    <Td className="text-right tabular-nums">{c.score}</Td>
                    <Td>{c.computed}</Td>
                    <Td><Badge variant={c.level === "Complex" ? "danger" : c.level === "Medium" ? "warning" : "success"}>{c.level}</Badge>{c.overridden && <div className="text-[11px] text-warning">Override: {c.overrideReason}</div>}</Td>
                    <Td className="text-xs">{c.contributions.slice(0, 4).map((x) => `${x.label} (${x.points > 0 ? "+" : ""}${x.points})`).join(" · ")}</Td>
                    <Td className="text-right font-medium">{s.inScope ? fmtNum(hours, 1) : "out of scope"}</Td>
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

/* ---------------- Traceability ---------------- */

function Traceability({ project, est }: { project: Project; est: EstimateResult }) {
  const stories = project.stories.filter((s) => s.type === "Story" && s.inScope);
  if (!stories.length) return <EmptyState title="Nothing to trace">Traceability links stories → acceptance criteria → tasks → tests. Add in-scope stories first.</EmptyState>;
  return (
    <Card>
      <CardHeader><div><CardTitle>Traceability matrix</CardTitle><CardDescription>Story → AC → task → technology → role → phase → test → hours. ACs without test coverage are flagged.</CardDescription></div></CardHeader>
      <CardContent>
        <TableWrap label="Traceability matrix" className="max-h-[70vh]">
          <table className="w-full min-w-[1100px] border-collapse">
            <thead><tr><Th>Story</Th><Th>Acceptance criterion</Th><Th>Build / design tasks</Th><Th>Technology</Th><Th>Roles</Th><Th>Phases</Th><Th>Tests</Th><Th className="text-right">Story h</Th></tr></thead>
            <tbody>
              {stories.map((s) => {
                const tasks = est.counted.filter((t) => t.storyId === s.id);
                const build = tasks.filter((t) => t.phase !== "TEST");
                const tests = tasks.filter((t) => t.phase === "TEST");
                const hours = tasks.reduce((a, t) => a + t.expected, 0);
                const acs = s.acceptanceCriteria.length ? s.acceptanceCriteria : [{ id: "none", sourceId: "—", text: "No acceptance criteria (placeholder test scenario)", format: "FREE" as const }];
                return acs.map((ac, i) => {
                  const acTests = tests.filter((t) => t.acIds.includes(ac.sourceId));
                  return (
                    <tr key={`${s.id}-${ac.id}`} className="align-top">
                      {i === 0 && <Td rowSpan={acs.length} className="max-w-[200px] border-r"><span className="text-xs text-muted-foreground">{s.sourceId}</span><div className="font-medium">{s.title}</div></Td>}
                      <Td className="max-w-[260px] text-xs"><b>{ac.sourceId}</b> {ac.text}</Td>
                      {i === 0 && (
                        <>
                          <Td rowSpan={acs.length} className="max-w-[260px] text-xs">{build.map((t) => <div key={t.key}>{t.name} <span className="text-muted-foreground">({fmtNum(t.expected, 1)} h)</span></div>)}</Td>
                          <Td rowSpan={acs.length} className="text-xs">{[...new Set(build.map((t) => TECH_LABEL[t.technology]))].join(", ")}</Td>
                          <Td rowSpan={acs.length} className="text-xs">{[...new Set(tasks.map((t) => t.role))].join(", ")}</Td>
                          <Td rowSpan={acs.length} className="text-xs">{[...new Set(tasks.map((t) => t.phase))].join(", ")}</Td>
                        </>
                      )}
                      <Td className="text-xs">{acTests.length ? acTests.map((t) => <div key={t.key}>{t.name.split(" ").slice(0, 4).join(" ")}</div>) : ac.id === "none" ? <span className="text-warning">Placeholder only</span> : <Badge variant="danger">No test coverage</Badge>}</Td>
                      {i === 0 && <Td rowSpan={acs.length} className="text-right font-medium">{fmtNum(hours, 1)}</Td>}
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </TableWrap>
      </CardContent>
    </Card>
  );
}

/* ---------------- Calibration ---------------- */

function Calibration() {
  const { state, setSettings } = useStore();
  const { update: updateProject, project } = useActive();
  const toast = useToast();
  const [err, setErr] = React.useState<string | null>(null);
  const hist = state.settings.historical;
  const factors = calibrationFactors(hist);
  const onFile = async (f: File): Promise<void> => {
    setErr(null);
    const rows = parseCSV(await f.text());
    if (rows.length < 2) return setErr("CSV needs a header row: category, estimatedHours, actualHours, projectLabel");
    const h = rows[0]!.map((x) => x.trim().toLowerCase());
    const ci = h.findIndex((x) => x.includes("category"));
    const ei = h.findIndex((x) => x.includes("estimat"));
    const ai = h.findIndex((x) => x.includes("actual"));
    const pi = h.findIndex((x) => x.includes("project"));
    if (ci < 0 || ei < 0 || ai < 0) return setErr("Missing required columns: category, estimatedHours, actualHours.");
    const good: HistoricalActual[] = [];
    let bad = 0;
    for (const r of rows.slice(1)) {
      const est = Number(r[ei]);
      const act = Number(r[ai]);
      if (!r[ci]?.trim() || !(est > 0) || !(act >= 0)) { bad++; continue; }
      good.push({ id: uid("h"), category: r[ci]!.trim(), estimatedHours: est, actualHours: act, projectLabel: (pi >= 0 ? r[pi] : "") || "Anonymized" });
    }
    setSettings((s) => ({ ...s, historical: [...s.historical, ...good] }));
    toast(`${good.length} actual(s) imported${bad ? `, ${bad} invalid row(s) skipped` : ""}`, bad && !good.length ? "error" : "ok");
  };
  const sample = (): void => {
    const rows: [string, number, number][] = [["UI", 120, 138], ["UI", 80, 86], ["Validation", 30, 41], ["Integration", 90, 126], ["Integration", 60, 71], ["Automation", 44, 47], ["QA", 70, 77], ["Data schema", 40, 38], ["Discovery", 60, 66], ["Architecture", 50, 52]];
    setSettings((s) => ({ ...s, historical: [...s.historical, ...rows.map(([c, e, a], i) => ({ id: uid("h"), category: c, estimatedHours: e, actualHours: a, projectLabel: `Anonymized project ${String.fromCharCode(65 + (i % 3))}` }))] }));
  };
  const apply = (category: string, factor: number): void => {
    setSettings((s) => ({ ...s, catalog: s.catalog.map((c) => (c.category === category ? { ...c, hours: Object.fromEntries(Object.entries(c.hours).map(([k, v]) => [k, { o: round2(v.o * factor), m: round2(v.m * factor), p: round2(v.p * factor) }])) as typeof c.hours } : c)) }));
    if (project) updateProject((p) => p, { area: "Calibration", message: `Applied factor ${factor} to catalog category "${category}"` });
    toast(`Catalog "${category}" scaled by ${factor}`);
  };
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader><div><CardTitle>Historical actuals (anonymized)</CardTitle><CardDescription>Import CSV: category, estimatedHours, actualHours, projectLabel. Stored locally; shared across projects.</CardDescription></div></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
              <FileUp className="size-4" aria-hidden /> Import actuals CSV
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
            </label>
            <Button variant="outline" onClick={sample}>Load synthetic sample</Button>
            {hist.length > 0 && <Button variant="ghost" onClick={() => setSettings((s) => ({ ...s, historical: [] }))}>Clear</Button>}
          </div>
          {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
          <p className="text-sm text-muted-foreground">{hist.length} record(s). Confidence gains points at 1+ and 10+ records.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><div><CardTitle>Calibration factors</CardTitle><CardDescription>Factor = Σ actual ÷ Σ estimated per category. Suggestions only — applying changes the catalog and is audited.</CardDescription></div></CardHeader>
        <CardContent>
          {factors.length === 0 ? <p className="text-sm text-muted-foreground">No data yet.</p> : (
            <TableWrap label="Calibration factors">
              <table className="w-full border-collapse">
                <thead><tr><Th>Category</Th><Th className="text-right">Samples</Th><Th className="text-right">Factor</Th><Th><span className="sr-only">Apply</span></Th></tr></thead>
                <tbody>
                  {factors.map((f) => (
                    <tr key={f.category}>
                      <Td>{f.category}</Td><Td className="text-right">{f.samples}</Td>
                      <Td className={cn("text-right font-semibold", f.factor > 1.05 ? "text-destructive" : f.factor < 0.95 ? "text-success" : "")}>{f.factor.toFixed(2)}×</Td>
                      <Td className="text-right">
                        <Button size="sm" variant="outline" disabled={f.samples < 2 || !state.settings.catalog.some((c) => c.category === f.category)} title={f.samples < 2 ? "Needs at least 2 samples" : undefined} onClick={() => apply(f.category, f.factor)}>Apply to catalog</Button>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
          <p className="mt-2 text-xs text-muted-foreground">No automatic probability claims are made from these figures.</p>
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- Versions & audit ---------------- */

function Versions({ project, est }: { project: Project; est: EstimateResult }) {
  const { update, cost } = useActive();
  const toast = useToast();
  const [label, setLabel] = React.useState("");
  const [restore, setRestore] = React.useState<string | null>(null);
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader><div><CardTitle>Versions</CardTitle><CardDescription>Snapshots of the whole project for comparison and rollback (max 20, local).</CardDescription></div></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input aria-label="Version label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label, e.g. Baseline for review" />
            <Button onClick={() => { update((p) => ({ ...p, versions: [makeVersion(p, est, cost, label), ...p.versions].slice(0, 20) }), { area: "Versions", message: `Saved version "${label || "unnamed"}"` }); setLabel(""); toast("Version saved"); }}><Save /> Save</Button>
          </div>
          {project.versions.length === 0 ? <p className="text-sm text-muted-foreground">No versions saved.</p> : (
            <TableWrap label="Versions">
              <table className="w-full min-w-[560px] border-collapse">
                <thead><tr><Th>Version</Th><Th>Saved</Th><Th className="text-right">Base h</Th><Th className="text-right">Δ vs now</Th><Th className="text-right">One-time cost</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
                <tbody>
                  {project.versions.map((v) => {
                    const d = est.totals.expected - v.totals.base;
                    return (
                      <tr key={v.id}>
                        <Td className="font-medium">{v.label}</Td><Td className="text-xs">{new Date(v.at).toLocaleString()}</Td>
                        <Td className="text-right">{fmtNum(v.totals.base)}</Td>
                        <Td className={cn("text-right", Math.abs(d) < 0.5 ? "text-muted-foreground" : d > 0 ? "text-destructive" : "text-success")}>{d > 0 ? "+" : ""}{fmtNum(d)}</Td>
                        <Td className="text-right">{fmtMoney(v.totals.cost, project.cost.currency)}</Td>
                        <Td>{restore === v.id ? (
                          <span className="flex gap-1"><Button size="sm" variant="destructive" onClick={() => { const snap = JSON.parse(v.snapshot) as Omit<Project, "versions">; update((p) => ({ ...snap, versions: p.versions, id: p.id }), { area: "Versions", message: `Restored version "${v.label}"` }); setRestore(null); toast(`Restored "${v.label}"`); }}>Confirm</Button><Button size="sm" variant="ghost" onClick={() => setRestore(null)}>Cancel</Button></span>
                        ) : <Button size="sm" variant="outline" onClick={() => setRestore(v.id)}>Restore</Button>}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><div><CardTitle>Audit trail</CardTitle><CardDescription>Overrides, settings and decisions with timestamps (latest first).</CardDescription></div></CardHeader>
        <CardContent>
          <ol className="max-h-[480px] space-y-2 overflow-y-auto pr-1 text-sm">
            {project.audit.map((a) => (
              <li key={a.id} className="flex gap-3 border-b pb-2 last:border-0">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0"><div>{a.message}</div><div className="text-[11px] text-muted-foreground">{a.area} · {new Date(a.at).toLocaleString()}</div></div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
