import type { DataTech, Level, Project, Story, UiTech } from "@/domain/types";

/**
 * Transparent weighted decision matrix. Every score is derived from a rule over intake answers
 * and carries a reason string. Architects can override any score with a reason.
 */

export interface Criterion {
  id: string;
  label: string;
  help: string;
}

export const UI_CRITERIA: Criterion[] = [
  { id: "ui_flex", label: "UI flexibility", help: "Need for bespoke UX, rich interactions or design-system control." },
  { id: "process", label: "Process / CRUD complexity", help: "Record-centric processes, business process flows, many forms." },
  { id: "relational", label: "Relational data & security", help: "Related tables, row-level security, hierarchy." },
  { id: "integration", label: "Integration", help: "Number and novelty of connected systems." },
  { id: "performance", label: "Performance", help: "Concurrency and responsiveness expectations." },
  { id: "scalability", label: "Scalability", help: "Data volume and growth (delegation limits for Canvas)." },
  { id: "governance", label: "Governance", help: "Fit with platform governance, solution ALM and supportability." },
  { id: "licensing", label: "Licensing fit", help: "Likely incremental licensing given audience; verify against tenant inventory." },
  { id: "maintainability", label: "Maintainability", help: "Who will maintain it after go-live." },
  { id: "skills", label: "Skills / operating model", help: "Current team capability (low-code vs pro-code)." },
  { id: "offline", label: "Offline / device", help: "Offline or device-capability needs." },
  { id: "deployment", label: "Deployment constraints", help: "Environment features to enable, pipeline support, unsupported capabilities." },
];

export const DEFAULT_UI_WEIGHTS: Record<string, number> = {
  ui_flex: 4,
  process: 3,
  relational: 3,
  integration: 3,
  performance: 2,
  scalability: 2,
  governance: 3,
  licensing: 4,
  maintainability: 3,
  skills: 4,
  offline: 1,
  deployment: 3,
};

export const UI_OPTIONS: UiTech[] = ["CANVAS", "MDA", "CODEAPP", "PAGES"];
export const DATA_OPTIONS: DataTech[] = ["DATAVERSE", "SHAREPOINT", "SQL"];

export const DATA_CRITERIA: Criterion[] = [
  { id: "d_relational", label: "Relational model", help: "Relationships, lookups, transactional integrity." },
  { id: "d_security", label: "Security & sensitivity", help: "Row-level security, auditing for confidential data." },
  { id: "d_volume", label: "Volume & growth", help: "Record count and growth; SharePoint list view threshold." },
  { id: "d_licensing", label: "Licensing fit", help: "Premium capability usually needed for Dataverse/SQL connectors; verify." },
  { id: "d_alm", label: "ALM / solution awareness", help: "Solution packaging and environment promotion." },
  { id: "d_integration", label: "Integration", help: "Connectors, APIs, events." },
];

export interface ScoreCell {
  score: number;
  reason: string;
  overridden: boolean;
}

export interface OptionResult<T extends string> {
  option: T;
  total: number; // weighted, normalized 0..100
  cells: Record<string, ScoreCell>;
  pros: string[];
  cons: string[];
  blockers: string[];
}

export interface ArchitectureResult {
  ui: OptionResult<UiTech>[]; // sorted desc
  data: OptionResult<DataTech>[];
  primaryUi: UiTech;
  alternativeUi: UiTech;
  primaryData: DataTech;
  alternativeData: DataTech;
  uiTech: UiTech; // selected (architect) or recommended
  dataTech: DataTech;
  selectionSource: "recommendation" | "architect";
}

const lv = (l: Level): number => (l === "High" ? 2 : l === "Medium" ? 1 : 0);
const skill = (l: Level): number => (l === "High" ? 5 : l === "Medium" ? 3 : 1);

type Cell = [number, string];
type UiTable = Record<UiTech, Cell>;

function uiRaw(p: Project): Record<string, UiTable> {
  const i = p.intake;
  const flex = lv(i.uiFlexibility);
  const proc = lv(i.processComplexity);
  const rel = lv(i.relationalData);
  const systems = i.systems.length;
  const novel = i.systems.some((s) => s.novelty === 2);
  const conc = i.concurrentUsers ?? 0;
  const bigData = i.entities.some((e) => (e.records ?? 0) > 100_000);
  const external = i.externalUsers === "Yes";
  const offline = i.offlineRequired === "Yes";

  const t: Record<string, UiTable> = {};
  t.ui_flex =
    flex === 2
      ? { CODEAPP: [5, "Full React/TS control over UX"], CANVAS: [4, "Pixel-level layout, Power Fx limits for complex interaction"], PAGES: [3, "Web templates; best for external sites"], MDA: [2, "Metadata-driven UI, limited customization"] }
      : flex === 1
        ? { CODEAPP: [4, "Capable but may exceed need"], CANVAS: [4, "Good balance of layout freedom"], PAGES: [3, "Template-driven"], MDA: [3, "Standard forms acceptable"] }
        : { CODEAPP: [3, "Pro-code flexibility not required"], CANVAS: [4, "Simple layouts quick to build"], PAGES: [3, "Template-driven"], MDA: [4, "Standard UI satisfies need"] };
  t.process =
    proc === 2
      ? { MDA: [5, "Record-centric processes, BPF, views out of the box"], CODEAPP: [4, "Custom state machines possible"], CANVAS: [3, "Many screens to hand-build"], PAGES: [3, "Multistep forms"] }
      : proc === 1
        ? { MDA: [4, "Good CRUD fit"], CODEAPP: [4, "Custom flows possible"], CANVAS: [4, "Manageable screen count"], PAGES: [3, "Form-centric"] }
        : { CANVAS: [5, "Small task-focused app"], MDA: [3, "Overhead for a simple task"], CODEAPP: [3, "Overhead for a simple task"], PAGES: [3, "Overhead unless external"] };
  t.relational =
    rel === 2
      ? { MDA: [5, "Native relational forms & security roles"], CODEAPP: [4, "Typed models over Dataverse"], PAGES: [4, "Table permissions"], CANVAS: [3, "Manual lookups & delegation care"] }
      : { CANVAS: [4, "Flat data fits well"], MDA: [3, "Requires Dataverse model"], CODEAPP: [4, "Flexible"], PAGES: [3, "Requires Dataverse"] };
  t.integration =
    systems >= 3 || novel
      ? { CODEAPP: [5, "Connectors callable from TypeScript; testable integration code"], CANVAS: [3, "Many connectors in Power Fx get hard to test"], MDA: [3, "Via flows / plug-ins"], PAGES: [3, "Via flows / Web API"] }
      : systems > 0
        ? { CODEAPP: [4, "Connector access from code"], CANVAS: [4, "Connector access in Power Fx"], MDA: [3, "Via flows"], PAGES: [3, "Via flows"] }
        : { CODEAPP: [3, "No integration need"], CANVAS: [4, "No integration need"], MDA: [4, "No integration need"], PAGES: [3, "No integration need"] };
  t.performance =
    conc > 300
      ? { CODEAPP: [5, "Fine-grained render/data control"], MDA: [4, "Platform-optimized forms"], PAGES: [4, "Caching options"], CANVAS: [3, "Watch load time with many controls"] }
      : { CODEAPP: [4, "Adequate"], MDA: [4, "Adequate"], PAGES: [4, "Adequate"], CANVAS: [4, "Adequate for expected load"] };
  t.scalability = bigData
    ? { MDA: [5, "Server-side views/paging"], CODEAPP: [4, "Server paging via connectors"], PAGES: [4, "Server paging"], CANVAS: [3, "Delegation limits need careful design"] }
    : { MDA: [4, "Fine"], CODEAPP: [4, "Fine"], PAGES: [4, "Fine"], CANVAS: [4, "Within delegation-safe volumes"] };
  t.governance = {
    MDA: [5, "Fully solution-aware, configuration over code"],
    CANVAS: [4, "Solution-aware, maker-supportable"],
    PAGES: [4, "Solution-aware with site settings"],
    CODEAPP: [3, "Pro-code governance; some platform features unsupported (verify)"],
  };
  t.licensing = external
    ? { PAGES: [5, "External audience uses Power Pages capacity model (verify)"], CANVAS: [1, "Internal app licensing doesn't cover external users"], MDA: [1, "Internal app licensing doesn't cover external users"], CODEAPP: [1, "Internal app licensing doesn't cover external users"] }
    : { CANVAS: [4, "May run on seeded rights only if all connectors are standard (verify)"], MDA: [3, "Dataverse typically implies premium rights (verify)"], CODEAPP: [3, "Source lists Power Apps Premium / PAYG / App Pass for end users (verify)"], PAGES: [2, "Designed for external audiences"] };
  const maint = lv(i.makerSkills) >= lv(i.proDevSkills);
  t.maintainability = maint
    ? { CANVAS: [4, "Maker-maintainable"], MDA: [5, "Configuration, lowest code"], CODEAPP: [2, "Needs pro-developers after go-live"], PAGES: [3, "Mixed config / Liquid"] }
    : { CANVAS: [3, "Maker-maintainable"], MDA: [4, "Configuration"], CODEAPP: [5, "Pro-dev team owns code, tests and reviews"], PAGES: [3, "Mixed"] };
  t.skills = {
    CANVAS: [skill(i.makerSkills), `Low-code capability: ${i.makerSkills}`],
    MDA: [skill(i.makerSkills), `Low-code capability: ${i.makerSkills}`],
    CODEAPP: [skill(i.proDevSkills), `React/TypeScript capability: ${i.proDevSkills}`],
    PAGES: [Math.round((skill(i.makerSkills) + skill(i.proDevSkills)) / 2), "Mixed config + web skills"],
  };
  t.offline = offline
    ? { CANVAS: [5, "Offline patterns available (verify current capability)"], MDA: [3, "Mobile offline profile (verify)"], CODEAPP: [2, "Offline support must be verified for code apps"], PAGES: [1, "Web-only"] }
    : { CANVAS: [3, "Not required"], MDA: [3, "Not required"], CODEAPP: [3, "Not required"], PAGES: [3, "Not required"] };
  t.deployment = {
    CANVAS: [5, "Standard solution deployment"],
    MDA: [5, "Standard solution deployment"],
    PAGES: [4, "Site deployment + configuration"],
    CODEAPP: [3, "Code apps must be enabled per environment; Power Platform Git integration not supported (per source)"],
  };
  return t;
}

function dataRaw(p: Project): Record<string, Record<DataTech, Cell>> {
  const i = p.intake;
  const rel = lv(i.relationalData);
  const sensitive = i.entities.some((e) => e.sensitivity === "Confidential" || e.sensitivity === "Restricted");
  const big = i.entities.some((e) => (e.records ?? 0) > 100_000);
  return {
    d_relational:
      rel === 2
        ? { DATAVERSE: [5, "Relationships, cascading, transactions"], SQL: [5, "Full relational engine"], SHAREPOINT: [1, "Lookups only; not relational"] }
        : { DATAVERSE: [4, "Good"], SQL: [4, "Good"], SHAREPOINT: [4, "Flat lists suffice"] },
    d_security: sensitive
      ? { DATAVERSE: [5, "Role-based & row-level security, auditing"], SQL: [4, "Strong, custom implementation"], SHAREPOINT: [2, "Item-level permissions are hard to manage at scale"] }
      : { DATAVERSE: [4, "Strong"], SQL: [4, "Strong"], SHAREPOINT: [4, "Adequate"] },
    d_volume: big
      ? { DATAVERSE: [4, "Server-side paging, capacity cost"], SQL: [5, "High volume engine"], SHAREPOINT: [2, "List view threshold & delegation"] }
      : { DATAVERSE: [4, "Fine"], SQL: [4, "Fine"], SHAREPOINT: [4, "Fine"] },
    d_licensing: { SHAREPOINT: [5, "Standard connector (verify tenant DLP)"], DATAVERSE: [2, "Premium capability & storage capacity (verify)"], SQL: [2, "Premium connector + Azure cost (verify)"] },
    d_alm: { DATAVERSE: [5, "Solution-aware; ALM environments include Dataverse (source)"], SQL: [3, "Separate DB release pipeline"], SHAREPOINT: [2, "Lists are not solution-aware data"] },
    d_integration: { DATAVERSE: [4, "Web API, events, connectors"], SQL: [4, "Connectors, gateway if on-premises"], SHAREPOINT: [3, "Connector"] },
  };
}

function evaluate<T extends string>(
  options: readonly T[],
  criteria: Criterion[],
  raw: Record<string, Record<T, Cell>>,
  weights: Record<string, number>,
  overrides: Project["architecture"]["scoreOverrides"],
): OptionResult<T>[] {
  const totalWeight = criteria.reduce((s, c) => s + (weights[c.id] ?? 0), 0) || 1;
  return options
    .map((opt) => {
      const cells: Record<string, ScoreCell> = {};
      let weighted = 0;
      for (const c of criteria) {
        const base = raw[c.id]?.[opt] ?? [3, "No rule"];
        const ov = overrides[`${opt}:${c.id}`];
        const cell: ScoreCell = ov
          ? { score: ov.score, reason: `Override: ${ov.reason}`, overridden: true }
          : { score: base[0], reason: base[1], overridden: false };
        cells[c.id] = cell;
        weighted += cell.score * (weights[c.id] ?? 0);
      }
      const total = Math.round((weighted / (totalWeight * 5)) * 100);
      const pros = criteria.filter((c) => (cells[c.id]?.score ?? 0) >= 5).map((c) => `${c.label}: ${cells[c.id]!.reason}`);
      const cons = criteria.filter((c) => (cells[c.id]?.score ?? 0) <= 2).map((c) => `${c.label}: ${cells[c.id]!.reason}`);
      return { option: opt, total, cells, pros, cons, blockers: [] as string[] };
    })
    .sort((a, b) => b.total - a.total || a.option.localeCompare(b.option));
}

function uiBlockers(p: Project, opt: UiTech): string[] {
  const b: string[] = [];
  const i = p.intake;
  if (opt === "PAGES" && i.externalUsers !== "Yes") b.push("Power Pages targets external audiences; internal users are better served by apps.");
  if (opt !== "PAGES" && i.externalUsers === "Yes") b.push("External users are in scope: internal app licensing is not a substitute for an external-facing site.");
  if (opt === "CODEAPP") {
    b.push("Unverified: 'Power Apps code apps' must be enabled in each target environment by an admin.");
    b.push("Unverified: end users need qualifying licensing (source lists Power Apps Premium, PAYG, App Pass, or eligible Dynamics licenses).");
    if (i.proDevSkills === "Low") b.push("Team React/TypeScript capability is Low.");
  }
  if (opt === "MDA" && i.relationalData === "Low") b.push("Requires a Dataverse data model even for flat data.");
  if (opt === "CANVAS" && i.entities.some((e) => (e.records ?? 0) > 500_000)) b.push("Large tables: delegation design must be validated early.");
  return b;
}

function pickTop<T>(sorted: OptionResult<T & string>[], blocked: (t: T) => boolean): [T, T] {
  const ok = sorted.filter((r) => !blocked(r.option));
  const list = ok.length >= 2 ? ok : sorted;
  return [list[0]!.option, (list[1] ?? list[0]!).option];
}

export function evaluateArchitecture(p: Project): ArchitectureResult {
  const weights = { ...DEFAULT_UI_WEIGHTS, ...p.architecture.weights };
  const ui = evaluate(UI_OPTIONS, UI_CRITERIA, uiRaw(p), weights, p.architecture.scoreOverrides);
  for (const r of ui) r.blockers = uiBlockers(p, r.option);
  const dataWeights: Record<string, number> = { d_relational: 3, d_security: 3, d_volume: 2, d_licensing: 3, d_alm: 3, d_integration: 2, ...p.architecture.weights };
  const data = evaluate(DATA_OPTIONS, DATA_CRITERIA, dataRaw(p), dataWeights, p.architecture.scoreOverrides);

  const hardBlocked = (o: UiTech): boolean =>
    (o === "PAGES" && p.intake.externalUsers !== "Yes") || (o !== "PAGES" && p.intake.externalUsers === "Yes");
  const [primaryUi, alternativeUi] = pickTop<UiTech>(ui, hardBlocked);
  let [primaryData, alternativeData] = pickTop<DataTech>(data, () => false);
  // Model-driven apps and Power Pages require Dataverse.
  const chosenUi = p.architecture.selectedUi ?? primaryUi;
  if ((chosenUi === "MDA" || chosenUi === "PAGES") && primaryData !== "DATAVERSE") {
    alternativeData = primaryData;
    primaryData = "DATAVERSE";
    data.find((d) => d.option === "SHAREPOINT")?.blockers.push("Selected UI requires Dataverse.");
    data.find((d) => d.option === "SQL")?.blockers.push("Selected UI requires Dataverse as primary store.");
  }
  return {
    ui,
    data,
    primaryUi,
    alternativeUi,
    primaryData,
    alternativeData,
    uiTech: chosenUi,
    dataTech: p.architecture.selectedData ?? primaryData,
    selectionSource: p.architecture.selectedUi ? "architect" : "recommendation",
  };
}

/** Per-story technology choice with a reason. Hybrid only when a story override is set. */
export function storyTechnology(story: Story, arch: ArchitectureResult): { tech: UiTech; reason: string } {
  if (story.techOverride) return { tech: story.techOverride, reason: `Architect override for this story (hybrid).` };
  return {
    tech: arch.uiTech,
    reason:
      arch.selectionSource === "architect"
        ? `Project UI selected by architect: ${arch.uiTech}.`
        : `Project UI recommended by weighted matrix (${arch.ui[0]?.total ?? 0}/100).`,
  };
}

export function automationReason(story: Story): string {
  switch (story.features.automation) {
    case "approval":
      return "Approval is asynchronous and human-paced → Power Automate approval flow.";
    case "notify":
      return "Event-driven notification → cloud flow triggered on record change.";
    case "scheduled":
      return "Recurring batch → scheduled cloud flow; consider pagination and request volume.";
    case "orchestration":
      return "Multi-system orchestration → parent/child flows with error scopes; consider custom API if synchronous response is needed.";
    default:
      return story.features.serverRules > 0
        ? "Validation stays synchronous: client rules for UX + server-side rules for data integrity (no flow needed)."
        : "No automation required.";
  }
}
