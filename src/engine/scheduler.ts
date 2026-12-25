import type { GateId, ISODate, Phase, Role } from "@/domain/types";
import { addDays, isWeekend } from "@/lib/dates";

/**
 * Deterministic resource-levelled scheduler.
 *  1. validate graph (missing predecessors, cycles via Kahn's algorithm, roles without capacity)
 *  2. CPM on nominal durations → dependency longest path BEFORE resource levelling (labelled as such)
 *  3. serial day-by-day schedule generation: tasks start only when predecessors are finished
 *     and a resource of the required role has remaining capacity that day. Priority = least
 *     slack (CPM late start), then id. No hidden over-allocation: shortfalls are reported.
 *  4. level-of-effort (PM / oversight) spread across the scheduled span of their phase.
 */

export type SchedKind = "task" | "milestone" | "external" | "window";

export interface SchedPred {
  id: string;
  lag: number; // workdays
}

export interface SchedTask {
  id: string;
  name: string;
  phase: Phase | "GATE" | "EXTERNAL";
  role?: Role;
  hours: number;
  preds: SchedPred[];
  kind: SchedKind;
  durationDays?: number; // external lead time / window length (workdays)
  maxAssignees: number;
  storyId?: string;
  gate?: GateId;
  owner?: string;
}

export interface LoeTask {
  id: string;
  name: string;
  role: Role;
  hours: number;
  phase: Phase; // spread over the scheduled span of this phase
}

export interface CapacityResource {
  id: string;
  name: string;
  role: Role;
  hoursPerDay: number; // effective for this project (availability × allocation)
  totalHoursPerDay?: number; // resource's total daily availability across all projects (shared pool)
  leave: { from: ISODate; to: ISODate }[];
  rate: number;
}

export interface SchedulerInput {
  tasks: SchedTask[];
  loe: LoeTask[];
  startDate: ISODate;
  holidays: ISODate[];
  resources: CapacityResource[];
  booked?: Booked; // capacity already consumed (shared pool, higher-priority projects)
  maxWorkdays?: number;
}

/** resourceId → date → hours */
export type Booked = Record<string, Record<ISODate, number>>;

export interface Assignment {
  date: ISODate;
  taskId: string;
  resourceId: string;
  hours: number;
}

export interface TaskSchedule {
  id: string;
  start: ISODate | null;
  end: ISODate | null;
  startIdx: number | null;
  endIdx: number | null;
  assignedHours: number;
  resources: string[];
  status: "scheduled" | "unschedulable";
  reason?: string;
  shortfall?: number;
  es?: number;
  ef?: number;
  ls?: number;
  lf?: number;
  float?: number;
  critical?: boolean;
}

export interface Issue {
  severity: "error" | "warning" | "info";
  message: string;
  taskId?: string;
}

export interface ScheduleResult {
  tasks: Record<string, TaskSchedule>;
  loe: Record<string, TaskSchedule>;
  assignments: Assignment[];
  workdays: ISODate[]; // index → date
  finish: ISODate | null;
  finishIdx: number | null;
  issues: Issue[];
  cycle: string[];
  cpmLength: number; // workdays, dependency longest path before levelling
  criticalPath: string[];
  capacity: Record<string, Record<ISODate, number>>; // available per resource per day (after booked)
  used: Booked; // hours used by this schedule
  cost: number;
  hours: number;
  peakUtilization: number;
  unscheduledCount: number;
}

const EPS = 1e-6;

/** Kahn topological order; nodes not emitted are part of (or downstream of) a cycle. */
export function topoSort(tasks: Pick<SchedTask, "id" | "preds">[]): { order: string[]; cyclic: string[] } {
  const ids = new Set(tasks.map((t) => t.id));
  const indeg = new Map<string, number>();
  const succ = new Map<string, string[]>();
  for (const t of tasks) {
    indeg.set(t.id, 0);
    succ.set(t.id, []);
  }
  for (const t of tasks)
    for (const p of t.preds) {
      if (!ids.has(p.id)) continue;
      indeg.set(t.id, (indeg.get(t.id) ?? 0) + 1);
      succ.get(p.id)!.push(t.id);
    }
  const queue = [...tasks.filter((t) => indeg.get(t.id) === 0).map((t) => t.id)].sort();
  const order: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const s of succ.get(id) ?? []) {
      const d = (indeg.get(s) ?? 0) - 1;
      indeg.set(s, d);
      if (d === 0) queue.push(s);
    }
  }
  const emitted = new Set(order);
  return { order, cyclic: tasks.map((t) => t.id).filter((id) => !emitted.has(id)) };
}

/** Find an actual cycle path among cyclic nodes, for a readable error. */
export function findCycle(tasks: Pick<SchedTask, "id" | "preds">[]): string[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  let found: string[] = [];
  const visit = (id: string): boolean => {
    state.set(id, 1);
    stack.push(id);
    for (const p of byId.get(id)?.preds ?? []) {
      if (!byId.has(p.id)) continue;
      const s = state.get(p.id) ?? 0;
      if (s === 1) {
        found = [...stack.slice(stack.indexOf(p.id)), p.id];
        return true;
      }
      if (s === 0 && visit(p.id)) return true;
    }
    stack.pop();
    state.set(id, 2);
    return false;
  };
  for (const t of tasks) if ((state.get(t.id) ?? 0) === 0 && visit(t.id)) break;
  return found.reverse();
}

export function buildWorkdays(start: ISODate, holidays: ISODate[], count: number): ISODate[] {
  const hol = new Set(holidays);
  const out: ISODate[] = [];
  let d = start;
  let guard = 0;
  while (out.length < count && guard < count * 3 + 30) {
    if (!isWeekend(d) && !hol.has(d)) out.push(d);
    d = addDays(d, 1);
    guard++;
  }
  return out;
}

export function schedule(input: SchedulerInput): ScheduleResult {
  const maxWorkdays = input.maxWorkdays ?? 1300;
  const issues: Issue[] = [];
  const tasks = input.tasks;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const result: Record<string, TaskSchedule> = {};
  for (const t of tasks)
    result[t.id] = { id: t.id, start: null, end: null, startIdx: null, endIdx: null, assignedHours: 0, resources: [], status: "scheduled" };

  // ---- 1. validation
  for (const t of tasks) {
    for (const p of t.preds)
      if (!byId.has(p.id)) issues.push({ severity: "warning", message: `"${t.name}" references missing predecessor ${p.id}; link ignored.`, taskId: t.id });
    if (t.kind === "task" && !(t.hours >= 0)) issues.push({ severity: "error", message: `"${t.name}" has invalid hours.`, taskId: t.id });
  }
  const validPreds = (t: SchedTask): SchedPred[] => t.preds.filter((p) => byId.has(p.id));
  const graph = tasks.map((t) => ({ id: t.id, preds: validPreds(t) }));
  const { order, cyclic } = topoSort(graph);
  const cycle = cyclic.length ? findCycle(graph.filter((g) => cyclic.includes(g.id))) : [];
  const blocked = new Map<string, string>();
  if (cyclic.length) {
    issues.push({ severity: "error", message: `Dependency cycle detected: ${cycle.map((c) => byId.get(c)?.name ?? c).join(" → ") || cyclic.join(", ")}.` });
    for (const id of cyclic) blocked.set(id, "Part of, or downstream of, a dependency cycle.");
  }

  const roleCap = new Map<Role, number>();
  for (const r of input.resources) roleCap.set(r.role, (roleCap.get(r.role) ?? 0) + Math.max(0, r.hoursPerDay));
  const roleCount = new Map<Role, number>();
  for (const r of input.resources) if (r.hoursPerDay > 0) roleCount.set(r.role, (roleCount.get(r.role) ?? 0) + 1);

  for (const id of order) {
    const t = byId.get(id)!;
    if ((t.kind === "task" || t.kind === "window") && t.hours > EPS && t.role && !(roleCap.get(t.role)! > 0)) {
      blocked.set(id, `No capacity for role ${t.role} (add a resource or allocation).`);
      continue;
    }
    const bad = validPreds(t).find((p) => blocked.has(p.id));
    if (bad) blocked.set(id, `Blocked by unschedulable predecessor "${byId.get(bad.id)?.name ?? bad.id}".`);
  }
  const missingRoles = [...new Set(tasks.filter((t) => t.role && t.hours > EPS && !(roleCap.get(t.role)! > 0)).map((t) => t.role!))];
  for (const r of missingRoles) issues.push({ severity: "error", message: `Role ${r} has work but zero capacity in the team.` });

  // ---- 2. CPM on nominal durations (before resource levelling)
  const nominal = (t: SchedTask): number => {
    if (t.kind === "milestone") return 0;
    if (t.kind === "external" || t.kind === "window") return Math.max(0, t.durationDays ?? 0);
    const role = t.role;
    const n = role ? Math.max(1, Math.min(t.maxAssignees, roleCount.get(role) ?? 1)) : 1;
    const per = role ? (roleCap.get(role) ?? 0) / Math.max(1, roleCount.get(role) ?? 1) : 8;
    return per > 0 ? t.hours / (n * per) : 0;
  };
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const id of order) {
    const t = byId.get(id)!;
    let start = 0;
    for (const p of validPreds(t)) start = Math.max(start, (ef.get(p.id) ?? 0) + p.lag);
    es.set(id, start);
    ef.set(id, start + nominal(t));
  }
  const cpmLength = Math.max(0, ...order.map((id) => ef.get(id) ?? 0));
  const succs = new Map<string, { id: string; lag: number }[]>();
  for (const id of order) succs.set(id, []);
  for (const id of order) for (const p of validPreds(byId.get(id)!)) succs.get(p.id)?.push({ id, lag: p.lag });
  const lf = new Map<string, number>();
  const ls = new Map<string, number>();
  for (const id of [...order].reverse()) {
    const ss = succs.get(id) ?? [];
    const finish = ss.length ? Math.min(...ss.map((s) => (ls.get(s.id) ?? cpmLength) - s.lag)) : cpmLength;
    lf.set(id, finish);
    ls.set(id, finish - nominal(byId.get(id)!));
  }
  const criticalPath: string[] = [];
  for (const id of order) {
    const fl = (ls.get(id) ?? 0) - (es.get(id) ?? 0);
    const r = result[id]!;
    r.es = es.get(id);
    r.ef = ef.get(id);
    r.ls = ls.get(id);
    r.lf = lf.get(id);
    r.float = Math.max(0, fl);
    r.critical = fl < 0.01;
    if (r.critical) criticalPath.push(id);
  }

  // ---- 3. resource-levelled day-by-day simulation
  const workdays = buildWorkdays(input.startDate, input.holidays, maxWorkdays);
  const capacity: Record<string, Record<ISODate, number>> = {};
  const used: Booked = {};
  const onLeave = (r: CapacityResource, d: ISODate): boolean => r.leave.some((l) => d >= l.from && d <= l.to);
  const avail = (r: CapacityResource, d: ISODate): number => {
    const cap = capacity[r.id] ??= {};
    if (cap[d] === undefined) {
      const booked = input.booked?.[r.id]?.[d] ?? 0;
      const total = r.totalHoursPerDay ?? r.hoursPerDay;
      cap[d] = onLeave(r, d) ? 0 : Math.max(0, Math.min(r.hoursPerDay, total - booked));
    }
    return cap[d]! - (used[r.id]?.[d] ?? 0);
  };
  const use = (r: CapacityResource, d: ISODate, h: number): void => {
    const u = (used[r.id] ??= {});
    u[d] = (u[d] ?? 0) + h;
  };
  const assignments: Assignment[] = [];
  const resByRole = new Map<Role, CapacityResource[]>();
  for (const r of input.resources) {
    if (!resByRole.has(r.role)) resByRole.set(r.role, []);
    resByRole.get(r.role)!.push(r);
  }

  const remaining = new Map<string, number>();
  const finishIdx = new Map<string, number>();
  const startIdx = new Map<string, number>();
  for (const t of tasks) remaining.set(t.id, t.hours);
  const active = tasks.filter((t) => !blocked.has(t.id));
  const priority = (t: SchedTask): [number, number, string] => [ls.get(t.id) ?? 0, es.get(t.id) ?? 0, t.id];
  active.sort((a, b) => {
    const pa = priority(a);
    const pb = priority(b);
    return pa[0] - pb[0] || pa[1] - pb[1] || pa[2].localeCompare(pb[2]);
  });

  const earliest = (t: SchedTask): number | null => {
    let s = 0;
    for (const p of validPreds(t)) {
      const f = finishIdx.get(p.id);
      if (f === undefined) return null;
      const pt = byId.get(p.id)!;
      // a milestone does not consume a day; successors may start the day after its last predecessor
      s = Math.max(s, f + 1 + p.lag + (pt.kind === "milestone" ? 0 : 0));
    }
    return s;
  };

  let pending = active.length;
  let day = 0;
  const windowShortfall = new Map<string, number>();
  while (pending > 0 && day < workdays.length) {
    const d = workdays[day]!;
    // resolve milestones/externals/windows that can start (repeat to cascade zero-duration chains)
    let changed = true;
    while (changed) {
      changed = false;
      for (const t of active) {
        if (finishIdx.has(t.id) || startIdx.has(t.id)) continue;
        if (t.kind === "task") continue;
        const e = earliest(t);
        if (e === null || e > day) {
          // milestones with all preds done resolve at max(pred finish) even if that is before today
          if (t.kind === "milestone" && e !== null) {
            finishIdx.set(t.id, e - 1);
            startIdx.set(t.id, e - 1);
            pending--;
            changed = true;
          }
          continue;
        }
        if (t.kind === "milestone") {
          finishIdx.set(t.id, e - 1);
          startIdx.set(t.id, e - 1);
          pending--;
          changed = true;
        } else {
          const dur = Math.max(1, Math.round(t.durationDays ?? 1));
          startIdx.set(t.id, day);
          if (t.kind === "external") {
            finishIdx.set(t.id, day + dur - 1);
            pending--;
            changed = true;
          }
        }
      }
    }

    // windows (time-boxed support): consume their daily share first
    for (const t of active) {
      if (t.kind !== "window" || finishIdx.has(t.id) || !startIdx.has(t.id)) continue;
      const s = startIdx.get(t.id)!;
      const dur = Math.max(1, Math.round(t.durationDays ?? 1));
      if (day < s) continue;
      const share = t.hours / dur;
      let need = share;
      for (const r of resByRole.get(t.role!) ?? []) {
        if (need <= EPS) break;
        const a = avail(r, d);
        if (a <= EPS) continue;
        const h = Math.min(a, need);
        use(r, d, h);
        assignments.push({ date: d, taskId: t.id, resourceId: r.id, hours: h });
        need -= h;
        remaining.set(t.id, (remaining.get(t.id) ?? 0) - h);
      }
      if (need > EPS) windowShortfall.set(t.id, (windowShortfall.get(t.id) ?? 0) + need);
      if (day >= s + dur - 1) {
        finishIdx.set(t.id, day);
        pending--;
      }
    }

    // regular tasks
    for (const t of active) {
      if (t.kind !== "task" || finishIdx.has(t.id)) continue;
      const e = earliest(t);
      if (e === null || e > day) continue;
      let rem = remaining.get(t.id) ?? 0;
      if (rem <= EPS) {
        startIdx.set(t.id, startIdx.get(t.id) ?? day);
        finishIdx.set(t.id, Math.max(day - 1, startIdx.get(t.id)! - 1, e - 1));
        pending--;
        continue;
      }
      const pool = (resByRole.get(t.role!) ?? []).filter((r) => avail(r, d) > EPS);
      pool.sort((a, b) => avail(b, d) - avail(a, d) || a.id.localeCompare(b.id));
      const take = pool.slice(0, Math.max(1, t.maxAssignees));
      for (const r of take) {
        if (rem <= EPS) break;
        const h = Math.min(avail(r, d), rem);
        if (h <= EPS) continue;
        use(r, d, h);
        assignments.push({ date: d, taskId: t.id, resourceId: r.id, hours: h });
        rem -= h;
        if (!startIdx.has(t.id)) startIdx.set(t.id, day);
      }
      remaining.set(t.id, rem);
      if (rem <= EPS && startIdx.has(t.id)) {
        finishIdx.set(t.id, day);
        pending--;
      }
    }
    day++;
  }

  // ---- collect task results
  for (const t of tasks) {
    const r = result[t.id]!;
    if (blocked.has(t.id)) {
      r.status = "unschedulable";
      r.reason = blocked.get(t.id);
      continue;
    }
    const f = finishIdx.get(t.id);
    const s = startIdx.get(t.id);
    if (f === undefined) {
      r.status = "unschedulable";
      r.reason = `Not finished within the ${maxWorkdays}-workday planning horizon (capacity too low or waiting on predecessors).`;
      continue;
    }
    const si = Math.max(0, s ?? f);
    const fi = Math.max(si, f);
    r.startIdx = t.kind === "milestone" ? Math.max(0, f) : si;
    r.endIdx = t.kind === "milestone" ? Math.max(0, f) : fi;
    r.start = workdays[r.startIdx] ?? null;
    r.end = workdays[r.endIdx] ?? null;
    r.assignedHours = t.hours - (remaining.get(t.id) ?? 0);
    const sf = windowShortfall.get(t.id);
    if (sf && sf > 0.05) {
      r.shortfall = sf;
      issues.push({ severity: "warning", message: `"${t.name}" is short of ${sf.toFixed(1)} h of ${t.role} capacity within its window.`, taskId: t.id });
    }
  }
  for (const a of assignments) {
    const r = result[a.taskId]!;
    if (!r.resources.includes(a.resourceId)) r.resources.push(a.resourceId);
  }

  // ---- 4. level of effort spread across phase span
  const loeResult: Record<string, TaskSchedule> = {};
  for (const l of input.loe) {
    const phaseTasks = tasks.filter((t) => t.phase === l.phase && result[t.id]?.status === "scheduled" && result[t.id]!.startIdx !== null);
    const r: TaskSchedule = { id: l.id, start: null, end: null, startIdx: null, endIdx: null, assignedHours: 0, resources: [], status: "scheduled" };
    loeResult[l.id] = r;
    if (!phaseTasks.length) {
      r.status = "unschedulable";
      r.reason = `Phase ${l.phase} has no scheduled tasks.`;
      continue;
    }
    if (!(roleCap.get(l.role)! > 0)) {
      r.status = "unschedulable";
      r.reason = `No capacity for role ${l.role}.`;
      issues.push({ severity: "error", message: `${l.name}: no ${l.role} capacity.`, taskId: l.id });
      continue;
    }
    const s = Math.min(...phaseTasks.map((t) => result[t.id]!.startIdx!));
    const e = Math.max(...phaseTasks.map((t) => result[t.id]!.endIdx!));
    const span = e - s + 1;
    const share = l.hours / span;
    let shortfall = 0;
    for (let i = s; i <= e; i++) {
      const d = workdays[i]!;
      let need = share;
      for (const res of resByRole.get(l.role) ?? []) {
        if (need <= EPS) break;
        const a = avail(res, d);
        if (a <= EPS) continue;
        const h = Math.min(a, need);
        use(res, d, h);
        assignments.push({ date: d, taskId: l.id, resourceId: res.id, hours: h });
        if (!r.resources.includes(res.id)) r.resources.push(res.id);
        need -= h;
        r.assignedHours += h;
      }
      shortfall += Math.max(0, need);
    }
    r.startIdx = s;
    r.endIdx = e;
    r.start = workdays[s] ?? null;
    r.end = workdays[e] ?? null;
    if (shortfall > 0.05) {
      r.shortfall = shortfall;
      issues.push({ severity: "warning", message: `${l.name}: ${shortfall.toFixed(1)} h exceed ${l.role} capacity in the phase window (over-allocation, not hidden).`, taskId: l.id });
    }
  }

  // ---- metrics
  const allEnd = [
    ...Object.values(result).filter((r) => r.status === "scheduled" && r.endIdx !== null).map((r) => r.endIdx!),
    ...Object.values(loeResult).filter((r) => r.status === "scheduled" && r.endIdx !== null).map((r) => r.endIdx!),
  ];
  const finishI = allEnd.length ? Math.max(...allEnd) : null;
  const rateOf = new Map(input.resources.map((r) => [r.id, r.rate]));
  let cost = 0;
  let hours = 0;
  for (const a of assignments) {
    cost += a.hours * (rateOf.get(a.resourceId) ?? 0);
    hours += a.hours;
  }
  // peak weekly utilisation
  let peak = 0;
  const weekly = new Map<string, { used: number; cap: number }>();
  for (const r of input.resources) {
    for (let i = 0; i <= (finishI ?? -1); i++) {
      const d = workdays[i]!;
      const wk = `${r.id}|${Math.floor(i / 5)}`;
      const cur = weekly.get(wk) ?? { used: 0, cap: 0 };
      avail(r, d); // ensure capacity cached
      cur.cap += capacity[r.id]?.[d] ?? 0;
      cur.used += used[r.id]?.[d] ?? 0;
      weekly.set(wk, cur);
    }
  }
  for (const v of weekly.values()) if (v.cap > 0) peak = Math.max(peak, v.used / v.cap);
  const unscheduledCount =
    Object.values(result).filter((r) => r.status === "unschedulable").length + Object.values(loeResult).filter((r) => r.status === "unschedulable").length;
  if (unscheduledCount) issues.unshift({ severity: "error", message: `${unscheduledCount} item(s) could not be scheduled — see reasons in the task list.` });

  return {
    tasks: result,
    loe: loeResult,
    assignments,
    workdays,
    finish: finishI !== null ? workdays[finishI] ?? null : null,
    finishIdx: finishI,
    issues,
    cycle,
    cpmLength,
    criticalPath,
    capacity,
    used,
    cost,
    hours,
    peakUtilization: peak,
    unscheduledCount,
  };
}

/** Merge a schedule's usage into a shared booking map (for multi-project resource pools). */
export function addBooking(booked: Booked, used: Booked): Booked {
  const out: Booked = structuredClone(booked);
  for (const [rid, days] of Object.entries(used)) {
    const target = (out[rid] ??= {});
    for (const [d, h] of Object.entries(days)) target[d] = (target[d] ?? 0) + h;
  }
  return out;
}
