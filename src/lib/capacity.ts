import type { ISODate, Resource } from "@/domain/types";
import type { Booked } from "@/engine/scheduler";
import { addDays, isWeekend, weekStart } from "./dates";

/** Total (all-project) daily capacity for a resource, respecting weekends, holidays and leave. */
export function dailyCapacity(r: Resource, d: ISODate, holidays: Set<string>): number {
  if (isWeekend(d) || holidays.has(d)) return 0;
  if (r.leave.some((l) => d >= l.from && d <= l.to)) return 0;
  return r.hoursPerDay * (r.availabilityPct / 100);
}

export function weeksBetween(from: ISODate, to: ISODate, max = 80): ISODate[] {
  const out: ISODate[] = [];
  let w = weekStart(from);
  while (w <= to && out.length < max) {
    out.push(w);
    w = addDays(w, 7);
  }
  return out;
}

export function weekSum(map: Record<ISODate, number> | undefined, week: ISODate): number {
  if (!map) return 0;
  let s = 0;
  for (let i = 0; i < 7; i++) s += map[addDays(week, i)] ?? 0;
  return s;
}

export function mergeUsed(list: Booked[]): Booked {
  const out: Booked = {};
  for (const b of list) for (const [rid, days] of Object.entries(b)) {
    const t = (out[rid] ??= {});
    for (const [d, h] of Object.entries(days)) t[d] = (t[d] ?? 0) + h;
  }
  return out;
}
