import type { Project, Resource } from "@/domain/types";
import { PHASE_LABEL, ROLE_LABEL } from "@/domain/types";
import type { EstimateResult } from "@/engine/estimation";
import type { ScheduleResult } from "@/engine/scheduler";
import type { CostResult } from "@/engine/cost";
import { buildWbs, GATES } from "@/engine/wbs";
import { toCSV } from "./csv";
import { weekStart } from "./dates";
import { round1, round2 } from "./utils";

/** Pure CSV builders. Every cell goes through escapeCell (quotes + formula-injection guard). */

export function estimateSummaryCSV(p: Project, est: EstimateResult, cost: CostResult | undefined, sched: ScheduleResult | undefined): string {
  const rows: (string | number)[][] = [
    ["Project", p.name],
    ["Code", p.code],
    ["Status", p.status],
    ["Primary UI", est.arch.primaryUi],
    ["Primary data", est.arch.primaryData],
    ["Complexity tier", est.tier],
    ["Low (sum O) h", round1(est.totals.low)],
    ["Likely (sum M) h", round1(est.totals.likely)],
    ["Base expected (sum PERT) h", round1(est.totals.expected)],
    ["High (sum P) h", round1(est.totals.high)],
    ["Risk reserve h", round1(est.riskReserve.hours)],
    [`Management contingency (${est.contingency.pct}%) h`, round1(est.contingency.hours)],
    ["Recommended h", round1(est.recommended)],
    ["Confidence", `${est.confidence.level} (${est.confidence.score})`],
    ["Labour cost (base)", cost ? round2(cost.labor) : ""],
    ["Currency", cost?.currency ?? ""],
    ["Earliest finish", sched?.finish ?? "not schedulable"],
    ["Target date", p.plan.targetDate || ""],
    ["Note", "Illustrative prototype estimate - synthetic data, not a quote"],
  ];
  const roleRows = Object.entries(est.byRole).filter(([, t]) => t.expected > 0).map(([r, t]) => [`Role: ${ROLE_LABEL[r as keyof typeof ROLE_LABEL]}`, round1(t.expected)]);
  const phaseRows = Object.entries(est.byPhase).filter(([, t]) => t.expected > 0).map(([ph, t]) => [`Phase: ${PHASE_LABEL[ph as keyof typeof PHASE_LABEL]}`, round1(t.expected)]);
  return toCSV(["Item", "Value"], [...rows, ...roleRows, ...phaseRows]);
}

export function wbsCSV(est: EstimateResult, sched?: ScheduleResult): string {
  return toCSV(
    ["Key", "Task", "Phase", "Role", "Technology", "Story", "Complexity", "Qty", "O", "M", "P", "PERT", "Overridden", "Override reason", "Status", "Start", "End", "Rationale"],
    est.tasks.map((t) => {
      const s = sched?.tasks[t.key] ?? sched?.loe[t.key];
      return [t.key, t.name, PHASE_LABEL[t.phase], ROLE_LABEL[t.role], t.technology, t.storySourceId ?? "", t.complexity, t.qty, round1(t.omp.o), round1(t.omp.m), round1(t.omp.p), round1(t.expected), t.overridden ? "yes" : "", t.overrideReason ?? "", t.duplicateOf ? `duplicate of ${t.duplicateOf}` : t.excluded ? "excluded" : "counted", s?.start ?? "", s?.end ?? "", t.rationale];
    }),
  );
}

export function resourcePlanCSV(sched: ScheduleResult, pool: Resource[]): string {
  const agg = new Map<string, number>();
  for (const a of sched.assignments) {
    const k = `${a.resourceId}|${weekStart(a.date)}`;
    agg.set(k, (agg.get(k) ?? 0) + a.hours);
  }
  const rows = [...agg.entries()].map(([k, h]) => {
    const [rid, w] = k.split("|") as [string, string];
    const r = pool.find((x) => x.id === rid);
    return [r?.name ?? rid, r ? ROLE_LABEL[r.role] : "", w, round2(h)];
  });
  rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[2]).localeCompare(String(b[2])));
  return toCSV(["Resource", "Role", "Week starting", "Hours"], rows);
}

export function calendarCSV(p: Project, est: EstimateResult, sched: ScheduleResult): string {
  const g = buildWbs(p, est);
  const rows = g.tasks.map((t) => {
    const s = sched.tasks[t.id];
    return [t.kind === "milestone" ? "Gate" : t.kind === "external" ? "External" : "Task", t.name, t.phase, t.role ? ROLE_LABEL[t.role] : t.owner ?? "", round1(t.hours), s?.start ?? "", s?.end ?? "", s?.critical ? "yes" : "", s?.status ?? "", s?.reason ?? ""];
  });
  for (const h of p.plan.holidays) rows.push(["Holiday", h.label, "", "", 0, h.date, h.date, "", "", ""]);
  return toCSV(["Type", "Name", "Phase", "Role/owner", "Hours", "Start", "End", "Critical", "Status", "Reason"], rows);
}

export function raidCSV(p: Project): string {
  return toCSV(
    ["Type", "Title", "Description", "Owner", "Due", "Status", "Priority", "Probability", "Impact h", "Covered in ranges", "Blocker", "External team", "Lead time (wd)", "Gate", "Impact"],
    p.raid.map((r) => [r.type, r.title, r.description, r.owner, r.dueDate, r.status, r.priority, r.probability ?? "", r.impactHours ?? "", r.coveredInTaskRange ? "yes" : "", r.blocker ? "yes" : "", r.externalTeam ?? "", r.leadTimeDays ?? "", r.blocksGate ?? r.raisedAtGate ?? "", r.impact ?? ""]),
  );
}

export function deliverablesCSV(p: Project, est: EstimateResult): string {
  const hours = new Map(est.counted.map((t) => [t.key, t.expected]));
  return toCSV(
    ["Deliverable", "Phase", "Owner", "Applicable", "Hours (from tasks)", "Status", "Dependencies", "Acceptance"],
    p.deliverables.map((d) => [d.name, PHASE_LABEL[d.phase], ROLE_LABEL[d.owner], d.applicable ? "yes" : "no", round1(d.taskKeys.reduce((s, k) => s + (hours.get(k) ?? 0), 0)), d.status, d.dependencies, d.acceptance]),
  );
}

export function traceabilityCSV(p: Project, est: EstimateResult): string {
  const rows: (string | number)[][] = [];
  for (const s of p.stories) {
    const tasks = est.counted.filter((t) => t.storyId === s.id);
    if (!s.acceptanceCriteria.length) rows.push([s.sourceId, s.title, "", "(no acceptance criteria)", tasks.length, round1(tasks.reduce((a, t) => a + t.expected, 0)), ""]);
    for (const ac of s.acceptanceCriteria) {
      const linked = tasks.filter((t) => t.acIds.includes(ac.id));
      rows.push([s.sourceId, s.title, ac.sourceId, ac.text, linked.length, round1(linked.reduce((a, t) => a + t.expected, 0)), linked.map((t) => t.key).join("; ")]);
    }
  }
  return toCSV(["Story", "Title", "AC", "Acceptance criterion", "Tasks", "Hours", "Task keys"], rows);
}

export function gateList(sched: ScheduleResult): { id: string; name: string; date: string | null }[] {
  return GATES.map((g) => ({ id: g.id, name: g.name, date: sched.tasks[g.id]?.start ?? null }));
}
