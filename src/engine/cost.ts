import type { LicenseLine, Project, Role } from "@/domain/types";
import { ROLES } from "@/domain/types";
import type { EstimateResult } from "./estimation";

/**
 * Cost model. All rates and license prices are MANUAL INPUTS (demo values are illustrative).
 * Unknown prices stay "TBC" with a verification owner — never silently zero.
 */

export interface RoleCost {
  role: Role;
  hours: number;
  rate: number;
  cost: number;
}

export interface UsageResult {
  dailyRequests: number;
  peakDailyRequests: number;
  monthlyRequests: number;
  entitlementDaily: number | null;
  headroomPct: number | null;
  status: "Within entered entitlement" | "Exceeds entered entitlement" | "TBC — entitlement not entered";
  storageStatus: "OK" | "Short" | "TBC";
}

export interface CostResult {
  currency: string;
  roleCosts: RoleCost[];
  laborHours: number;
  labor: number; // Σ role hours × rate (expected / base)
  blendedRate: number;
  reserveCost: number;
  contingencyCost: number;
  oneTime: number;
  monthly: { covered: number; incremental: number; thirdParty: number; support: number; total: number };
  tbc: LicenseLine[];
  unknownStatus: LicenseLine[];
  annualRecurring: number;
  tco: number;
  tcoYears: number;
  usage: UsageResult;
}

export function computeUsage(p: Project): UsageResult {
  const u = p.cost.usage;
  const daily = u.users * u.transactionsPerUserPerDay * u.requestsPerTransaction + u.scheduledRunsPerDay * u.requestsPerScheduledRun;
  const peak = daily * Math.max(1, u.peakFactor);
  const entitlement = u.entitlementPerUserPerDay != null ? u.entitlementPerUserPerDay * u.users + (u.nonLicensedPoolPerDay ?? 0) : null;
  const headroom = entitlement != null && entitlement > 0 ? ((entitlement - peak) / entitlement) * 100 : null;
  return {
    dailyRequests: daily,
    peakDailyRequests: peak,
    monthlyRequests: daily * 22,
    entitlementDaily: entitlement,
    headroomPct: headroom,
    status: entitlement == null ? "TBC — entitlement not entered" : peak <= entitlement ? "Within entered entitlement" : "Exceeds entered entitlement",
    storageStatus:
      u.dataverseGbRequired == null || u.dataverseGbAvailable == null ? "TBC" : u.dataverseGbRequired <= u.dataverseGbAvailable ? "OK" : "Short",
  };
}

export function computeCost(p: Project, est: EstimateResult): CostResult {
  const c = p.cost;
  const roleCosts: RoleCost[] = ROLES.filter((r) => r !== "BUSINESS" || c.includeBusinessCost).map((role) => {
    const hours = est.byRole[role].expected;
    const rate = c.roleRates[role] ?? 0;
    return { role, hours, rate, cost: hours * rate };
  });
  const laborHours = roleCosts.reduce((s, r) => s + r.hours, 0);
  const labor = roleCosts.reduce((s, r) => s + r.cost, 0);
  const blendedRate = laborHours > 0 ? labor / laborHours : 0;
  const reserveCost = est.riskReserve.hours * blendedRate;
  const contingencyCost = est.contingency.hours * blendedRate;
  const lineMonthly = (l: LicenseLine): number => (l.unitCostMonthly ?? 0) * l.quantity;
  const known = (l: LicenseLine): boolean => l.unitCostMonthly != null;
  const incremental = c.lines.filter((l) => l.status === "Incremental" && known(l)).reduce((s, l) => s + lineMonthly(l), 0);
  const thirdParty = c.lines.filter((l) => l.status === "ThirdParty" && known(l)).reduce((s, l) => s + lineMonthly(l), 0);
  const covered = c.lines.filter((l) => l.status === "Covered" && known(l)).reduce((s, l) => s + lineMonthly(l), 0);
  const support = c.monthlySupportHours * c.supportRate;
  const total = incremental + thirdParty + support;
  const tax = 1 + c.taxPct / 100;
  const annualRecurring = total * 12 * tax;
  const oneTime = labor + reserveCost + contingencyCost;
  return {
    currency: c.currency,
    roleCosts,
    laborHours,
    labor,
    blendedRate,
    reserveCost,
    contingencyCost,
    oneTime,
    monthly: { covered, incremental, thirdParty, support, total },
    tbc: c.lines.filter((l) => !known(l) && l.status !== "Covered"),
    unknownStatus: c.lines.filter((l) => l.status === "Unknown"),
    annualRecurring,
    tco: oneTime + annualRecurring * c.tcoYears,
    tcoYears: c.tcoYears,
    usage: computeUsage(p),
  };
}
