import type { ISODate } from "@/domain/types";

/** All date maths is done in UTC on YYYY-MM-DD strings to avoid timezone drift. */
export function parseISO(d: ISODate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, day ?? 1));
}

export function toISO(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function isValidISO(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  return toISO(parseISO(d)) === d;
}

export function addDays(d: ISODate, n: number): ISODate {
  const dt = parseISO(d);
  dt.setUTCDate(dt.getUTCDate() + n);
  return toISO(dt);
}

export function dayOfWeek(d: ISODate): number {
  return parseISO(d).getUTCDay();
}

export function isWeekend(d: ISODate): boolean {
  const w = dayOfWeek(d);
  return w === 0 || w === 6;
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86_400_000);
}

export function inRange(d: ISODate, from: ISODate, to: ISODate): boolean {
  return d >= from && d <= to;
}

/** Monday of the ISO week containing d. */
export function weekStart(d: ISODate): ISODate {
  const w = dayOfWeek(d);
  const offset = w === 0 ? -6 : 1 - w;
  return addDays(d, offset);
}

export function fmtDate(d: ISODate | null | undefined): string {
  if (!d) return "—";
  return parseISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function fmtShort(d: ISODate): string {
  return parseISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function todayISO(): ISODate {
  return toISO(new Date());
}
