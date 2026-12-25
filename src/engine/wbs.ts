import type { GateId, Phase, Project, Resource } from "@/domain/types";
import type { EstimateResult, EstimateTask } from "./estimation";
import { addBooking, schedule, type Booked, type CapacityResource, type LoeTask, type ScheduleResult, type SchedTask } from "./scheduler";

export const GATES: { id: GateId; name: string; owner: string }[] = [
  { id: "G0", name: "Project kickoff", owner: "PM" },
  { id: "G1", name: "Requirements baseline approved", owner: "Business owner" },
  { id: "G2", name: "Architecture approved", owner: "Architecture board" },
  { id: "G3", name: "Design sign-off", owner: "Business owner" },
  { id: "G4", name: "Build complete (code freeze)", owner: "Technical lead" },
  { id: "G5", name: "UAT business sign-off", owner: "Business owner" },
  { id: "G6", name: "Go-live", owner: "Change board / PM" },
  { id: "G7", name: "Hypercare exit", owner: "Support lead" },
  { id: "G8", name: "Project closed", owner: "PM" },
];

const PHASE_GATES: Record<Phase, { entry: GateId | null; exit: GateId | null }> = {
  DISCOVERY: { entry: "G0", exit: "G1" },
  ARCHITECTURE: { entry: "G1", exit: "G2" },
  DESIGN: { entry: "G2", exit: "G3" },
  BUILD: { entry: "G3", exit: "G4" },
  TEST: { entry: "G4", exit: "G5" },
  ALM: { entry: "G5", exit: "G6" },
  KT: { entry: "G4", exit: "G6" },
  HYPERCARE: { entry: "G6", exit: "G7" },
  PM: { entry: null, exit: null },
};

/** Entry/exit overrides that create realistic overlap (setup during design, QA planning early...). */
const ENTRY_OVERRIDE: Record<string, GateId | null> = {
  "sdlc:B.env": "G0",
  "sdlc:B.options": "G0",
  "sdlc:D.repo": "G2",
  "sdlc:D.shared": "G2",
  "sdlc:D.codeapp": "G2",
  "sdlc:D.security": "G2",
  "sdlc:D.telemetry": "G2",
  "sdlc:E.plan": "G2",
  "sdlc:F.env": "G1",
  "sdlc:F.source": "G2",
  "sdlc:F.pipeline": "G2",
  "sdlc:F.deployqa": "G4",
  "sdlc:F.deployuat": "G4",
  "sdlc:F.runbook": "G4",
  "sdlc:F.migration": "G4",
  "sdlc:F.cab": "G4",
  "sdlc:F.prod": "G5",
  "sdlc:G.session": "G5",
  "sdlc:G.session.support": "G5",
  "sdlc:G.accept": "G6",
  "sdlc:I.kickoff": null,
  "sdlc:I.closeout": "G7",
};
const EXIT_OVERRIDE: Record<string, GateId | null> = {
  "sdlc:F.env": "G4",
  "sdlc:F.source": "G4",
  "sdlc:F.pipeline": "G4",
  "sdlc:F.deployqa": "G5",
  "sdlc:F.deployuat": "G5",
  "sdlc:E.plan": "G4",
  "sdlc:B.env": "G2",
  "sdlc:G.accept": "G7",
  "sdlc:I.kickoff": "G0",
  "sdlc:I.closeout": "G8",
};

function entryGate(t: EstimateTask): GateId | null {
  if (t.entryGateOverride !== undefined) return t.entryGateOverride;
  if (t.key in ENTRY_OVERRIDE) return ENTRY_OVERRIDE[t.key]!;
  if (t.catalogId === "QA.case") return "G3";
  if (t.catalogId === "QA.exec" || t.catalogId === "INT.test") return "G4";
  if (t.catalogId === "UAT.ac") return "G4";
  if (t.manual && t.phase === "PM") return null;
  return PHASE_GATES[t.phase].entry;
}

function exitGate(t: EstimateTask): GateId | null {
  if (t.exitGateOverride !== undefined) return t.exitGateOverride;
  if (t.key in EXIT_OVERRIDE) return EXIT_OVERRIDE[t.key]!;
  if (t.manual && t.phase === "PM") return null;
  return PHASE_GATES[t.phase].exit;
}

export interface WbsGraph {
  tasks: SchedTask[];
  loe: LoeTask[];
}

/** Convert counted estimate tasks into a dependency graph with phase gates and external lead times. */
export function buildWbs(p: Project, est: EstimateResult, scopeFactor = 1): WbsGraph {
  const counted = est.counted;
  const keyMap = new Map<string, string>(); // duplicate → canonical
  for (const d of est.duplicates) if (d.duplicateOf) keyMap.set(d.key, d.duplicateOf);
  const countedKeys = new Set(counted.map((t) => t.key));
  const resolve = (k: string): string | null => {
    const c = keyMap.get(k) ?? k;
    return countedKeys.has(c) ? c : null;
  };

  const tasks: SchedTask[] = [];
  const loe: LoeTask[] = [];
  const gateExitPreds = new Map<GateId, string[]>();
  for (const g of GATES) gateExitPreds.set(g.id, []);

  for (const t of counted) {
    if (t.kind === "loe") {
      loe.push({ id: t.key, name: t.name, role: t.role, hours: t.expected * scopeFactor, phase: t.loePhase ?? "BUILD" });
      continue;
    }
    const preds = new Set<string>();
    const entry = entryGate(t);
    if (entry) preds.add(entry);
    for (const k of t.predecessorKeys) {
      const r = resolve(k);
      if (r && r !== t.key) preds.add(r);
      else if (!r && t.manual) preds.add(k); // keep for validation reporting (missing predecessor)
    }
    // build tasks also wait for the solution/repository setup
    if (t.phase === "BUILD" && !t.fixed && countedKeys.has("sdlc:D.repo")) preds.add("sdlc:D.repo");
    if ((t.catalogId === "QA.exec" || t.catalogId === "INT.test") && countedKeys.has("sdlc:F.deployqa")) preds.add("sdlc:F.deployqa");
    if (t.catalogId === "UAT.ac") {
      if (countedKeys.has("sdlc:F.deployuat")) preds.add("sdlc:F.deployuat");
      if (countedKeys.has("sdlc:E.uatprep")) preds.add("sdlc:E.uatprep");
    }
    if (t.key === "sdlc:F.deployuat") ["sdlc:E.e2e", "sdlc:E.sit"].forEach((k) => countedKeys.has(k) && preds.add(k));
    if (t.key === "sdlc:E.signoff") counted.filter((x) => x.catalogId === "UAT.ac").forEach((x) => preds.add(x.key));

    tasks.push({
      id: t.key,
      name: t.name + (t.storySourceId ? ` [${t.storySourceId}]` : ""),
      phase: t.phase,
      role: t.role,
      hours: t.expected * scopeFactor,
      preds: [...preds].map((id) => ({ id, lag: id === "G0" && (t.key === "sdlc:B.options" || t.key === "sdlc:B.env") ? 5 : 0 })),
      kind: t.kind === "window" ? "window" : "task",
      durationDays: t.windowDays,
      maxAssignees: t.maxAssignees,
      storyId: t.storyId,
    });
    const exit = exitGate(t);
    if (exit) gateExitPreds.get(exit)!.push(t.key);
  }

  // external dependencies (lead times are separate from internal person-hours)
  for (const r of p.raid) {
    if (r.type !== "Dependency" || r.status === "Closed" || !(r.leadTimeDays && r.leadTimeDays > 0)) continue;
    const id = `ext:${r.id}`;
    tasks.push({
      id,
      name: `External: ${r.title}`,
      phase: "EXTERNAL",
      hours: 0,
      preds: [{ id: r.raisedAtGate ?? "G0", lag: 0 }],
      kind: "external",
      durationDays: r.leadTimeDays,
      maxAssignees: 0,
      owner: r.externalTeam || r.owner,
    });
    let linked = false;
    if (r.systemId) {
      for (const t of tasks) {
        if (t.kind === "task" && t.phase === "BUILD" && counted.find((c) => c.key === t.id)?.systemId === r.systemId) {
          t.preds.push({ id, lag: 0 });
          linked = true;
        }
      }
    }
    if (!linked) gateExitPreds.get(r.blocksGate ?? "G3")!.push(id);
  }

  // gates: each waits for its exit tasks and the previous gate
  GATES.forEach((g, i) => {
    const preds = [...gateExitPreds.get(g.id)!];
    if (i > 0) preds.push(GATES[i - 1]!.id);
    tasks.push({ id: g.id, name: `${g.id} · ${g.name}`, phase: "GATE", hours: 0, preds: preds.map((id) => ({ id, lag: 0 })), kind: "milestone", maxAssignees: 0, gate: g.id, owner: g.owner });
  });
  return { tasks, loe };
}

export function capacityResources(p: Project, pool: Resource[], teamOverride?: Project["plan"]["team"]): CapacityResource[] {
  const team = teamOverride ?? p.plan.team;
  return team
    .map((m): CapacityResource | null => {
      const r = pool.find((x) => x.id === m.resourceId);
      if (!r) return null;
      return {
        id: r.id,
        name: r.name,
        role: r.role,
        hoursPerDay: (r.hoursPerDay * (r.availabilityPct / 100) * m.allocationPct) / 100,
        totalHoursPerDay: r.hoursPerDay * (r.availabilityPct / 100),
        leave: r.leave.map((l) => ({ from: l.from, to: l.to })),
        rate: r.rate,
      };
    })
    .filter((x): x is CapacityResource => x !== null);
}

export interface PlanOptions {
  startDate?: string;
  team?: Project["plan"]["team"];
  scopeFactor?: number;
  booked?: Booked;
}

export function planProject(p: Project, est: EstimateResult, pool: Resource[], opts: PlanOptions = {}): ScheduleResult {
  const g = buildWbs(p, est, opts.scopeFactor ?? 1);
  return schedule({
    tasks: g.tasks,
    loe: g.loe,
    startDate: opts.startDate ?? p.plan.startDate,
    holidays: p.plan.holidays.map((h) => h.date),
    resources: capacityResources(p, pool, opts.team),
    booked: opts.booked,
  });
}

/**
 * Portfolio scheduling over a shared pool: projects are scheduled in priority order,
 * each consuming capacity so later projects see what is genuinely left (no false parallel capacity).
 */
export function planPortfolio(
  projects: { project: Project; est: EstimateResult }[],
  pool: Resource[],
): { projectId: string; result: ScheduleResult; bookedBefore: Booked }[] {
  const ordered = [...projects].filter((x) => x.project.status !== "Archived").sort((a, b) => a.project.plan.priority - b.project.plan.priority || a.project.name.localeCompare(b.project.name));
  let booked: Booked = {};
  const out: { projectId: string; result: ScheduleResult; bookedBefore: Booked }[] = [];
  for (const { project, est } of ordered) {
    const result = planProject(project, est, pool, { booked });
    out.push({ projectId: project.id, result, bookedBefore: booked });
    booked = addBooking(booked, result.used);
  }
  return out;
}
 