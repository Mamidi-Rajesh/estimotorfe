import * as React from "react";
import { ChevronRight, Plus, Trash2, FileUp, Wand2, MessageCircleQuestion, AlertTriangle, ListTree, ClipboardPaste } from "lucide-react";
import { useActive } from "@/store/AppStore";
import { PageHeader, NoProject, Callout } from "@/components/shared/common";
import { useToast } from "@/components/shared/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input, NumberInput, Select, Textarea } from "@/components/ui/input";
import { Field, Label } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch, TableWrap, Th, Td, EmptyState } from "@/components/ui/misc";
import type { AcceptanceCriterion, AutomationKind, ComplexityDrivers, Complexity, Project, RaidItem, Story } from "@/domain/types";
import { detectAmbiguities, guessMapping, IMPORT_FIELDS, jsonToRows, mapImportRows, parseAcceptanceText, parseRequirementsText, type ColumnMapping, type DraftStory, type ImportRow, ambiguityLevel } from "@/engine/parsing";
import { parseCSV } from "@/lib/csv";
import { uid, cn } from "@/lib/utils";
import { automationReason } from "@/engine/architecture";

const DRIVER_LABEL: Record<keyof ComplexityDrivers, string> = {
  branching: "Branching / conditional logic",
  permissions: "Permissions complexity",
  dataVolume: "Data volume",
  quality: "Quality bar (a11y/perf/security)",
  migration: "Migration",
  reuse: "Reuse available (reduces)",
  ambiguity: "Ambiguity",
  familiarity: "Team familiarity (reduces)",
};

function draftToStory(d: DraftStory, priority: Story["priority"] = "Should"): Story {
  return {
    id: uid("st"),
    sourceId: d.sourceId,
    type: d.type,
    parentSourceId: d.parentSourceId,
    title: d.title,
    description: d.description,
    priority,
    acceptanceCriteria: d.acceptanceCriteria,
    features: d.features,
    drivers: { branching: 0, permissions: 0, dataVolume: 0, quality: 0, migration: 0, reuse: 0, ambiguity: ambiguityLevel(d.ambiguities), familiarity: 1 },
    techOverride: null,
    complexityOverride: null,
    notes: "",
    inScope: d.type === "Story",
  };
}

function clarificationItems(p: Project, stories: Story[]): RaidItem[] {
  const existing = new Set(p.raid.filter((r) => r.type === "Clarification").map((r) => r.title));
  const out: RaidItem[] = [];
  for (const s of stories) {
    if (s.type !== "Story") continue;
    for (const a of detectAmbiguities(s.title, s.description, s.acceptanceCriteria)) {
      if (existing.has(a.question)) continue;
      existing.add(a.question);
      out.push({ id: uid("q"), type: "Clarification", title: a.question, description: `${a.message}. Evidence: "${a.evidence}"`, owner: "", dueDate: "", status: "Open", priority: a.severity, storyIds: [s.id], impact: "Lowers confidence; may change complexity of the linked story." });
    }
  }
  return out;
}

export function Requirements() {
  const { project } = useActive();
  if (!project) return <NoProject />;
  const stories = project.stories;
  const openQ = project.raid.filter((r) => r.type === "Clarification" && r.status !== "Closed").length;
  return (
    <div>
      <PageHeader
        title="Requirements & discovery"
        eyebrow={`${project.code} · ${project.name}`}
        description="Normalize epics, features, stories and acceptance criteria into traceable work items. Extraction is rule-based and shows its evidence — no AI, no ADO connection."
      />
      {project.estimate.useManualWbsOnly && (
        <Callout className="mb-4" title="Manual WBS project">
          This project is estimated from its seeded manual WBS. Stories you add here are kept for traceability; switch off “manual WBS only” in the Estimation studio to estimate from stories.
        </Callout>
      )}
      <Tabs defaultValue="backlog">
        <TabsList aria-label="Requirements sections">
          <TabsTrigger value="backlog"><ListTree /> Backlog ({stories.length})</TabsTrigger>
          <TabsTrigger value="paste"><ClipboardPaste /> Paste & extract</TabsTrigger>
          <TabsTrigger value="import"><FileUp /> Import CSV / JSON</TabsTrigger>
          <TabsTrigger value="questions"><MessageCircleQuestion /> Clarifications ({openQ})</TabsTrigger>
        </TabsList>
        <TabsContent value="backlog"><Backlog /></TabsContent>
        <TabsContent value="paste"><PasteExtract /></TabsContent>
        <TabsContent value="import"><ImportFile /></TabsContent>
        <TabsContent value="questions"><Clarifications /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------------- Backlog ---------------- */

function Backlog() {
  const { project, update, est } = useActive();
  const toast = useToast();
  const [open, setOpen] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState("");
  if (!project) return null;
  const items = project.stories;
  const f = filter.trim().toLowerCase();
  const visible = items.filter((s) => !f || `${s.sourceId} ${s.title}`.toLowerCase().includes(f));
  const roots = visible.filter((s) => s.type === "Epic" || !s.parentSourceId || !items.some((x) => x.sourceId === s.parentSourceId));
  const childrenOf = (sid: string): Story[] => visible.filter((s) => s.parentSourceId === sid);

  const addStory = (): void => {
    const s: Story = draftToStory({ sourceId: `NEW-${String(items.length + 1).padStart(3, "0")}`, type: "Story", title: "New story", description: "", acceptanceCriteria: [], features: { screens: 1, fields: 0, clientRules: 0, serverRules: 0, submit: false, automation: "none", integrationIds: [], newEntities: 0, reports: 0 }, evidence: [], ambiguities: [] }, "Should");
    update((p) => ({ ...p, stories: [...p.stories, s] }), { area: "Requirements", message: `Added story ${s.sourceId}` });
    setOpen(s.id);
  };

  const renderRow = (s: Story, depth: number): React.ReactNode => {
    const c = est?.complexity[s.id];
    const isOpen = open === s.id;
    const kids = childrenOf(s.sourceId);
    const amb = s.type === "Story" ? detectAmbiguities(s.title, s.description, s.acceptanceCriteria) : [];
    return (
      <li key={s.id}>
        <div className={cn("flex flex-wrap items-center gap-2 border-b px-2 py-2 hover:bg-muted/40", !s.inScope && "opacity-60")} style={{ paddingLeft: 8 + depth * 18 }}>
          <button
            className="flex min-h-[32px] min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-expanded={isOpen}
            onClick={() => setOpen(isOpen ? null : s.id)}
          >
            <ChevronRight className={cn("size-4 shrink-0 transition-transform", isOpen && "rotate-90")} aria-hidden />
            <Badge variant={s.type === "Epic" ? "navy" : s.type === "Feature" ? "default" : "outline"}>{s.type}</Badge>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{s.sourceId}</span>
            <span className="min-w-0 truncate font-medium">{s.title}</span>
          </button>
          {s.type === "Story" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="muted">{s.acceptanceCriteria.length} AC</Badge>
              {amb.length > 0 && <Badge variant="warning"><AlertTriangle className="size-3" aria-hidden /> {amb.length} ambiguity</Badge>}
              {c && <Badge variant={c.level === "Complex" ? "danger" : c.level === "Medium" ? "warning" : "success"} title={`Score ${c.score}`}>{c.level}{c.overridden ? " (override)" : ""}</Badge>}
              <Badge variant="outline">{s.priority}</Badge>
              <Switch label={`In scope: ${s.title}`} checked={s.inScope} onCheckedChange={(v) => update((p) => ({ ...p, stories: p.stories.map((x) => (x.id === s.id ? { ...x, inScope: v } : x)) }), { area: "Requirements", message: `${s.sourceId} ${v ? "in" : "out of"} scope` })} />
            </div>
          )}
        </div>
        {isOpen && <StoryEditor story={s} />}
        {kids.length > 0 && <ul>{kids.map((k) => renderRow(k, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Backlog</CardTitle>
          <CardDescription>Expand a story to edit acceptance criteria, structured features and complexity drivers. Source IDs are preserved for traceability.</CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Filter stories" placeholder="Filter by ID or title" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-48" />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const items2 = clarificationItems(project, project.stories);
              update((p) => ({ ...p, raid: [...p.raid, ...items2] }), { area: "Requirements", message: `Generated ${items2.length} clarification question(s)` });
              toast(items2.length ? `${items2.length} clarification question(s) added` : "No new ambiguities found");
            }}
          >
            <MessageCircleQuestion /> Raise clarifications
          </Button>
          <Button size="sm" onClick={addStory}><Plus /> Add story</Button>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState icon={<ListTree />} title="No requirements yet" action={<Button onClick={addStory}><Plus /> Add first story</Button>}>
            Paste ADO epics/stories, import a CSV/JSON export, or add stories manually.
          </EmptyState>
        ) : (
          <ul className="rounded-md border">{roots.map((s) => renderRow(s, 0))}</ul>
        )}
      </CardContent>
    </Card>
  );
}

function StoryEditor({ story }: { story: Story }) {
  const { project, update, est } = useActive();
  const toast = useToast();
  const [ovReason, setOvReason] = React.useState(story.complexityOverride?.reason ?? "");
  const [ovValue, setOvValue] = React.useState<Complexity>(story.complexityOverride?.value ?? "Medium");
  if (!project) return null;
  const set = (patch: Partial<Story>, msg?: string): void =>
    update((p) => ({ ...p, stories: p.stories.map((s) => (s.id === story.id ? { ...s, ...patch } : s)) }), msg ? { area: "Requirements", message: `${story.sourceId}: ${msg}` } : undefined);
  const setF = (patch: Partial<Story["features"]>): void => set({ features: { ...story.features, ...patch } }, `features ${Object.keys(patch).join(", ")}`);
  const setD = (k: keyof ComplexityDrivers, v: number): void => set({ drivers: { ...story.drivers, [k]: v as 0 | 1 | 2 } }, `driver ${k}=${v}`);
  const c = est?.complexity[story.id];
  const amb = detectAmbiguities(story.title, story.description, story.acceptanceCriteria);
  const setAc = (id: string, patch: Partial<AcceptanceCriterion>): void =>
    set({
      acceptanceCriteria: story.acceptanceCriteria.map((a) => {
        if (a.id !== id) return a;
        const n = { ...a, ...patch };
        if (n.format === "GWT") n.text = [n.given && `Given ${n.given}`, n.when && `When ${n.when}`, n.then && `Then ${n.then}`].filter(Boolean).join(" ");
        return n;
      }),
    });
  const num = (label: string, key: "screens" | "fields" | "clientRules" | "serverRules" | "newEntities" | "reports", hint?: string) => (
    <Field label={label} hint={hint}>{(a) => <NumberInput {...a} value={story.features[key]} min={0} max={200} onCommit={(v) => setF({ [key]: v ?? 0 })} />}</Field>
  );

  return (
    <div className="space-y-4 border-b bg-muted/25 px-3 py-4 sm:px-6">
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Title" className="md:col-span-2">{(a) => <Input {...a} value={story.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
        <Field label="Source ID" hint="Preserved from ADO / import">{(a) => <Input {...a} value={story.sourceId} onChange={(e) => set({ sourceId: e.target.value })} />}</Field>
        <Field label="Priority">{(a) => <Select {...a} value={story.priority} onChange={(e) => set({ priority: e.target.value as Story["priority"] }, `priority ${e.target.value}`)}>{["Must", "Should", "Could", "Won't"].map((x) => <option key={x}>{x}</option>)}</Select>}</Field>
        <Field label="Description" className="md:col-span-4">{(a) => <Textarea {...a} value={story.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
      </div>
      {story.type === "Story" && (
        <>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <Label>Acceptance criteria</Label>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" onClick={() => set({ acceptanceCriteria: [...story.acceptanceCriteria, { id: uid("ac"), sourceId: `AC-${story.acceptanceCriteria.length + 1}`, format: "GWT", given: "", when: "", then: "", text: "" }] }, "added AC")}><Plus /> Given/When/Then</Button>
                <Button size="sm" variant="outline" onClick={() => set({ acceptanceCriteria: [...story.acceptanceCriteria, { id: uid("ac"), sourceId: `AC-${story.acceptanceCriteria.length + 1}`, format: "FREE", text: "" }] }, "added AC")}><Plus /> Free text</Button>
              </div>
            </div>
            {story.acceptanceCriteria.length === 0 && <p className="text-sm text-warning">No acceptance criteria: a placeholder test scenario is estimated and confidence is reduced.</p>}
            <ul className="space-y-2">
              {story.acceptanceCriteria.map((a) => (
                <li key={a.id} className="rounded-md border bg-card p-2">
                  <div className="flex flex-wrap items-start gap-2">
                    <Input aria-label="AC id" value={a.sourceId} onChange={(e) => setAc(a.id, { sourceId: e.target.value })} className="h-8 w-20 text-xs" />
                    {a.format === "GWT" ? (
                      <div className="grid min-w-0 flex-1 gap-1.5 md:grid-cols-3">
                        <Input aria-label="Given" placeholder="Given…" value={a.given ?? ""} onChange={(e) => setAc(a.id, { given: e.target.value })} className="h-8" />
                        <Input aria-label="When" placeholder="When…" value={a.when ?? ""} onChange={(e) => setAc(a.id, { when: e.target.value })} className="h-8" />
                        <Input aria-label="Then" placeholder="Then…" value={a.then ?? ""} onChange={(e) => setAc(a.id, { then: e.target.value })} className="h-8" />
                      </div>
                    ) : (
                      <Input aria-label="Criterion" value={a.text} onChange={(e) => setAc(a.id, { text: e.target.value })} className="h-8 min-w-0 flex-1" />
                    )}
                    <Button variant="ghost" size="iconSm" aria-label={`Delete ${a.sourceId}`} onClick={() => set({ acceptanceCriteria: story.acceptanceCriteria.filter((x) => x.id !== a.id) }, `removed ${a.sourceId}`)}><Trash2 /></Button>
                  </div>
                </li>
              ))}
            </ul>
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-muted-foreground">Paste acceptance criteria text (Given/When/Then or bullet list)</summary>
              <PasteAc onAdd={(acs) => set({ acceptanceCriteria: [...story.acceptanceCriteria, ...acs] }, `pasted ${acs.length} AC`)} />
            </details>
          </div>

          <div>
            <Label>Structured features (what the engine decomposes)</Label>
            <div className="mt-1.5 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {num("Screens", "screens")}
              {num("Fields", "fields")}
              {num("Interactive rules", "clientRules", "Client-side UX validation")}
              {num("Server-side rules", "serverRules", "Authoritative data rules")}
              {num("New data entities", "newEntities")}
              {num("Reports", "reports")}
              <Field label="Automation">
                {(a) => (
                  <Select {...a} value={story.features.automation} onChange={(e) => setF({ automation: e.target.value as AutomationKind })}>
                    {["none", "notify", "approval", "scheduled", "orchestration"].map((x) => <option key={x}>{x}</option>)}
                  </Select>
                )}
              </Field>
              <div className="flex flex-col gap-1">
                <Label>Data write / submit</Label>
                <div className="flex h-9 items-center"><Switch label="Data write" checked={story.features.submit} onCheckedChange={(v) => setF({ submit: v })} /></div>
              </div>
              <fieldset className="sm:col-span-3 lg:col-span-4">
                <legend className="text-xs font-medium text-foreground/80">Integrations</legend>
                {project.intake.systems.length === 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">No systems defined in intake.</p>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-3">
                    {project.intake.systems.map((sys) => (
                      <label key={sys.id} className="inline-flex min-h-[32px] items-center gap-1.5 text-sm">
                        <input
                          type="checkbox"
                          className="size-4 accent-[hsl(var(--primary))]"
                          checked={story.features.integrationIds.includes(sys.id)}
                          onChange={(e) => setF({ integrationIds: e.target.checked ? [...story.features.integrationIds, sys.id] : story.features.integrationIds.filter((x) => x !== sys.id) })}
                        />
                        {sys.name}
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{automationReason(story)}</p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <Label>Complexity drivers (0 = none, 2 = high)</Label>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                {(Object.keys(DRIVER_LABEL) as (keyof ComplexityDrivers)[]).map((k) => (
                  <Field key={k} label={DRIVER_LABEL[k]}>
                    {(a) => (
                      <Select {...a} value={story.drivers[k]} onChange={(e) => setD(k, Number(e.target.value))}>
                        <option value={0}>0 — none / low</option>
                        <option value={1}>1 — some</option>
                        <option value={2}>2 — high</option>
                      </Select>
                    )}
                  </Field>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              {c && (
                <div className="rounded-md border bg-card p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-navy">Why {c.computed}? (score {c.score})</span>
                    <Badge variant="muted">Simple &lt; 25 ≤ Medium &lt; 55 ≤ Complex</Badge>
                  </div>
                  <ul className="mt-2 space-y-0.5 text-xs">
                    {c.contributions.map((x) => (
                      <li key={x.label} className="flex justify-between gap-2"><span>{x.label}</span><span className={cn("tabular-nums", x.points < 0 && "text-success")}>{x.points > 0 ? "+" : ""}{x.points}</span></li>
                    ))}
                  </ul>
                  <div className="mt-3 grid gap-2 sm:grid-cols-[120px_1fr_auto] sm:items-end">
                    <Field label="Override to">{(a) => <Select {...a} value={ovValue} onChange={(e) => setOvValue(e.target.value as Complexity)}>{["Simple", "Medium", "Complex"].map((x) => <option key={x}>{x}</option>)}</Select>}</Field>
                    <Field label="Reason (required)">{(a) => <Input {...a} value={ovReason} onChange={(e) => setOvReason(e.target.value)} placeholder="e.g. reuses approved component" />}</Field>
                    <div className="flex gap-1.5">
                      <Button size="sm" disabled={!ovReason.trim()} onClick={() => { set({ complexityOverride: { value: ovValue, reason: ovReason.trim(), at: new Date().toISOString() } }, `complexity overridden to ${ovValue}: ${ovReason.trim()}`); toast("Complexity override saved"); }}>Apply</Button>
                      {story.complexityOverride && <Button size="sm" variant="ghost" onClick={() => set({ complexityOverride: null }, "complexity override cleared")}>Clear</Button>}
                    </div>
                  </div>
                </div>
              )}
              {amb.length > 0 && (
                <div className="rounded-md border border-warning/30 bg-warning/5 p-3">
                  <p className="text-sm font-medium text-navy">Incomplete or contradictory</p>
                  <ul className="mt-1 space-y-1 text-xs">
                    {amb.map((a, idx) => <li key={idx}><Badge variant={a.severity === "High" ? "danger" : "warning"}>{a.severity}</Badge> {a.message}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </>
      )}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Field label="Notes, constraints & challenges" className="min-w-[240px] flex-1">{(a) => <Input {...a} value={story.notes} onChange={(e) => set({ notes: e.target.value })} />}</Field>
        <DeleteStory story={story} />
      </div>
    </div>
  );
}

function PasteAc({ onAdd }: { onAdd: (acs: AcceptanceCriterion[]) => void }) {
  const [t, setT] = React.useState("");
  return (
    <div className="mt-2 flex flex-col gap-2">
      <Textarea aria-label="Acceptance criteria text" value={t} onChange={(e) => setT(e.target.value)} placeholder={"AC-1: Given … When … Then …\n- Free-text criterion"} />
      <Button size="sm" variant="outline" className="self-start" disabled={!t.trim()} onClick={() => { onAdd(parseAcceptanceText(t)); setT(""); }}>Parse & add</Button>
    </div>
  );
}

function DeleteStory({ story }: { story: Story }) {
  const { update } = useActive();
  const [confirm, setConfirm] = React.useState(false);
  return confirm ? (
    <div className="flex items-center gap-2 text-sm" role="alert">
      Delete {story.sourceId}? Its estimate tasks and overrides go too.
      <Button size="sm" variant="destructive" onClick={() => update((p) => ({ ...p, stories: p.stories.filter((s) => s.id !== story.id) }), { area: "Requirements", message: `Deleted ${story.sourceId}` })}>Delete</Button>
      <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
    </div>
  ) : (
    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirm(true)}><Trash2 /> Delete story</Button>
  );
}

/* ---------------- Paste & extract ---------------- */

const SAMPLE = `Epic 5000: Supplier onboarding
Feature 5100: Supplier registration
User Story 5101: Register a new supplier
As a procurement analyst I want to register a supplier so that purchasing can begin.
Fields: legal name, tax ID, country, contact email, bank country, category
Tax ID must be unique and the email format validated. Notify procurement lead on submit.
Acceptance Criteria:
AC-1: Given the form is open When tax ID is blank Then a required message is shown
AC-2: Given a duplicate tax ID When I submit Then the record is rejected
User Story 5102: Supplier approval
As a procurement lead I want to approve new suppliers so that risk is controlled.
Approval by the appropriate manager etc. Sync approved suppliers to SAP nightly.
User Story 5103: Supplier dashboard
Some charts and reports, should be fast?`;

function PasteExtract() {
  const { project, update } = useActive();
  const toast = useToast();
  const [text, setText] = React.useState("");
  const [drafts, setDrafts] = React.useState<(DraftStory & { selected: boolean })[]>([]);
  if (!project) return null;
  const extract = (): void => setDrafts(parseRequirementsText(text, project).map((d) => ({ ...d, selected: true })));
  const accept = (): void => {
    const existing = new Set(project.stories.map((s) => s.sourceId.toLowerCase()));
    const chosen = drafts.filter((d) => d.selected && !existing.has(d.sourceId.toLowerCase()));
    const stories = chosen.map((d) => draftToStory(d));
    const skipped = drafts.filter((d) => d.selected).length - chosen.length;
    update((p) => {
      const next = { ...p, stories: [...p.stories, ...stories] };
      return { ...next, raid: [...next.raid, ...clarificationItems(next, stories)] };
    }, { area: "Requirements", message: `Accepted ${stories.length} extracted item(s)` });
    toast(`${stories.length} item(s) added${skipped ? `, ${skipped} duplicate ID(s) skipped` : ""}`);
    setDrafts([]);
    setText("");
  };
  return (
    <div className="grid gap-5 xl:grid-cols-5">
      <Card className="xl:col-span-2">
        <CardHeader>
          <div>
            <CardTitle>Paste ADO epics, features & stories</CardTitle>
            <CardDescription>Recognises “Epic/Feature/User Story &lt;id&gt;: title”, “As a… I want…”, AC lines and Given/When/Then.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <Textarea aria-label="Requirements text" className="min-h-[300px] font-[inherit] text-[13px]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste text here…" />
          <div className="flex flex-wrap gap-2">
            <Button onClick={extract} disabled={!text.trim()}><Wand2 /> Extract suggestions</Button>
            <Button variant="outline" onClick={() => setText(SAMPLE)}>Insert sample text</Button>
          </div>
          <Callout>Rule-based extraction: matched words are shown as evidence for every suggestion. Review and edit before accepting; nothing is sent anywhere.</Callout>
        </CardContent>
      </Card>
      <Card className="xl:col-span-3">
        <CardHeader>
          <div>
            <CardTitle>Suggestions ({drafts.length})</CardTitle>
            <CardDescription>Uncheck anything you don't want. Ambiguities become clarification questions.</CardDescription>
          </div>
          <Button onClick={accept} disabled={!drafts.some((d) => d.selected)}>Accept selected ({drafts.filter((d) => d.selected).length})</Button>
        </CardHeader>
        <CardContent>
          {drafts.length === 0 ? (
            <EmptyState icon={<Wand2 />} title="Nothing extracted yet">Paste text and select <b>Extract suggestions</b>.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {drafts.map((d, idx) => (
                <li key={idx} className="rounded-md border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input type="checkbox" className="size-4 accent-[hsl(var(--primary))]" aria-label={`Select ${d.title}`} checked={d.selected} onChange={(e) => setDrafts(drafts.map((x, j) => (j === idx ? { ...x, selected: e.target.checked } : x)))} />
                    <Badge variant={d.type === "Epic" ? "navy" : d.type === "Feature" ? "default" : "outline"}>{d.type}</Badge>
                    <span className="text-xs text-muted-foreground">{d.sourceId}{d.parentSourceId && ` ← ${d.parentSourceId}`}</span>
                    <Input aria-label="Title" value={d.title} onChange={(e) => setDrafts(drafts.map((x, j) => (j === idx ? { ...x, title: e.target.value } : x)))} className="h-8 min-w-[200px] flex-1" />
                  </div>
                  {d.type === "Story" && (
                    <>
                      <div className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                        {d.evidence.filter((e) => e.matches.length > 0 || e.value !== "0").map((e) => (
                          <div key={e.field} className="flex gap-1.5">
                            <span className="w-24 shrink-0 text-muted-foreground">{e.field}</span>
                            <span className="font-medium tabular-nums">{e.value}</span>
                            <span className="truncate text-muted-foreground" title={e.matches.join(", ")}>{e.matches.length ? `“${[...new Set(e.matches)].slice(0, 4).join("”, “")}”` : ""}</span>
                          </div>
                        ))}
                      </div>
                      <p className="mt-1 text-xs">{d.acceptanceCriteria.length} acceptance criteria ({d.acceptanceCriteria.filter((a) => a.format === "GWT").length} Given/When/Then)</p>
                      {d.ambiguities.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-xs">
                          {d.ambiguities.map((a, k) => <li key={k} className="text-warning"><AlertTriangle className="mr-1 inline size-3" aria-hidden />{a.message}</li>)}
                        </ul>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- Import ---------------- */

function ImportFile() {
  const { project, update } = useActive();
  const toast = useToast();
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [rows, setRows] = React.useState<string[][]>([]);
  const [mapping, setMapping] = React.useState<ColumnMapping>({});
  const [error, setError] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState("");
  const preview: ImportRow[] = React.useMemo(() => (project && rows.length ? mapImportRows(rows, mapping, project) : []), [rows, mapping, project]);
  if (!project) return null;

  const onFile = async (f: File): Promise<void> => {
    setError(null);
    setFileName(f.name);
    if (f.size > 5_000_000) return setError("File is larger than 5 MB; split it before importing.");
    const text = await f.text();
    try {
      if (/\.json$/i.test(f.name) || text.trim().startsWith("{") || text.trim().startsWith("[")) {
        const { headers: h, rows: r } = jsonToRows(JSON.parse(text));
        if (!r.length) throw new Error("No work items found (expected an array or { value: [...] }).");
        setHeaders(h);
        setRows(r);
        setMapping(guessMapping(h.map((x) => (x === "parent" ? "parent id" : x))));
      } else {
        const all = parseCSV(text);
        if (all.length < 2) throw new Error("CSV needs a header row and at least one data row.");
        setHeaders(all[0]!);
        setRows(all.slice(1));
        setMapping(guessMapping(all[0]!));
      }
    } catch (e) {
      setHeaders([]);
      setRows([]);
      setError(`Could not read file: ${(e as Error).message}`);
    }
  };
  const ok = preview.filter((r) => r.status === "ok");
  const doImport = (): void => {
    const stories = ok.map((r) => draftToStory(r.draft!, r.priority));
    update((p) => {
      const next = { ...p, stories: [...p.stories, ...stories] };
      return { ...next, raid: [...next.raid, ...clarificationItems(next, stories)] };
    }, { area: "Requirements", message: `Imported ${stories.length} row(s) from ${fileName}` });
    toast(`Imported ${stories.length} item(s); ${preview.length - ok.length} skipped`);
    setRows([]);
    setHeaders([]);
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Import a local CSV or JSON export</CardTitle>
          <CardDescription>File is read in the browser only. Map columns, preview, validate, deduplicate and preserve source IDs.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
          <FileUp className="size-4" aria-hidden /> Choose CSV or JSON file
          <input type="file" accept=".csv,.json,text/csv,application/json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {headers.length > 0 && (
          <>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
              {IMPORT_FIELDS.map((f) => (
                <Field key={f} label={f === "sourceId" ? "ID" : f === "parentSourceId" ? "Parent ID" : f.replace(/([A-Z])/g, " $1").toLowerCase()}>
                  {(a) => (
                    <Select {...a} value={mapping[f] ?? ""} onChange={(e) => setMapping({ ...mapping, [f]: e.target.value === "" ? undefined : Number(e.target.value) })}>
                      <option value="">— not mapped —</option>
                      {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                    </Select>
                  )}
                </Field>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="success">{ok.length} valid</Badge>
              <Badge variant="danger">{preview.filter((r) => r.status === "invalid").length} invalid</Badge>
              <Badge variant="warning">{preview.filter((r) => r.status === "duplicate").length} duplicate</Badge>
              <Button className="ml-auto" onClick={doImport} disabled={!ok.length}>Import {ok.length} valid row(s)</Button>
            </div>
            <TableWrap label="Import preview" className="max-h-[420px]">
              <table className="w-full min-w-[760px] border-collapse">
                <thead><tr><Th>Row</Th><Th>Status</Th><Th>ID</Th><Th>Type</Th><Th>Title</Th><Th>AC</Th><Th>Issues</Th></tr></thead>
                <tbody>
                  {preview.map((r) => (
                    <tr key={r.index}>
                      <Td>{r.index + 2}</Td>
                      <Td><Badge variant={r.status === "ok" ? "success" : r.status === "duplicate" ? "warning" : "danger"}>{r.status}</Badge></Td>
                      <Td>{r.draft?.sourceId ?? "—"}</Td>
                      <Td>{r.draft?.type ?? "—"}</Td>
                      <Td className="max-w-[320px] truncate">{r.draft?.title ?? "—"}</Td>
                      <Td>{r.draft?.acceptanceCriteria.length ?? "—"}</Td>
                      <Td className="text-xs text-muted-foreground">{[...r.errors, ...(r.draft?.ambiguities.map((a) => a.message) ?? [])].join("; ")}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </>
        )}
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Expected formats</summary>
          <p className="mt-1">CSV with headers such as <code>ID, Work Item Type, Title, Description, Acceptance Criteria, Parent, Priority</code>. JSON: an array of objects with those keys, or an ADO-like <code>{"{ value: [{ id, fields: { \"System.Title\" … } }] }"}</code> export. HTML in fields is stripped to text.</p>
        </details>
      </CardContent>
    </Card>
  );
}

/* ---------------- Clarifications ---------------- */

function Clarifications() {
  const { project, update } = useActive();
  if (!project) return null;
  const qs = project.raid.filter((r) => r.type === "Clarification");
  const order = { High: 0, Medium: 1, Low: 2 } as const;
  const sorted = [...qs].sort((a, b) => (a.status === "Closed" ? 1 : 0) - (b.status === "Closed" ? 1 : 0) || order[a.priority] - order[b.priority]);
  const set = (id: string, patch: Partial<RaidItem>): void => update((p) => ({ ...p, raid: p.raid.map((r) => (r.id === id ? { ...r, ...patch } : r)) }), patch.status ? { area: "Clarifications", message: `Question ${patch.status.toLowerCase()}` } : undefined);
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Prioritized clarification questions</CardTitle>
          <CardDescription>Generated from missing/vague/contradictory requirements. Assign an owner, a decision deadline and close when answered — open questions lower confidence.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {sorted.length === 0 ? (
          <EmptyState icon={<MessageCircleQuestion />} title="No open questions">Use <b>Raise clarifications</b> in the backlog to scan stories.</EmptyState>
        ) : (
          <TableWrap label="Clarification questions">
            <table className="w-full min-w-[980px] border-collapse">
              <thead><tr><Th>Priority</Th><Th>Question</Th><Th>Story</Th><Th>Owner</Th><Th>Decision by</Th><Th>Impact</Th><Th>Status</Th></tr></thead>
              <tbody>
                {sorted.map((q) => (
                  <tr key={q.id} className={q.status === "Closed" ? "opacity-60" : ""}>
                    <Td><Badge variant={q.priority === "High" ? "danger" : q.priority === "Medium" ? "warning" : "muted"}>{q.priority}</Badge></Td>
                    <Td className="max-w-[360px]">{q.title}<div className="text-[11px] text-muted-foreground">{q.description}</div></Td>
                    <Td className="text-xs">{q.storyIds.map((sid) => project.stories.find((s) => s.id === sid)?.sourceId ?? "—").join(", ")}</Td>
                    <Td><Input aria-label="Owner" value={q.owner} placeholder="Unassigned" onChange={(e) => set(q.id, { owner: e.target.value })} className="h-8 w-40" /></Td>
                    <Td><Input aria-label="Decision deadline" type="date" value={q.dueDate} onChange={(e) => set(q.id, { dueDate: e.target.value })} className="h-8 w-36" /></Td>
                    <Td className="max-w-[200px] text-xs">{q.impact}</Td>
                    <Td>
                      <Select aria-label="Status" value={q.status} onChange={(e) => set(q.id, { status: e.target.value as RaidItem["status"] })} className="h-8 w-32">
                        {["Open", "In progress", "Closed"].map((x) => <option key={x}>{x}</option>)}
                      </Select>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </CardContent>
    </Card>
  );
}
