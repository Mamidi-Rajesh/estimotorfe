import type {
  CatalogEntry,
  Complexity,
  GateId,
  OMP,
  Phase,
  Project,
  Role,
  Story,
  Technology,
  UiTech,
  HistoricalActual,
} from "@/domain/types";
import { PHASES, ROLES } from "@/domain/types";
import { evaluateArchitecture, storyTechnology, type ArchitectureResult } from "./architecture";
import { round2 } from "@/lib/utils";
import { DEFAULT_CATALOG } from "@/data/catalog";

/* ------------------------------------------------------------------ */
/* Arithmetic primitives                                               */
/* ------------------------------------------------------------------ */

export const pert = (x: OMP): number => (x.o + 4 * x.m + x.p) / 6;
export const scaleOmp = (x: OMP, k: number): OMP => ({ o: x.o * k, m: x.m * k, p: x.p * k });
export const addOmp = (a: OMP, b: OMP): OMP => ({ o: a.o + b.o, m: a.m + b.m, p: a.p + b.p });
export const ZERO: OMP = { o: 0, m: 0, p: 0 };

export function validOmp(x: OMP): string | null {
  if ([x.o, x.m, x.p].some((v) => !Number.isFinite(v) || v < 0)) return "Hours must be non-negative numbers.";
  if (!(x.o <= x.m && x.m <= x.p)) return "Expect optimistic ≤ most likely ≤ pessimistic.";
  return null;
}

/* ------------------------------------------------------------------ */
/* Complexity                                                          */
/* ------------------------------------------------------------------ */

export interface ComplexityResult {
  score: number;
  computed: Complexity;
  level: Complexity;
  contributions: { label: string; points: number }[];
  overridden: boolean;
  overrideReason?: string;
}

const AUTOMATION_POINTS: Record<Story["features"]["automation"], number> = {
  none: 0,
  notify: 3,
  approval: 8,
  scheduled: 6,
  orchestration: 12,
};

export const COMPLEXITY_THRESHOLDS = { medium: 25, complex: 55 } as const;

export function scoreComplexity(story: Story, project: Project): ComplexityResult {
  const f = story.features;
  const d = story.drivers;
  const sys = project.intake.systems;
  const integrationPts = f.integrationIds.reduce((s, id) => {
    const novelty = sys.find((x) => x.id === id)?.novelty ?? 1;
    return s + 10 + novelty * 5;
  }, 0);
  const contributions: { label: string; points: number }[] = [
    { label: `${f.screens} screen(s)`, points: f.screens * 6 },
    { label: `${f.fields} field(s)`, points: round2(f.fields * 0.8) },
    { label: `${f.clientRules} interactive rule(s)`, points: f.clientRules * 2 },
    { label: `${f.serverRules} server-side rule(s)`, points: f.serverRules * 3 },
    { label: `${f.integrationIds.length} integration(s) incl. novelty`, points: integrationPts },
    { label: `Automation: ${f.automation}`, points: AUTOMATION_POINTS[f.automation] },
    { label: `${f.newEntities} new data entit(ies)`, points: f.newEntities * 3 },
    { label: `${f.reports} report(s)`, points: f.reports * 4 },
    { label: "Branching", points: d.branching * 5 },
    { label: "Permissions", points: d.permissions * 5 },
    { label: "Data volume", points: d.dataVolume * 4 },
    { label: "Quality bar", points: d.quality * 4 },
    { label: "Migration", points: d.migration * 5 },
    { label: "Ambiguity", points: d.ambiguity * 5 },
    { label: "Reuse available", points: -d.reuse * 4 },
    { label: "Team familiarity", points: -d.familiarity * 4 },
  ].filter((c) => c.points !== 0);
  const score = Math.max(0, round2(contributions.reduce((s, c) => s + c.points, 0)));
  const computed: Complexity =
    score >= COMPLEXITY_THRESHOLDS.complex ? "Complex" : score >= COMPLEXITY_THRESHOLDS.medium ? "Medium" : "Simple";
  const ov = story.complexityOverride;
  return {
    score,
    computed,
    level: ov ? ov.value : computed,
    contributions: contributions.sort((a, b) => Math.abs(b.points) - Math.abs(a.points)),
    overridden: !!ov,
    overrideReason: ov?.reason,
  };
}

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

export type TaskKind = "task" | "loe" | "window";

export interface EstimateTask {
  key: string;
  name: string;
  storyId?: string;
  storySourceId?: string;
  acIds: string[];
  catalogId?: string;
  category: string;
  technology: Technology;
  phase: Phase;
  role: Role;
  qty: number;
  unit: string;
  complexity: Complexity;
  baseOmp: OMP;
  omp: OMP;
  expected: number;
  overridden: boolean;
  overrideReason?: string;
  fixed: boolean; // per-project fixed vs story-level variable
  sharedKey?: string;
  duplicateOf?: string; // suppressed duplicate → not counted
  excluded: boolean;
  systemId?: string;
  rationale: string;
  kind: TaskKind;
  loePhase?: Phase;
  windowDays?: number;
  maxAssignees: number;
  predecessorKeys: string[];
  manual: boolean;
  entryGateOverride?: GateId | null;
  exitGateOverride?: GateId | null;
}

export interface RoleTotals {
  low: number;
  likely: number;
  expected: number;
  high: number;
}

export interface EstimateResult {
  arch: ArchitectureResult;
  tasks: EstimateTask[];
  counted: EstimateTask[];
  duplicates: EstimateTask[];
  totals: RoleTotals; // low = ΣO, likely = ΣM, expected = Σ PERT (base), high = ΣP
  fixedExpected: number;
  variableExpected: number;
  byRole: Record<Role, RoleTotals>;
  byPhase: Record<Phase, RoleTotals>;
  riskReserve: { hours: number; items: { id: string; title: string; probability: number; impactHours: number; ev: number }[]; excludedAsCovered: string[] };
  contingency: { pct: number; hours: number; rationale: string };
  recommended: number; // base expected + reserve + contingency
  confidence: ConfidenceResult;
  complexity: Record<string, ComplexityResult>;
  storyTech: Record<string, { tech: UiTech; reason: string }>;
  tier: Complexity;
}

export interface ConfidenceResult {
  score: number;
  level: "Low" | "Medium" | "High";
  factors: { label: string; points: number; max: number; note: string }[];
}

/** Catalog lookup; a band with an invalid O/M/P range (user edit) falls back to the shipped default for that band. */
function findEntry(catalog: CatalogEntry[], id: string): CatalogEntry | undefined {
  const c = catalog.find((x) => x.id === id);
  const d = DEFAULT_CATALOG.find((x) => x.id === id);
  if (!c) return d;
  if (!d || (["Simple", "Medium", "Complex"] as const).every((b) => !validOmp(c.hours[b]))) return c;
  return { ...c, hours: { Simple: validOmp(c.hours.Simple) ? d.hours.Simple : c.hours.Simple, Medium: validOmp(c.hours.Medium) ? d.hours.Medium : c.hours.Medium, Complex: validOmp(c.hours.Complex) ? d.hours.Complex : c.hours.Complex } };
}

interface MakeArgs {
  key: string;
  entry: CatalogEntry;
  qty: number;
  complexity: Complexity;
  fixed: boolean;
  rationale: string;
  story?: Story;
  acIds?: string[];
  technology?: Technology;
  sharedKey?: string;
  systemId?: string;
  predecessorKeys?: string[];
  maxAssignees?: number;
  nameSuffix?: string;
}

function makeTask(project: Project, a: MakeArgs): EstimateTask {
  const baseOmp = scaleOmp(a.entry.hours[a.complexity], a.qty);
  const ov = project.taskOverrides[a.key];
  const omp = ov ? ov.omp : baseOmp;
  return {
    key: a.key,
    name: a.entry.name + (a.nameSuffix ? ` — ${a.nameSuffix}` : ""),
    storyId: a.story?.id,
    storySourceId: a.story?.sourceId,
    acIds: a.acIds ?? [],
    catalogId: a.entry.id,
    category: a.entry.category,
    technology: a.technology ?? (a.entry.technology === "ANY" ? "GENERAL" : a.entry.technology),
    phase: a.entry.phase,
    role: a.entry.role,
    qty: a.qty,
    unit: a.entry.unit,
    complexity: a.complexity,
    baseOmp,
    omp,
    expected: pert(omp),
    overridden: !!ov,
    overrideReason: ov?.reason,
    fixed: a.fixed,
    sharedKey: a.sharedKey,
    excluded: project.excludedTaskKeys.includes(a.key),
    systemId: a.systemId,
    rationale: a.rationale,
    kind: "task",
    maxAssignees: a.maxAssignees ?? 1,
    predecessorKeys: a.predecessorKeys ?? [],
    manual: false,
  };
}

/** Story-level decomposition. Each acceptance criterion traces to QA/UAT tasks. */
export function decomposeStory(
  story: Story,
  project: Project,
  catalog: CatalogEntry[],
  tech: UiTech,
  dataTech: Technology,
  complexity: Complexity,
): EstimateTask[] {
  const f = story.features;
  const out: EstimateTask[] = [];
  const acIds = story.acceptanceCriteria.map((a) => a.sourceId);
  const k = (suffix: string): string => `${story.id}:${suffix}`;
  const add = (suffix: string, entryId: string, qty: number, rationale: string, extra: Partial<MakeArgs> = {}): void => {
    if (qty <= 0) return;
    const entry = findEntry(catalog, entryId);
    if (!entry) return;
    out.push(makeTask(project, { key: k(suffix), entry, qty, complexity, fixed: false, rationale, story, ...extra }));
  };

  add("ba", "BA.ac", 1, "Refine story acceptance criteria.", { acIds });
  add("design", "STORY.design", 1, "Field and validation spec for this story.", { predecessorKeys: [k("ba")] });

  const dataPred: string[] = [];
  if (f.newEntities > 0) {
    add("data", `${dataTech}.entity`, f.newEntities, `${f.newEntities} new entit(ies) on ${dataTech}.`, { technology: dataTech, predecessorKeys: [k("design")] });
    dataPred.push(k("data"));
  }
  const uiPred = [k("design"), ...dataPred];
  add("ui.screen", `${tech}.screen`, f.screens, `${f.screens} screen(s) in ${tech}.`, { technology: tech, predecessorKeys: uiPred, maxAssignees: f.screens > 2 ? 2 : 1 });
  add("ui.field", `${tech}.field`, f.fields, `${f.fields} field(s).`, { technology: tech, predecessorKeys: [k("ui.screen")] });
  add("ui.rule", `${tech}.rule`, f.clientRules, `${f.clientRules} interactive validation rule(s) — UX feedback only.`, { technology: tech, predecessorKeys: [k("ui.field")] });
  add("server.rule", "SERVER.rule", f.serverRules, `${f.serverRules} authoritative rule(s) enforced on the data tier.`, { technology: dataTech, predecessorKeys: dataPred.length ? dataPred : [k("design")] });
  if (f.submit) add("ui.submit", `${tech}.submit`, 1, "Data write / submit action.", { technology: tech, predecessorKeys: [k("ui.field"), ...dataPred] });
  if (f.submit || f.integrationIds.length > 0)
    add("ui.error", `${tech}.error`, 1, "Failure path, retry and user messaging.", { technology: tech, predecessorKeys: f.submit ? [k("ui.submit")] : [k("ui.screen")] });
  add("ui.a11y", `${tech}.a11y`, f.screens, "Accessibility per screen.", { technology: tech, predecessorKeys: [k("ui.screen")] });

  if (f.automation !== "none") {
    add("flow", `FLOW.${f.automation}`, 1, `Automation: ${f.automation}.`, { technology: "FLOW", predecessorKeys: dataPred.length ? dataPred : [k("design")] });
  }
  for (const sysId of f.integrationIds) {
    const sys = project.intake.systems.find((s) => s.id === sysId);
    const name = sys?.name ?? sysId;
    const setupEntry = findEntry(catalog, "INT.setup");
    if (setupEntry) {
      const setupComplexity: Complexity = (sys?.novelty ?? 1) === 2 ? "Complex" : (sys?.novelty ?? 1) === 1 ? "Medium" : "Simple";
      out.push(
        makeTask(project, {
          key: k(`int.setup.${sysId}`),
          entry: setupEntry,
          qty: 1,
          complexity: setupComplexity,
          fixed: false,
          rationale: `Shared foundation for ${name}; counted once across stories.`,
          story,
          technology: "CONNECTOR",
          sharedKey: `int.setup:${sysId}`,
          systemId: sysId,
          nameSuffix: name,
          predecessorKeys: [k("design")],
        }),
      );
    }
    add(`int.map.${sysId}`, "INT.mapping", 1, `Mapping & actions for ${name}.`, {
      technology: "CONNECTOR",
      systemId: sysId,
      nameSuffix: name,
      predecessorKeys: [k(`int.setup.${sysId}`)],
    });
    add(`int.test.${sysId}`, "INT.test", 1, `Integration scenario test for ${name}.`, { technology: "CONNECTOR", systemId: sysId, nameSuffix: name, acIds });
  }
  add("report", "REPORT.view", f.reports, `${f.reports} report view(s).`, { predecessorKeys: dataPred.length ? dataPred : [k("design")] });

  const buildKeys = out.filter((t) => t.phase === "BUILD").map((t) => t.key);
  if (buildKeys.length) {
    add("unit", `${tech}.unit`, 1, "Unit tests for this story.", { technology: tech, predecessorKeys: buildKeys });
    add("review", "STORY.review", 1, "Peer / code review.", { predecessorKeys: [k("unit")] });
  }
  const acCount = story.acceptanceCriteria.length || 1; // at least one test scenario
  const acNote = story.acceptanceCriteria.length ? `${acCount} acceptance criteria.` : "No AC captured — 1 placeholder scenario (raises ambiguity).";
  add("qa.case", "QA.case", acCount, `Test cases traced to ${acNote}`, { acIds });
  add("qa.exec", "QA.exec", acCount, `Functional execution for ${acNote}`, { acIds, predecessorKeys: [k("qa.case")] });
  add("uat", "UAT.ac", acCount, `Business UAT for ${acNote}`, { acIds });
  return out;
}

export function projectTier(p: Project): Complexity {
  const stories = p.stories.filter((s) => s.inScope && s.type === "Story").length;
  const systems = p.intake.systems.length;
  if (stories > 15 || systems >= 3 || (p.intake.criticality === "High" && stories > 10)) return "Complex";
  if (stories <= 5 && systems === 0) return "Simple";
  return "Medium";
}

function sdlcTasks(p: Project, catalog: CatalogEntry[], arch: ArchitectureResult, storyTasks: EstimateTask[]): EstimateTask[] {
  const tier = projectTier(p);
  const out: EstimateTask[] = [];
  const stories = p.stories.filter((s) => s.inScope && s.type === "Story");
  const screens = stories.reduce((s, x) => s + x.features.screens, 0);
  const systems = p.intake.systems.length;
  const stakeholders = Math.max(1, p.intake.stakeholders.length);
  const migration = stories.some((s) => s.drivers.migration > 0);
  const perf = p.intake.criticality === "High" || (p.intake.concurrentUsers ?? 0) > 200;
  const add = (id: string, qty: number, rationale: string, preds: string[] = [], extra: Partial<MakeArgs> = {}): void => {
    const entry = findEntry(catalog, id);
    if (!entry || qty <= 0) return;
    out.push(makeTask(p, { key: `sdlc:${id}`, entry, qty, complexity: tier, fixed: true, rationale, predecessorKeys: preds, ...extra }));
  };
  const why = `Fixed per-project task, ${tier} tier.`;
  // A
  add("A.interviews", stakeholders, `${stakeholders} stakeholder(s) captured.`);
  add("A.process", 1, why, ["sdlc:A.interviews"]);
  add("A.workshops", 1, why, ["sdlc:A.interviews"]);
  add("A.workshops.arch", 1, why, ["sdlc:A.interviews"]);
  add("A.brd", 1, why, ["sdlc:A.workshops", "sdlc:A.process"]);
  add("A.data", 1, why, ["sdlc:A.workshops"]);
  add("A.trace", 1, why, ["sdlc:A.brd"]);
  add("A.approval", 1, why, ["sdlc:A.brd", "sdlc:A.trace", "sdlc:A.data"]);
  // B
  add("B.env", 1, why);
  add("B.options", 1, why);
  add("B.hld", 1, why, ["sdlc:B.options"]);
  add("B.datamodel", 1, why, ["sdlc:B.options"]);
  add("B.integration", systems, `${systems} integrated system(s).`, ["sdlc:B.hld"]);
  add("B.security", 1, why, ["sdlc:B.hld"]);
  add("B.nfr", 1, why, ["sdlc:B.hld"]);
  add("B.review", 1, why, ["sdlc:B.security", "sdlc:B.nfr", "sdlc:B.datamodel"]);
  // C
  add("C.journeys", 1, why);
  add("C.wireframes", Math.max(1, screens), `${screens} screen(s) across stories.`, ["sdlc:C.journeys"]);
  add("C.designsystem", 1, why, ["sdlc:C.journeys"]);
  add("C.prototype", 1, why, ["sdlc:C.wireframes"]);
  add("C.lld", 1, why);
  add("C.testapproach", 1, why);
  add("C.signoff", 1, why, ["sdlc:C.prototype", "sdlc:C.lld"]);
  // D
  add("D.repo", 1, why);
  add("D.shared", 1, why, ["sdlc:D.repo"]);
  if (arch.uiTech === "CODEAPP" || stories.some((s) => s.techOverride === "CODEAPP"))
    add("D.codeapp", 1, "Code app selected: scaffolding, SDK init, auth and packaging.", ["sdlc:D.repo"]);
  add("D.security", 1, why, ["sdlc:D.repo"]);
  add("D.telemetry", 1, why, ["sdlc:D.repo"]);
  // E
  add("E.plan", 1, why);
  add("E.sit", systems, `${systems} integrated system(s).`, ["sdlc:F.deployqa"]);
  add("E.e2e", 1, why, ["sdlc:F.deployqa"]);
  add("E.a11y", 1, why, ["sdlc:F.deployqa"]);
  add("E.security", 1, why, ["sdlc:F.deployqa"]);
  if (perf) add("E.perf", 1, "Criticality/concurrency warrants performance testing.", ["sdlc:F.deployqa"]);
  add("E.uatprep", 1, why);
  add("E.uatsupport", 1, why, ["sdlc:F.deployuat", "sdlc:E.uatprep"]);
  add("E.signoff", 1, "Business approval is a separate milestone.", ["sdlc:E.uatsupport"]);
  // F
  add("F.env", 1, why);
  add("F.source", 1, why);
  add("F.pipeline", 1, why, ["sdlc:F.env", "sdlc:F.source"]);
  add("F.deployqa", 1, why);
  add("F.deployuat", 1, why);
  add("F.runbook", 1, why);
  if (migration) add("F.migration", 1, "Migration driver set on at least one story.", ["sdlc:F.runbook"]);
  add("F.cab", 1, why, ["sdlc:F.runbook"]);
  add("F.prod", 1, why, ["sdlc:F.cab"]);
  add("F.verify", 1, why, ["sdlc:F.prod"]);
  // G
  add("G.admin", 1, why);
  add("G.tdd", 1, why);
  add("G.userguide", 1, why);
  add("G.supportguide", 1, why);
  add("G.prep", 1, why, ["sdlc:G.admin", "sdlc:G.tdd", "sdlc:G.supportguide"]);
  add("G.session", 1, why, ["sdlc:G.prep"]);
  add("G.session.support", 1, why, ["sdlc:G.prep"]);
  add("G.accept", 1, "Support acceptance closes handover (in hypercare).");
  // I
  add("I.kickoff", 1, why);
  add("I.closeout", 1, why);

  // Defect buffer — applied ONCE, as separate remediation (DEV) and retest (QA) tasks.
  const pct = p.estimate.defectBufferPct / 100;
  if (pct > 0) {
    const devBuild = [...storyTasks, ...out].filter((t) => t.role === "DEV" && t.phase === "BUILD" && !t.duplicateOf && !t.excluded);
    const qaExec = storyTasks.filter((t) => t.catalogId === "QA.exec" && !t.excluded);
    const devSum = devBuild.reduce((s, t) => addOmp(s, t.omp), ZERO);
    const qaSum = qaExec.reduce((s, t) => addOmp(s, t.omp), ZERO);
    out.push(computedTask(p, "sdlc:E.defects", "Defect remediation buffer (applied once)", "TEST", "DEV", scaleOmp(devSum, pct), `${p.estimate.defectBufferPct}% of developer build effort. Not repeated in task ranges.`, ["sdlc:E.e2e"]));
    out.push(computedTask(p, "sdlc:E.retest", "Defect retest (applied once)", "TEST", "QA", scaleOmp(qaSum, pct), `${p.estimate.defectBufferPct}% of functional execution effort.`, ["sdlc:E.defects"]));
  }
  return out;
}

function computedTask(p: Project, key: string, name: string, phase: Phase, role: Role, base: OMP, rationale: string, preds: string[] = [], kind: EstimateTask["kind"] = "task", extra: Partial<EstimateTask> = {}): EstimateTask {
  const ov = p.taskOverrides[key];
  const omp = ov ? ov.omp : base;
  return {
    key,
    name,
    acIds: [],
    category: phase === "HYPERCARE" ? "Hypercare" : phase === "PM" ? "PM" : "Computed",
    technology: "GENERAL",
    phase,
    role,
    qty: 1,
    unit: "computed",
    complexity: "Medium",
    baseOmp: base,
    omp,
    expected: pert(omp),
    overridden: !!ov,
    overrideReason: ov?.reason,
    fixed: true,
    excluded: p.excludedTaskKeys.includes(key),
    rationale,
    kind,
    maxAssignees: kind === "task" ? 1 : 3,
    predecessorKeys: preds,
    manual: false,
    ...extra,
  };
}

/** Hypercare: calendar coverage converted to effort from staffing, not "2 weeks = 80h". */
export function hypercareTasks(p: Project): EstimateTask[] {
  const h = p.hypercare;
  const days = Math.max(0, Math.round(h.weeks * 5));
  if (days === 0) return [];
  const out: EstimateTask[] = [];
  for (const role of ROLES) {
    const perDay = h.dailySupportHours[role] ?? 0;
    if (perDay <= 0) continue;
    const hrs = perDay * days;
    out.push(
      computedTask(p, `hc:${role}`, `Hypercare coverage (${role})`, "HYPERCARE", role, { o: hrs, m: hrs, p: hrs }, `${perDay} h/day × ${days} workdays of coverage.`, [], "window", { windowDays: days }),
    );
  }
  const incidents = h.expectedIncidentsPerWeek * h.weeks;
  if (incidents > 0) {
    const m = incidents * h.hoursPerIncident;
    out.push(
      computedTask(p, "hc:incidents", "Hypercare incident triage, fixes & retest", "HYPERCARE", "DEV", { o: m * 0.5, m, p: m * 1.75 }, `${incidents} expected incident(s) × ${h.hoursPerIncident} h (judgement input).`, [], "window", { windowDays: days }),
    );
  }
  return out;
}

function loeTasks(p: Project, counted: EstimateTask[]): EstimateTask[] {
  const out: EstimateTask[] = [];
  const phaseOmp = (ph: Phase): OMP => counted.filter((t) => t.phase === ph && t.role !== "PM").reduce((s, t) => addOmp(s, t.omp), ZERO);
  const pm = p.estimate.pmPct / 100;
  if (pm > 0) {
    for (const ph of PHASES) {
      if (ph === "PM") continue;
      const base = phaseOmp(ph);
      if (pert(base) <= 0) continue;
      out.push(computedTask(p, `loe:PM:${ph}`, `PM governance & status — ${ph.toLowerCase()}`, "PM", "PM", scaleOmp(base, pm), `${p.estimate.pmPct}% of ${ph.toLowerCase()} effort, spread across the phase (RAID, status, change control).`, [], "loe", { loePhase: ph }));
    }
  }
  const build = phaseOmp("BUILD");
  const ba = p.estimate.baBuildSupportPct / 100;
  if (ba > 0 && pert(build) > 0)
    out.push(computedTask(p, "loe:BA:BUILD", "BA clarification support during build", "BUILD", "BA", scaleOmp(build, ba), `${p.estimate.baBuildSupportPct}% of build effort.`, [], "loe", { loePhase: "BUILD" }));
  const ar = p.estimate.archOversightPct / 100;
  if (ar > 0 && pert(build) > 0)
    out.push(computedTask(p, "loe:ARCH:BUILD", "Technical lead oversight during build", "BUILD", "ARCH", scaleOmp(build, ar), `${p.estimate.archOversightPct}% of build effort.`, [], "loe", { loePhase: "BUILD" }));
  return out;
}

function manualToTasks(p: Project): EstimateTask[] {
  return p.manualTasks.map((m) => {
    const ov = p.taskOverrides[m.key];
    const omp = ov ? ov.omp : m.omp;
    return {
      key: m.key,
      name: m.name,
      storyId: m.storyId,
      acIds: [],
      category: "Manual WBS",
      technology: "GENERAL",
      phase: m.phase,
      role: m.role,
      qty: 1,
      unit: "task",
      complexity: "Medium",
      baseOmp: m.omp,
      omp,
      expected: pert(omp),
      overridden: !!ov,
      overrideReason: ov?.reason,
      fixed: !m.storyId,
      excluded: p.excludedTaskKeys.includes(m.key),
      rationale: m.loe ? "Manual WBS row (level of effort across its phase)." : m.windowDays ? `Manual WBS row (${m.windowDays}-workday coverage window).` : "Manually entered WBS row.",
      kind: m.loe ? "loe" : m.windowDays ? "window" : "task",
      loePhase: m.loe ? m.phase : undefined,
      windowDays: m.windowDays,
      maxAssignees: m.maxAssignees,
      predecessorKeys: m.predecessorKeys,
      manual: true,
      entryGateOverride: m.entryGate,
      exitGateOverride: m.exitGate,
    } satisfies EstimateTask;
  });
}

/** Suppress duplicates: tasks sharing a sharedKey are counted once (first occurrence). */
export function suppressDuplicates(tasks: EstimateTask[]): EstimateTask[] {
  const seen = new Map<string, string>();
  return tasks.map((t) => {
    if (!t.sharedKey) return t;
    const first = seen.get(t.sharedKey);
    if (first) return { ...t, duplicateOf: first };
    seen.set(t.sharedKey, t.key);
    return t;
  });
}

const emptyTotals = (): RoleTotals => ({ low: 0, likely: 0, expected: 0, high: 0 });

export function totalsOf(tasks: EstimateTask[]): RoleTotals {
  const t = emptyTotals();
  for (const x of tasks) {
    t.low += x.omp.o;
    t.likely += x.omp.m;
    t.expected += x.expected;
    t.high += x.omp.p;
  }
  return t;
}

export function computeConfidence(p: Project, historical: HistoricalActual[]): ConfidenceResult {
  const stories = p.stories.filter((s) => s.inScope && s.type === "Story");
  const complete = stories.filter((s) => s.acceptanceCriteria.length > 0 && s.drivers.ambiguity === 0).length;
  const ratio = stories.length ? complete / stories.length : p.manualTasks.length ? 0.6 : 0;
  const openClar = p.raid.filter((r) => r.type === "Clarification" && r.status !== "Closed").length;
  const reqPts = Math.max(0, Math.round(40 * ratio - Math.min(10, openClar * 2)));
  const histPts = historical.length >= 10 ? 20 : historical.length > 0 ? 10 : 0;
  const blockers = p.raid.filter((r) => r.blocker && r.status !== "Closed").length;
  const extDeps = p.raid.filter((r) => r.type === "Dependency" && r.status !== "Closed").length;
  const depPts = Math.max(0, 25 - blockers * 5 - extDeps * 2);
  const i = p.intake;
  const unknowns =
    (i.userCount == null ? 1 : 0) +
    (i.concurrentUsers == null ? 1 : 0) +
    i.entities.filter((e) => e.records == null || e.sensitivity === "Unknown").length +
    i.systems.filter((s) => s.sandboxAvailable === "Unknown" || s.connector === "Unknown").length;
  const unkPts = Math.max(0, 15 - unknowns * 2);
  const score = reqPts + histPts + depPts + unkPts;
  return {
    score,
    level: score >= 70 ? "High" : score >= 45 ? "Medium" : "Low",
    factors: [
      { label: "Requirements completeness", points: reqPts, max: 40, note: `${complete}/${stories.length} stories have AC and no ambiguity flag; ${openClar} open clarification(s).` },
      { label: "Historical calibration data", points: histPts, max: 20, note: historical.length ? `${historical.length} anonymized actual(s) loaded.` : "No historical actuals loaded." },
      { label: "Dependencies & blockers", points: depPts, max: 25, note: `${blockers} open blocker(s), ${extDeps} open external dependenc(ies).` },
      { label: "Known unknowns", points: unkPts, max: 15, note: `${unknowns} unknown intake value(s) (volumes, sensitivity, sandbox, connector tier).` },
    ],
  };
}

/** Main entry: deterministic estimate for a project. */
export function estimateProject(p: Project, catalog: CatalogEntry[], historical: HistoricalActual[] = []): EstimateResult {
  const arch = evaluateArchitecture(p);
  const complexity: Record<string, ComplexityResult> = {};
  const storyTech: Record<string, { tech: UiTech; reason: string }> = {};
  let storyTasks: EstimateTask[] = [];

  if (!p.estimate.useManualWbsOnly) {
    for (const s of p.stories) {
      if (s.type !== "Story") continue;
      const c = scoreComplexity(s, p);
      complexity[s.id] = c;
      const st = storyTechnology(s, arch);
      storyTech[s.id] = st;
      if (!s.inScope) continue;
      storyTasks.push(...decomposeStory(s, p, catalog, st.tech, arch.dataTech, c.level));
    }
    storyTasks = suppressDuplicates(storyTasks);
  }

  let tasks: EstimateTask[] = [...storyTasks];
  if (!p.estimate.useManualWbsOnly && p.estimate.includeSdlc) {
    tasks.push(...sdlcTasks(p, catalog, arch, storyTasks));
    tasks.push(...hypercareTasks(p));
  }
  tasks.push(...manualToTasks(p));
  if (!p.estimate.useManualWbsOnly) {
    const countedSoFar = tasks.filter((t) => !t.duplicateOf && !t.excluded);
    tasks.push(...loeTasks(p, countedSoFar));
  }

  const counted = tasks.filter((t) => !t.duplicateOf && !t.excluded);
  const duplicates = tasks.filter((t) => !!t.duplicateOf);
  const totals = totalsOf(counted);
  const byRole = Object.fromEntries(ROLES.map((r) => [r, totalsOf(counted.filter((t) => t.role === r))])) as Record<Role, RoleTotals>;
  const byPhase = Object.fromEntries(PHASES.map((ph) => [ph, totalsOf(counted.filter((t) => t.phase === ph))])) as Record<Phase, RoleTotals>;

  const risks = p.raid.filter((r) => r.type === "Risk" && r.status !== "Closed");
  const reserveItems = risks
    .filter((r) => !r.coveredInTaskRange && (r.probability ?? 0) > 0 && (r.impactHours ?? 0) > 0)
    .map((r) => ({ id: r.id, title: r.title, probability: r.probability ?? 0, impactHours: r.impactHours ?? 0, ev: (r.probability ?? 0) * (r.impactHours ?? 0) }));
  const reserveHours = reserveItems.reduce((s, r) => s + r.ev, 0);
  const contingencyHours = (p.estimate.managementContingencyPct / 100) * totals.expected;

  return {
    arch,
    tasks,
    counted,
    duplicates,
    totals,
    fixedExpected: counted.filter((t) => t.fixed).reduce((s, t) => s + t.expected, 0),
    variableExpected: counted.filter((t) => !t.fixed).reduce((s, t) => s + t.expected, 0),
    byRole,
    byPhase,
    riskReserve: { hours: reserveHours, items: reserveItems, excludedAsCovered: risks.filter((r) => r.coveredInTaskRange).map((r) => r.title) },
    contingency: { pct: p.estimate.managementContingencyPct, hours: contingencyHours, rationale: p.estimate.contingencyRationale },
    recommended: totals.expected + reserveHours + contingencyHours,
    confidence: computeConfidence(p, historical),
    complexity,
    storyTech,
    tier: projectTier(p),
  };
}

/** Calibration factors from anonymized actuals: Σactual / Σestimated per category. Suggestion only. */
export function calibrationFactors(historical: HistoricalActual[]): { category: string; samples: number; factor: number }[] {
  const by = new Map<string, { est: number; act: number; n: number }>();
  for (const h of historical) {
    if (!(h.estimatedHours > 0) || !(h.actualHours >= 0)) continue;
    const cur = by.get(h.category) ?? { est: 0, act: 0, n: 0 };
    cur.est += h.estimatedHours;
    cur.act += h.actualHours;
    cur.n += 1;
    by.set(h.category, cur);
  }
  return [...by.entries()]
    .map(([category, v]) => ({ category, samples: v.n, factor: round2(v.act / v.est) }))
    .sort((a, b) => a.category.localeCompare(b.category));
}

/** Compare UI technologies by re-running the same engine with the UI forced (no hybrid double-count). */
export function compareUiTech(p: Project, catalog: CatalogEntry[], a: UiTech, b: UiTech): { tech: UiTech; result: EstimateResult }[] {
  return [a, b].map((tech) => {
    const variant: Project = {
      ...p,
      architecture: { ...p.architecture, selectedUi: tech },
      stories: p.stories.map((s) => ({ ...s, techOverride: null })),
      taskOverrides: {},
    };
    return { tech, result: estimateProject(variant, catalog) };
  });
}
