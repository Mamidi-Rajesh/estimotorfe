import * as React from "react";
import { CheckCircle2, XCircle, AlertTriangle, ExternalLink, Scale, Network, GitCompare, ListTree, BookOpen, ShieldCheck } from "lucide-react";
import { useActive, useStore } from "@/store/AppStore";
import { PageHeader, NoProject, Callout, Computing } from "@/components/shared/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NumberInput, Select, Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch, TableWrap, Th, Td } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { DATA_CRITERIA, DEFAULT_UI_WEIGHTS, UI_CRITERIA, automationReason, type ArchitectureResult, type Criterion, type OptionResult } from "@/engine/architecture";
import { compareUiTech, type EstimateResult } from "@/engine/estimation";
import { TECH_LABEL, type DataTech, type Project, type UiTech } from "@/domain/types";
import { SOURCES, VERIFIED_ON } from "@/data/sources";
import { fmtNum, cn } from "@/lib/utils";

export function Architecture() {
  const { project, est, update } = useActive();
  if (!project) return <NoProject />;
  if (!est) return <Computing />;
  const a = est.arch;
  return (
    <div>
      <PageHeader
        title="Architecture advisor"
        eyebrow={`${project.code} · ${project.name}`}
        description="Transparent weighted decision matrix. Scores come from intake answers by visible rules; you can change weights or override any score with a reason. Unverified platform assumptions are flagged."
      />
      {project.estimate.useManualWbsOnly && <Callout className="mb-4">This project uses a manual WBS: the recommendation is informative and does not change its estimate.</Callout>}
      <div className="grid gap-4 lg:grid-cols-2">
        <RecommendationCard title="Experience layer" primary={a.ui.find((x) => x.option === a.primaryUi)!} alternative={a.ui.find((x) => x.option === a.alternativeUi)!} selected={a.uiTech} source={a.selectionSource} />
        <RecommendationCard title="Data layer" primary={a.data.find((x) => x.option === a.primaryData)!} alternative={a.data.find((x) => x.option === a.alternativeData)!} selected={a.dataTech} source={project.architecture.selectedData ? "architect" : "recommendation"} />
      </div>
      <Card className="mt-4">
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="UI technology used for the estimate">
            {(p) => (
              <Select {...p} value={project.architecture.selectedUi ?? ""} onChange={(e) => update((x) => ({ ...x, architecture: { ...x.architecture, selectedUi: (e.target.value || null) as UiTech | null } }), { area: "Architecture", message: `UI selection → ${e.target.value || "recommendation"}` })}>
                <option value="">Follow recommendation ({TECH_LABEL[a.primaryUi]})</option>
                {a.ui.map((o) => <option key={o.option} value={o.option}>{TECH_LABEL[o.option]}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Data store used for the estimate">
            {(p) => (
              <Select {...p} value={project.architecture.selectedData ?? ""} onChange={(e) => update((x) => ({ ...x, architecture: { ...x.architecture, selectedData: (e.target.value || null) as DataTech | null } }), { area: "Architecture", message: `Data selection → ${e.target.value || "recommendation"}` })}>
                <option value="">Follow recommendation ({TECH_LABEL[a.primaryData]})</option>
                {a.data.map((o) => <option key={o.option} value={o.option}>{TECH_LABEL[o.option]}</option>)}
              </Select>
            )}
          </Field>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-foreground/80">Hybrid (per-story UI overrides)</span>
            <div className="flex h-9 items-center gap-2">
              <Switch label="Hybrid architecture" checked={project.architecture.hybrid} onCheckedChange={(v) => update((x) => ({ ...x, architecture: { ...x.architecture, hybrid: v }, stories: v ? x.stories : x.stories.map((s) => ({ ...s, techOverride: null })) }), { area: "Architecture", message: `Hybrid ${v ? "enabled" : "disabled; story overrides cleared"}` })} />
              <span className="text-xs text-muted-foreground">Only when genuinely chosen — never counts both.</span>
            </div>
          </div>
          <Field label="Architecture notes">{(p) => <Input {...p} value={project.architecture.notes} onChange={(e) => update((x) => ({ ...x, architecture: { ...x.architecture, notes: e.target.value } }))} />}</Field>
        </CardContent>
      </Card>

      <Tabs defaultValue="matrix" className="mt-5">
        <TabsList aria-label="Architecture sections">
          <TabsTrigger value="matrix"><Scale /> Decision matrix</TabsTrigger>
          <TabsTrigger value="compare"><GitCompare /> Canvas vs code apps</TabsTrigger>
          <TabsTrigger value="stories"><ListTree /> Per-story choices</TabsTrigger>
          <TabsTrigger value="diagram"><Network /> Architecture diagram</TabsTrigger>
          <TabsTrigger value="governance"><ShieldCheck /> Integration & governance</TabsTrigger>
          <TabsTrigger value="sources"><BookOpen /> Sources ({SOURCES.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="matrix" className="space-y-5">
          <Matrix title="Experience layer options" criteria={UI_CRITERIA} options={a.ui} project={project} defaults={DEFAULT_UI_WEIGHTS} />
          <Matrix title="Data store options" criteria={DATA_CRITERIA} options={a.data} project={project} defaults={{ d_relational: 3, d_security: 3, d_volume: 2, d_licensing: 3, d_alm: 3, d_integration: 2 }} />
        </TabsContent>
        <TabsContent value="compare"><Compare /></TabsContent>
        <TabsContent value="stories"><StoryChoices est={est} /></TabsContent>
        <TabsContent value="diagram"><Diagram project={project} arch={a} /></TabsContent>
        <TabsContent value="governance"><Governance project={project} /></TabsContent>
        <TabsContent value="sources"><Sources /></TabsContent>
      </Tabs>
    </div>
  );
}

function RecommendationCard<T extends string>({ title, primary, alternative, selected, source }: { title: string; primary: OptionResult<T>; alternative: OptionResult<T>; selected: string; source: string }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>Estimate uses <b>{TECH_LABEL[selected as UiTech]}</b> ({source === "architect" ? "architect selection" : "recommendation"})</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        {[{ r: primary, tag: "Primary" }, { r: alternative, tag: "Alternative" }].map(({ r, tag }) => (
          <div key={tag} className={cn("rounded-md border p-3", tag === "Primary" && "border-primary/40 bg-secondary/40")}>
            <div className="flex items-center justify-between gap-2">
              <Badge variant={tag === "Primary" ? "navy" : "muted"}>{tag}</Badge>
              <span className="text-sm font-semibold tabular-nums text-navy">{r.total}/100</span>
            </div>
            <p className="mt-1.5 font-medium">{TECH_LABEL[r.option as UiTech]}</p>
            <ul className="mt-2 space-y-1 text-xs">
              {r.pros.slice(0, 3).map((p) => <li key={p} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />{p}</li>)}
              {r.cons.slice(0, 2).map((p) => <li key={p} className="flex gap-1.5"><XCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />{p}</li>)}
              {r.blockers.map((p) => <li key={p} className="flex gap-1.5 text-warning"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />{p}</li>)}
            </ul>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function Matrix<T extends string>({ title, criteria, options, project, defaults }: { title: string; criteria: Criterion[]; options: OptionResult<T>[]; project: Project; defaults: Record<string, number> }) {
  const { update } = useActive();
  const [edit, setEdit] = React.useState<{ opt: string; crit: Criterion } | null>(null);
  const [score, setScore] = React.useState(3);
  const [reason, setReason] = React.useState("");
  const weights = { ...defaults, ...project.architecture.weights };
  const totalW = criteria.reduce((s, c) => s + (weights[c.id] ?? 0), 0);
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>Score 1–5 × weight 0–5, normalised to 100. Select a score to see its rule or override it with a reason.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <TableWrap label={title}>
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr>
                <Th>Criterion</Th>
                <Th className="w-24">Weight</Th>
                {options.map((o) => <Th key={o.option} className="text-center">{TECH_LABEL[o.option as UiTech]}</Th>)}
              </tr>
            </thead>
            <tbody>
              {criteria.map((c) => (
                <tr key={c.id}>
                  <Td><span className="font-medium">{c.label}</span><div className="text-[11px] text-muted-foreground">{c.help}</div></Td>
                  <Td><NumberInput aria-label={`Weight for ${c.label}`} value={weights[c.id] ?? 0} min={0} max={5} step={1} className="h-8 w-16" onCommit={(v) => update((p) => ({ ...p, architecture: { ...p.architecture, weights: { ...p.architecture.weights, [c.id]: v ?? 0 } } }), { area: "Architecture", message: `Weight ${c.label} = ${v}` })} /></Td>
                  {options.map((o) => {
                    const cell = o.cells[c.id]!;
                    return (
                      <Td key={o.option} className="text-center">
                        <button
                          className={cn("inline-flex min-h-[32px] min-w-[40px] items-center justify-center rounded px-2 font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", cell.score >= 4 ? "bg-success/10 text-success" : cell.score <= 2 ? "bg-destructive/10 text-destructive" : "bg-muted", cell.overridden && "ring-1 ring-warning")}
                          title={cell.reason}
                          aria-label={`${TECH_LABEL[o.option as UiTech]}, ${c.label}: score ${cell.score}. ${cell.reason}`}
                          onClick={() => { setEdit({ opt: o.option, crit: c }); setScore(cell.score); setReason(cell.overridden ? cell.reason.replace(/^Override: /, "") : ""); }}
                        >
                          {cell.score}
                        </button>
                      </Td>
                    );
                  })}
                </tr>
              ))}
              <tr className="bg-muted/50">
                <Td className="font-semibold">Weighted total</Td>
                <Td className="text-xs text-muted-foreground">Σ {totalW}</Td>
                {options.map((o, i) => <Td key={o.option} className="text-center font-semibold text-navy">{o.total}{i === 0 && <Badge variant="navy" className="ml-1.5">Top</Badge>}</Td>)}
              </tr>
            </tbody>
          </table>
        </TableWrap>
      </CardContent>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          {edit && (
            <>
              <DialogTitle>{TECH_LABEL[edit.opt as UiTech]} — {edit.crit.label}</DialogTitle>
              <DialogDescription>Rule: {options.find((o) => o.option === edit.opt)?.cells[edit.crit.id]?.reason}</DialogDescription>
              <div className="mt-4 grid gap-3 sm:grid-cols-[100px_1fr]">
                <Field label="Score (1–5)">{(p) => <NumberInput {...p} value={score} min={1} max={5} onCommit={(v) => setScore(v ?? 3)} />}</Field>
                <Field label="Override reason (required)">{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
              </div>
              <DialogFooter>
                {project.architecture.scoreOverrides[`${edit.opt}:${edit.crit.id}`] && (
                  <Button variant="ghost" onClick={() => { update((p) => { const so = { ...p.architecture.scoreOverrides }; delete so[`${edit.opt}:${edit.crit.id}`]; return { ...p, architecture: { ...p.architecture, scoreOverrides: so } }; }, { area: "Architecture", message: `Cleared override ${edit.opt}/${edit.crit.label}` }); setEdit(null); }}>Clear override</Button>
                )}
                <Button disabled={!reason.trim()} onClick={() => { update((p) => ({ ...p, architecture: { ...p.architecture, scoreOverrides: { ...p.architecture.scoreOverrides, [`${edit.opt}:${edit.crit.id}`]: { score, reason: reason.trim() } } } }), { area: "Architecture", message: `Override ${edit.opt}/${edit.crit.label} = ${score}: ${reason.trim()}` }); setEdit(null); }}>Save override</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Compare() {
  const { project } = useActive();
  const { state } = useStore();
  const res = React.useMemo(() => (project && !project.estimate.useManualWbsOnly ? compareUiTech(project, state.settings.catalog, "CANVAS", "CODEAPP") : null), [project, state.settings.catalog]);
  if (!project) return null;
  if (!res) return <Callout>Comparison needs story-based estimation (not available for manual WBS projects).</Callout>;
  const [cv, ca] = res as [{ tech: UiTech; result: EstimateResult }, { tech: UiTech; result: EstimateResult }];
  const cats = [...new Set([...cv.result.counted, ...ca.result.counted].map((t) => t.category))].sort();
  const byCat = (r: EstimateResult, c: string): number => r.counted.filter((t) => t.category === c).reduce((s, t) => s + t.expected, 0);
  const diff = ca.result.totals.expected - cv.result.totals.expected;
  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader>
          <div>
            <CardTitle>Same backlog, two implementations</CardTitle>
            <CardDescription>The engine re-runs with the UI forced to each option (story overrides ignored). Totals include fixed SDLC effort; overrides are excluded for a like-for-like view.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <TableWrap label="Canvas vs code apps by category">
            <table className="w-full min-w-[520px] border-collapse">
              <thead><tr><Th>Category</Th><Th className="text-right">Canvas app (h)</Th><Th className="text-right">Code app (h)</Th><Th className="text-right">Δ</Th></tr></thead>
              <tbody>
                {cats.map((c) => {
                  const a = byCat(cv.result, c);
                  const b = byCat(ca.result, c);
                  return (
                    <tr key={c} className={Math.abs(b - a) > 0.5 ? "" : "text-muted-foreground"}>
                      <Td>{c}</Td><Td className="text-right">{fmtNum(a, 1)}</Td><Td className="text-right">{fmtNum(b, 1)}</Td>
                      <Td className={cn("text-right tabular-nums", b - a > 0.5 ? "text-destructive" : b - a < -0.5 ? "text-success" : "")}>{b - a > 0 ? "+" : ""}{fmtNum(b - a, 1)}</Td>
                    </tr>
                  );
                })}
                <tr className="bg-muted/50 font-semibold"><Td>PERT base total</Td><Td className="text-right">{fmtNum(cv.result.totals.expected)}</Td><Td className="text-right">{fmtNum(ca.result.totals.expected)}</Td><Td className="text-right">{diff > 0 ? "+" : ""}{fmtNum(diff)}</Td></tr>
              </tbody>
            </table>
          </TableWrap>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>What drives the difference</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div>
            <p className="font-medium text-navy">Canvas app</p>
            <p className="text-muted-foreground">Power Fx screens, controls, components and delegation-aware data access; maker-maintainable; fewer packaging tasks.</p>
          </div>
          <div>
            <p className="font-medium text-navy">Code app (React/TypeScript)</p>
            <p className="text-muted-foreground">TypeScript UI and state, SDK/connector models, packaging and unit tests; adds scaffolding/auth/packaging (D.codeapp). Requires environment enablement and qualifying end-user licensing (verify).</p>
          </div>
          <Callout tone="warning">Both are never counted together. Enable hybrid only if specific stories genuinely use a different UI technology.</Callout>
        </CardContent>
      </Card>
    </div>
  );
}

function StoryChoices({ est }: { est: EstimateResult }) {
  const { project, update } = useActive();
  if (!project) return null;
  const stories = project.stories.filter((s) => s.type === "Story");
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Reason per story</CardTitle>
          <CardDescription>Interactive validation stays in the UI; authoritative rules sit on the data tier. Flows are used for asynchronous approvals, notifications, schedules and orchestration — not for every validation.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <TableWrap label="Per-story technology">
          <table className="w-full min-w-[980px] border-collapse">
            <thead><tr><Th>Story</Th><Th>UI technology</Th><Th>Reason</Th><Th>Validation split</Th><Th>Automation choice</Th><Th>Integrations</Th></tr></thead>
            <tbody>
              {stories.map((s) => {
                const t = est.storyTech[s.id];
                return (
                  <tr key={s.id} className={!s.inScope ? "opacity-50" : ""}>
                    <Td><span className="text-xs text-muted-foreground">{s.sourceId}</span><div className="font-medium">{s.title}</div></Td>
                    <Td>
                      <Select aria-label={`UI technology for ${s.sourceId}`} disabled={!project.architecture.hybrid} value={s.techOverride ?? ""} className="h-8 w-44" onChange={(e) => update((p) => ({ ...p, stories: p.stories.map((x) => (x.id === s.id ? { ...x, techOverride: (e.target.value || null) as UiTech | null } : x)) }), { area: "Architecture", message: `${s.sourceId} UI → ${e.target.value || "project default"}` })}>
                        <option value="">Project default</option>
                        {(["CANVAS", "CODEAPP", "MDA", "PAGES"] as UiTech[]).map((u) => <option key={u} value={u}>{TECH_LABEL[u]}</option>)}
                      </Select>
                    </Td>
                    <Td className="text-xs">{t?.reason}</Td>
                    <Td className="text-xs">{s.features.clientRules} interactive · {s.features.serverRules} server-side</Td>
                    <Td className="max-w-[280px] text-xs">{automationReason(s)}</Td>
                    <Td className="text-xs">{s.features.integrationIds.map((id) => project.intake.systems.find((x) => x.id === id)?.name ?? id).join(", ") || "—"}</Td>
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

function Diagram({ project, arch }: { project: Project; arch: ArchitectureResult }) {
  const systems = project.intake.systems;
  const hasFlows = project.stories.some((s) => s.inScope && s.features.automation !== "none");
  const personas = project.intake.stakeholders.slice(0, 4);
  const W = 980;
  const rowH = 46;
  const H = Math.max(360, 120 + Math.max(personas.length, systems.length, 3) * rowH + 90);
  const box = (x: number, y: number, w: number, h: number, label: string, sub: string, tone: "navy" | "indigo" | "slate" | "amber" | "white"): React.ReactNode => {
    const fill = { navy: "#14213D", indigo: "#3B4BC8", slate: "#E9ECF3", amber: "#FDF3E1", white: "#FFFFFF" }[tone];
    const text = tone === "navy" || tone === "indigo" ? "#FFFFFF" : "#14213D";
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={tone === "white" ? "#C9CFDB" : "none"} />
        <text x={x + 10} y={y + 18} fontSize={12} fontWeight={600} fill={text}>{label}</text>
        <text x={x + 10} y={y + 33} fontSize={10.5} fill={text} opacity={0.8}>{sub}</text>
      </g>
    );
  };
  const arrow = (x1: number, y1: number, x2: number, y2: number, dashed?: boolean): React.ReactNode => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#5B6478" strokeWidth={1.4} strokeDasharray={dashed ? "4 3" : undefined} markerEnd="url(#arr)" />;
  const midY = 120 + Math.max(personas.length, 3) * rowH * 0.5;
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Logical architecture</CardTitle>
          <CardDescription>Generated from intake and the selected technologies. Dashed boundary = Power Platform environment governed by DLP policy (classification TBC where unknown).</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border bg-[#FBFCFE]" role="region" aria-label="Architecture diagram" tabIndex={0}>
          <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[760px]" role="img" aria-labelledby="arch-title arch-desc">
            <title id="arch-title">Architecture for {project.name}</title>
            <desc id="arch-desc">Users access a {TECH_LABEL[arch.uiTech]} storing data in {TECH_LABEL[arch.dataTech]}{hasFlows ? ", with Power Automate flows" : ""}{systems.length ? `, integrating with ${systems.map((s) => s.name).join(", ")}` : ""}.</desc>
            <defs>
              <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#5B6478" /></marker>
            </defs>
            <text x={20} y={28} fontSize={11} fill="#5B6478">Users & personas</text>
            <text x={230} y={28} fontSize={11} fill="#5B6478">Power Platform environment (per stage)</text>
            <text x={760} y={28} fontSize={11} fill="#5B6478">External systems (mock)</text>
            <rect x={210} y={40} width={500} height={H - 150} rx={10} fill="none" stroke="#3B4BC8" strokeDasharray="6 4" />
            <text x={222} y={H - 118} fontSize={10.5} fill="#3B4BC8">DLP boundary · connector classification per tenant policy · Entra ID authentication</text>
            {(personas.length ? personas : [{ id: "x", name: "Users", role: "", interest: "" }]).map((p, i) => <React.Fragment key={p.id}>{box(20, 60 + i * rowH, 170, 38, p.name.slice(0, 26), p.role.slice(0, 28) || "Persona", "white")}</React.Fragment>)}
            {box(240, midY - 60, 200, 46, TECH_LABEL[arch.uiTech], "Experience layer · client validation", "indigo")}
            {hasFlows && box(240, midY + 10, 200, 46, "Power Automate cloud flows", "Approvals · notifications · schedules", "slate")}
            {box(490, midY - 60, 200, 46, TECH_LABEL[arch.dataTech], "System of record · server-side rules", "navy")}
            {systems.length > 0 && box(490, midY + 10, 200, 46, "Connectors / custom connector", `${systems.length} system(s) · retries, throttling`, "slate")}
            {arrow(190, 80, 240, midY - 37)}
            {arrow(440, midY - 37, 490, midY - 37)}
            {hasFlows && arrow(340, midY - 14, 340, midY + 10)}
            {hasFlows && systems.length > 0 && arrow(440, midY + 33, 490, midY + 33)}
            {systems.map((s, i) => (
              <React.Fragment key={s.id}>
                {box(760, 60 + i * rowH, 200, 38, s.name.slice(0, 28), `${s.connector} · owner ${s.ownerTeam || "TBC"}`.slice(0, 36), s.connector === "Unknown" || s.sandboxAvailable === "Unknown" ? "amber" : "white")}
                {arrow(690, midY + 33, 760, 79 + i * rowH, s.connector === "Unknown")}
              </React.Fragment>
            ))}
            {["DEV", "QA / SIT", "UAT", "PROD"].map((env, i) => (
              <React.Fragment key={env}>
                <rect x={230 + i * 122} y={H - 90} width={104} height={34} rx={6} fill={i === 3 ? "#14213D" : "#E9ECF3"} />
                <text x={240 + i * 122} y={H - 69} fontSize={11} fontWeight={600} fill={i === 3 ? "#fff" : "#14213D"}>{env}</text>
                {i < 3 && arrow(334 + i * 122, H - 73, 352 + i * 122, H - 73)}
              </React.Fragment>
            ))}
            <text x={230} y={H - 40} fontSize={10.5} fill="#5B6478">Managed solutions promoted via pipelines; connection references & environment variables per stage; data migrated separately.</text>
            <text x={230} y={H - 24} fontSize={10.5} fill="#B45309">Amber / dashed = unverified (connector tier, sandbox, DLP classification). Confirm with owning teams.</text>
          </svg>
        </div>
      </CardContent>
    </Card>
  );
}

function Governance({ project }: { project: Project }) {
  const systems = project.intake.systems;
  const deps = project.raid.filter((r) => r.type === "Dependency");
  const sensitive = project.intake.entities.filter((e) => e.sensitivity === "Confidential" || e.sensitivity === "Restricted");
  const checklist = ["Owner / contact team", "API / connector availability", "Data mapping", "Auth: Entra ID / service identity", "Permissions & least privilege", "Sandbox & test accounts/data", "Network / gateway", "DLP classification", "Security review", "Throttling & service limits", "Retries, pagination, idempotency", "Exception monitoring", "SIT & coordinated deployment"];
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Integration readiness</CardTitle>
            <CardDescription>Items marked TBC are blockers until the owning team confirms. Never store secrets here.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {systems.length === 0 ? <p className="text-sm text-muted-foreground">No integrations in scope.</p> : (
            <TableWrap label="Integration readiness">
              <table className="w-full min-w-[980px] border-collapse">
                <thead><tr><Th>System</Th><Th>Owner</Th><Th>Connector</Th><Th>Auth / identity</Th><Th>Sandbox</Th><Th>DLP</Th><Th>External lead time</Th><Th>Blockers</Th></tr></thead>
                <tbody>
                  {systems.map((s) => {
                    const dep = deps.filter((d) => d.systemId === s.id);
                    const blockers = [s.connector === "Unknown" && "Connector availability/tier", s.sandboxAvailable !== "Yes" && "Sandbox not confirmed", /to confirm|tbc/i.test(s.authModel) && "Identity approach unconfirmed", !s.ownerTeam && "No owner"].filter(Boolean) as string[];
                    return (
                      <tr key={s.id}>
                        <Td className="font-medium">{s.name}<div className="text-[11px] text-muted-foreground">{s.direction} · novelty {s.novelty}</div></Td>
                        <Td>{s.ownerTeam || <Badge variant="danger">TBC</Badge>}</Td>
                        <Td><Badge variant={s.connector === "Unknown" ? "warning" : s.connector === "Standard" ? "success" : "default"}>{s.connector}</Badge></Td>
                        <Td className="max-w-[220px] text-xs">{s.authModel || "TBC"}</Td>
                        <Td><Badge variant={s.sandboxAvailable === "Yes" ? "success" : "warning"}>{s.sandboxAvailable}</Badge></Td>
                        <Td className="text-xs">{s.connector === "Standard" ? "Likely business group (verify)" : "Classification TBC with platform governance"}</Td>
                        <Td className="text-xs">{dep.length ? dep.map((d) => `${d.leadTimeDays ?? "?"} wd · ${d.externalTeam ?? d.owner}`).join("; ") : "None captured"}</Td>
                        <Td className="text-xs">{blockers.length ? blockers.map((b) => <div key={b} className="text-warning">{b}</div>) : <span className="text-success">None identified</span>}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-muted-foreground">Per-integration checklist used for the estimate</summary>
            <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2 lg:grid-cols-3">{checklist.map((c) => <li key={c}>• {c}</li>)}</ul>
          </details>
        </CardContent>
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Data governance</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{sensitive.length ? `${sensitive.length} sensitive entit(ies): ${sensitive.map((e) => e.name).join(", ")}.` : "No confidential/restricted entities captured."}</p>
            <ul className="space-y-1 text-xs text-muted-foreground">
              <li>• Confirm data owner and source of truth per entity (intake: owners captured for {project.intake.entities.filter((e) => e.owner).length}/{project.intake.entities.length}).</li>
              <li>• Confirm residency, retention ({project.intake.entities.filter((e) => e.retentionYears == null).length} unknown), audit logging and access roles.</li>
              <li>• Segregation of duties and least privilege for HR/finance-like data.</li>
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Environment strategy (assumption)</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-xs text-muted-foreground">
            <p>DEV (unmanaged) → QA/SIT → UAT → PROD (managed) with pipelines. Per the pipelines source, non-development targets must be managed environments, and Dataverse data isn't deployed by pipelines.</p>
            <p className="text-warning">Environment availability, managed-environment status and tenant privileges are not assumed — tracked as RAID dependencies.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Sources() {
  return (
    <div className="space-y-3">
      <Callout title={`Verified on ${VERIFIED_ON}`}>Facts summarised from official Microsoft Learn pages. Licensing, limits and preview features change — re-verify before decisions. Sources do not replace tenant-specific governance approval. No prices are recorded.</Callout>
      <div className="grid gap-3 lg:grid-cols-2">
        {SOURCES.map((s) => (
          <Card key={s.id}>
            <CardHeader>
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-1.5">{s.title}</CardTitle>
                <CardDescription>Page updated {s.pageUpdated} · verified {s.verifiedOn}</CardDescription>
              </div>
              <Button asChild variant="outline" size="sm"><a href={s.url} target="_blank" rel="noopener noreferrer">Open <ExternalLink /></a></Button>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <ul className="space-y-1">{s.facts.map((f) => <li key={f} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />{f}</li>)}</ul>
              <ul className="space-y-1">{s.limitations.map((f) => <li key={f} className="flex gap-1.5 text-warning"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />{f}</li>)}</ul>
              <p className="text-muted-foreground">Used for: {s.usedFor}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
