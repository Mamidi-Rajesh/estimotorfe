import type { Project, ProjectVersion } from "@/domain/types";
import type { EstimateResult } from "@/engine/estimation";
import type { CostResult } from "@/engine/cost";
import { uid } from "./utils";

/** Snapshot a project (without its own version history) for audit/comparison. */
export function makeVersion(p: Project, est: EstimateResult | undefined, cost: CostResult | undefined, label: string): ProjectVersion {
  const { versions: _v, ...rest } = p;
  void _v;
  return {
    id: uid("ver"),
    label: label.trim() || `v${p.versions.length + 1}`,
    at: new Date().toISOString(),
    totals: { base: est?.totals.expected ?? 0, low: est?.totals.low ?? 0, high: est?.totals.high ?? 0, cost: cost?.oneTime ?? 0 },
    snapshot: JSON.stringify(rest),
  };
}
