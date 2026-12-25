import { describe, expect, it } from "vitest";
import { seedState, normaliseToTotal } from "@/data/seed";
import { DEFAULT_CATALOG } from "@/data/catalog";
import { calibrationFactors, compareUiTech, decomposeStory, estimateProject, pert, suppressDuplicates, totalsOf, validOmp } from "../estimation";
import { buildWbs, planPortfolio, planProject } from "../wbs";
import { schedule, topoSort, type SchedTask } from "../scheduler";
import { computeCost } from "../cost";
import { detectAmbiguities, guessMapping, jsonToRows, mapImportRows, parseAcceptanceText, parseRequirementsText } from "../parsing";
import { escapeCell, parseCSV, toCSV } from "@/lib/csv";
import { isWeekend } from "@/lib/dates";
import type { Project } from "@/domain/types";

const state = seedState();
const byId = (id: string): Project => structuredClone(state.projects.find((p) => p.id === id)!);
const cat = DEFAULT_CATALOG;

describe("PERT & totals arithmetic", () => {
  it("PERT expected = (O + 4M + P) / 6", () => {
    expect(pert({ o: 2, m: 4, p: 12 })).toBeCloseTo(5, 10);
    expect(pert({ o: 6, m: 6, p: 6 })).toBe(6);
  });
  it("validates O ≤ M ≤ P", () => {
    expect(validOmp({ o: 1, m: 2, p: 3 })).toBeNull();
    expect(validOmp({ o: 3, m: 2, p: 4 })).not.toBeNull();
    expect(validOmp({ o: -1, m: 2, p: 4 })).not.toBeNull();
  });
  it("estimate totals equal the sum of counted unique tasks", () => {
    for (const p of state.projects) {
      const est = estimateProject(p, cat);
      const sumE = est.counted.reduce((s, t) => s + t.expected, 0);
      expect(est.totals.expected).toBeCloseTo(sumE, 6);
      const roleSum = Object.values(est.byRole).reduce((s, r) => s + r.expected, 0);
      expect(roleSum).toBeCloseTo(est.totals.expected, 6);
      const phaseSum = Object.values(est.byPhase).reduce((s, r) => s + r.expected, 0);
      expect(phaseSum).toBeCloseTo(est.totals.expected, 6);
      expect(est.totals.low).toBeLessThanOrEqual(est.totals.expected + 1e-9);
      expect(est.totals.high).toBeGreaterThanOrEqual(est.totals.expected - 1e-9);
      expect(est.fixedExpected + est.variableExpected).toBeCloseTo(est.totals.expected, 6);
    }
  });
  it("seeded sample WBS totals exactly 1,000 base person-hours", () => {
    const est = estimateProject(byId("p-1000"), cat);
    expect(est.totals.expected).toBeCloseTo(1000, 9);
    expect(est.totals.likely).toBeCloseTo(1000, 9);
    expect(normaliseToTotal([1, 1, 1], 1000).reduce((a, b) => a + b, 0)).toBe(1000);
  });
  it("risk reserve excludes risks already covered in task ranges; contingency = pct × base", () => {
    const p = byId("p-onb");
    const est = estimateProject(p, cat);
    const expectedReserve = p.raid
      .filter((r) => r.type === "Risk" && r.status !== "Closed" && !r.coveredInTaskRange)
      .reduce((s, r) => s + (r.probability ?? 0) * (r.impactHours ?? 0), 0);
    expect(est.riskReserve.hours).toBeCloseTo(expectedReserve, 9);
    expect(est.riskReserve.excludedAsCovered.length).toBeGreaterThan(0);
    expect(est.contingency.hours).toBeCloseTo((p.estimate.managementContingencyPct / 100) * est.totals.expected, 9);
    expect(est.recommended).toBeCloseTo(est.totals.expected + est.riskReserve.hours + est.contingency.hours, 9);
  });
});

describe("Granular decomposition", () => {
  it("small form with 3 validations and submit exposes separate UI, rules, data write, failure, unit, QA and UAT tasks", () => {
    const p = byId("p-fac");
    const s = p.stories.find((x) => x.sourceId === "FR-101")!;
    const tasks = decomposeStory(s, p, cat, "CANVAS", "SHAREPOINT", "Simple");
    const ids = tasks.map((t) => t.catalogId);
    for (const id of ["CANVAS.screen", "CANVAS.field", "CANVAS.rule", "CANVAS.submit", "CANVAS.error", "CANVAS.unit", "QA.case", "QA.exec", "UAT.ac"]) expect(ids).toContain(id);
    expect(tasks.find((t) => t.catalogId === "CANVAS.rule")!.qty).toBe(3);
    expect(tasks.find((t) => t.catalogId === "QA.case")!.acIds).toEqual(["AC-1", "AC-2", "AC-3"]);
    expect(new Set(tasks.map((t) => t.key)).size).toBe(tasks.length);
  });
  it("Canvas vs Code Apps estimates differ and are not double counted", () => {
    const p = byId("p-ops");
    const [a, b] = compareUiTech(p, cat, "CANVAS", "CODEAPP");
    expect(a!.result.totals.expected).not.toBeCloseTo(b!.result.totals.expected, 0);
    expect(a!.result.counted.some((t) => t.technology === "CODEAPP")).toBe(false);
    expect(b!.result.counted.some((t) => t.technology === "CANVAS")).toBe(false);
    expect(b!.result.counted.some((t) => t.catalogId === "D.codeapp")).toBe(true);
  });
  it("suppresses shared integration setup duplicates across stories", () => {
    const est = estimateProject(byId("p-onb"), cat);
    const setups = est.tasks.filter((t) => t.catalogId === "INT.setup" && t.systemId === "sys-wd");
    expect(setups.length).toBe(2);
    expect(setups.filter((t) => !t.duplicateOf).length).toBe(1);
    expect(est.counted.filter((t) => t.catalogId === "INT.setup" && t.systemId === "sys-wd").length).toBe(1);
    const dup = suppressDuplicates([...setups.map((t) => ({ ...t, duplicateOf: undefined }))]);
    expect(dup.filter((t) => t.duplicateOf).length).toBe(1);
  });
  it("defect buffer is applied once", () => {
    const est = estimateProject(byId("p-onb"), cat);
    expect(est.counted.filter((t) => t.key === "sdlc:E.defects").length).toBe(1);
  });
  it("task overrides are honoured and audited by reason", () => {
    const p = byId("p-fac");
    const key = "fac-1:ui.screen";
    p.taskOverrides[key] = { omp: { o: 10, m: 10, p: 10 }, reason: "Complex layout", at: "2027-01-01" };
    const t = estimateProject(p, cat).tasks.find((x) => x.key === key)!;
    expect(t.overridden).toBe(true);
    expect(t.expected).toBe(10);
  });
  it("hypercare effort comes from staffing, not calendar × 40h", () => {
    const p = byId("p-onb");
    const est = estimateProject(p, cat);
    const hc = est.counted.filter((t) => t.phase === "HYPERCARE");
    const coverage = Object.values(p.hypercare.dailySupportHours).reduce((s, h) => s + (h ?? 0), 0) * p.hypercare.weeks * 5;
    const incidents = p.hypercare.expectedIncidentsPerWeek * p.hypercare.weeks * p.hypercare.hoursPerIncident;
    expect(totalsOf(hc).likely).toBeCloseTo(coverage + incidents, 6);
    expect(totalsOf(hc).likely).not.toBe(80 * Object.keys(p.hypercare.dailySupportHours).length);
  });
});

describe("Scheduling", () => {
  const sTask = (id: string, role: SchedTask["role"], hours: number, preds: string[] = []): SchedTask => ({
    id, name: id, phase: "BUILD", role, hours, preds: preds.map((p) => ({ id: p, lag: 0 })), kind: "task", maxAssignees: 1,
  });
  const dev = (id: string, h = 8, leave: { from: string; to: string }[] = []) => ({ id, name: id, role: "DEV" as const, hoursPerDay: h, leave, rate: 100 });

  it("detects dependency cycles and marks tasks unschedulable", () => {
    const r = schedule({ tasks: [sTask("a", "DEV", 8, ["c"]), sTask("b", "DEV", 8, ["a"]), sTask("c", "DEV", 8, ["b"]), sTask("d", "DEV", 8)], loe: [], startDate: "2027-01-15", holidays: [], resources: [dev("d1")] });
    expect(r.cycle.length).toBeGreaterThan(0);
    expect(r.tasks.a!.status).toBe("unschedulable");
    expect(r.tasks.d!.status).toBe("scheduled");
    expect(topoSort([{ id: "x", preds: [] }]).cyclic).toEqual([]);
  });
  it("reports missing roles / zero capacity instead of scheduling", () => {
    const r = schedule({ tasks: [sTask("a", "QA", 8), sTask("b", "DEV", 8, ["a"])], loe: [], startDate: "2027-01-15", holidays: [], resources: [dev("d1")] });
    expect(r.tasks.a!.status).toBe("unschedulable");
    expect(r.tasks.b!.reason).toMatch(/Blocked/);
    expect(r.issues.some((i) => /zero capacity/.test(i.message))).toBe(true);
    const z = schedule({ tasks: [sTask("a", "DEV", 8)], loe: [], startDate: "2027-01-15", holidays: [], resources: [dev("d1", 0)] });
    expect(z.tasks.a!.status).toBe("unschedulable");
  });
  it("skips weekends, holidays and leave", () => {
    // 2027-01-15 is a Friday; 18th is an illustrative holiday
    const r = schedule({ tasks: [sTask("a", "DEV", 16)], loe: [], startDate: "2027-01-15", holidays: ["2027-01-18"], resources: [dev("d1")] });
    expect(r.tasks.a!.start).toBe("2027-01-15");
    expect(r.tasks.a!.end).toBe("2027-01-19");
    const l = schedule({ tasks: [sTask("a", "DEV", 8)], loe: [], startDate: "2027-01-15", holidays: [], resources: [dev("d1", 8, [{ from: "2027-01-15", to: "2027-01-19" }])] });
    expect(l.tasks.a!.start).toBe("2027-01-20");
    for (const a of r.assignments) expect(isWeekend(a.date)).toBe(false);
  });
  it("runs independent work in parallel when capacity allows, serially when not", () => {
    const tasks = [sTask("a", "DEV", 40), sTask("b", "DEV", 40)];
    const two = schedule({ tasks, loe: [], startDate: "2027-01-04", holidays: [], resources: [dev("d1"), dev("d2")] });
    const one = schedule({ tasks, loe: [], startDate: "2027-01-04", holidays: [], resources: [dev("d1")] });
    expect(two.finish).toBe("2027-01-08");
    expect(one.finish).toBe("2027-01-15");
  });
  it("never over-allocates a resource on any day", () => {
    const p = byId("p-onb");
    const est = estimateProject(p, cat);
    const r = planProject(p, est, state.resources);
    for (const [rid, days] of Object.entries(r.used)) for (const [d, h] of Object.entries(days)) expect(h).toBeLessThanOrEqual((r.capacity[rid]?.[d] ?? 0) + 1e-6);
  });
  it("1,000-hour sample: calendar finish is driven by dependencies & capacity, not hours ÷ headcount", () => {
    const p = byId("p-1000");
    const est = estimateProject(p, cat);
    const r = planProject(p, est, state.resources);
    expect(r.unscheduledCount).toBe(0);
    expect(r.finish).not.toBeNull();
    const naiveWorkdays = Math.ceil(1000 / (p.plan.team.length * 8));
    expect(r.finishIdx!).toBeGreaterThan(naiveWorkdays);
    const shortfall = [...Object.values(r.tasks), ...Object.values(r.loe)].reduce((s, t) => s + (t.shortfall ?? 0), 0);
    expect(r.hours + shortfall).toBeCloseTo(1000, 0); // every base hour is either assigned or reported as shortfall
    // successors never start before predecessors finish
    const g = buildWbs(p, est);
    for (const t of g.tasks) {
      const ts = r.tasks[t.id]!;
      if (ts.status !== "scheduled" || t.kind === "milestone") continue;
      for (const pr of t.preds) {
        const ps = r.tasks[pr.id]!;
        if (ps.endIdx !== null && ts.startIdx !== null) expect(ts.startIdx).toBeGreaterThan(g.tasks.find((x) => x.id === pr.id)!.kind === "milestone" ? ps.endIdx - 1 : ps.endIdx - 0.5);
      }
    }
  });
  it("detects impossible deadlines via target variance", () => {
    const p = byId("p-1000");
    p.plan.targetDate = "2027-02-01";
    const r = planProject(p, estimateProject(p, cat), state.resources);
    expect(r.finish! > p.plan.targetDate).toBe(true);
  });
  it("shared resource pool: a resource is never double-booked across projects", () => {
    const projects = state.projects.map((p) => ({ project: p, est: estimateProject(p, cat) }));
    const out = planPortfolio(projects, state.resources);
    const total: Record<string, Record<string, number>> = {};
    for (const o of out) for (const [rid, days] of Object.entries(o.result.used)) for (const [d, h] of Object.entries(days)) ((total[rid] ??= {})[d] = (total[rid]![d] ?? 0) + h);
    for (const r of state.resources) for (const h of Object.values(total[r.id] ?? {})) expect(h).toBeLessThanOrEqual(r.hoursPerDay * (r.availabilityPct / 100) + 1e-6);
  });
  it("increasing team capacity does not delay the finish", () => {
    const p = byId("p-1000");
    const est = estimateProject(p, cat);
    const base = planProject(p, est, state.resources);
    const more = planProject(p, est, state.resources, { team: [...p.plan.team, { resourceId: "r-dev-c", allocationPct: 100 }] });
    expect(more.finishIdx!).toBeLessThanOrEqual(base.finishIdx!);
  });
});

describe("Cost", () => {
  it("labor = Σ role hours × rate; unknown prices stay TBC", () => {
    const p = byId("p-onb");
    const est = estimateProject(p, cat);
    const c = computeCost(p, est);
    const manual = (Object.keys(p.cost.roleRates) as (keyof typeof p.cost.roleRates)[]).filter((r) => r !== "BUSINESS").reduce((s, r) => s + est.byRole[r].expected * p.cost.roleRates[r], 0);
    expect(c.labor).toBeCloseTo(manual, 6);
    expect(c.tbc.length).toBeGreaterThan(0);
    expect(c.oneTime).toBeCloseTo(c.labor + c.reserveCost + c.contingencyCost, 6);
  });
});

describe("Calibration", () => {
  it("factor = Σ actual / Σ estimate per category; ignores invalid rows", () => {
    const f = calibrationFactors([
      { id: "1", category: "UI", estimatedHours: 10, actualHours: 12, projectLabel: "x" },
      { id: "2", category: "UI", estimatedHours: 10, actualHours: 14, projectLabel: "x" },
      { id: "3", category: "UI", estimatedHours: 0, actualHours: 5, projectLabel: "x" },
    ]);
    expect(f).toEqual([{ category: "UI", samples: 2, factor: 1.3 }]);
  });
});

describe("Parsing & import", () => {
  it("parses Given/When/Then and free-text acceptance criteria", () => {
    const acs = parseAcceptanceText("AC-1: Given a form When I submit Then it saves\nGiven x\nWhen y\nThen z\n- Free text criterion");
    expect(acs.length).toBe(3);
    expect(acs[0]!.format).toBe("GWT");
    expect(acs[1]!.then).toBe("z");
    expect(acs[2]!.format).toBe("FREE");
  });
  it("parses pasted ADO-style text with hierarchy and flags ambiguity", () => {
    const p = byId("p-onb");
    const d = parseRequirementsText("Epic 100: Onboarding\nFeature 110: Intake\nUser Story 111: Submit hire form\nAs HR I want to submit a form so that it is tracked.\nFields: name, start date, manager\nAcceptance Criteria:\nGiven the form When I submit Then it validates required fields\nUser Story 112: Report etc.", p);
    expect(d.map((x) => x.type)).toEqual(["Epic", "Feature", "Story", "Story"]);
    expect(d[2]!.parentSourceId).toBe("110");
    expect(d[2]!.features.fields).toBe(3);
    expect(d[3]!.ambiguities.length).toBeGreaterThan(0);
    expect(detectAmbiguities("x", "", []).some((a) => a.severity === "High")).toBe(true);
  });
  it("imports CSV with mapping, rejects invalid rows, deduplicates and preserves IDs", () => {
    const p = byId("p-fac");
    const csv = 'ID,Work Item Type,Title,Acceptance Criteria\n9001,User Story,"New, quoted title","AC-1: Given a When b Then c"\n9002,User Story,,x\n9001,User Story,Dup id,\nFR-101,User Story,Existing id,\n9003,Bug?,Weird,';
    const rows = parseCSV(csv);
    const mapping = guessMapping(rows[0]!);
    const res = mapImportRows(rows.slice(1), mapping, p);
    expect(res[0]!.status).toBe("ok");
    expect(res[0]!.draft!.sourceId).toBe("9001");
    expect(res[0]!.draft!.title).toBe("New, quoted title");
    expect(res[1]!.status).toBe("invalid");
    expect(res[2]!.status).toBe("duplicate");
    expect(res[3]!.status).toBe("duplicate");
    expect(res[4]!.status).toBe("invalid");
  });
  it("converts ADO-like JSON exports", () => {
    const { rows } = jsonToRows({ value: [{ id: 5, fields: { "System.Title": "T", "System.WorkItemType": "User Story", "Microsoft.VSTS.Common.AcceptanceCriteria": "<div>Given a</div><div>When b</div><div>Then c</div>" } }] });
    expect(rows[0]![0]).toBe("5");
    expect(rows[0]![2]).toBe("T");
  });
});

describe("Export safety", () => {
  it("escapes quotes/commas/newlines and neutralises spreadsheet formulas", () => {
    expect(escapeCell('a,"b"')).toBe('"a,""b"""');
    expect(escapeCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(escapeCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCell(-5)).toBe("-5");
    const csv = toCSV(["h"], [["line1\nline2"]]);
    expect(parseCSV(csv)).toEqual([["h"], ["line1\nline2"]]);
  });
});
