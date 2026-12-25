/**
 * Domain model for the estimation & resource planning prototype.
 * All numeric baselines are ILLUSTRATIVE demo values, not Microsoft or industry benchmarks.
 */

export type Id = string;
export type ISODate = string; // YYYY-MM-DD

export const ROLES = ["PM", "BA", "ARCH", "UX", "DEV", "QA", "DEVOPS", "SUPPORT", "BUSINESS"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  PM: "Project manager",
  BA: "Business analyst",
  ARCH: "Technical lead / architect",
  UX: "UX designer",
  DEV: "Developer",
  QA: "QA / tester",
  DEVOPS: "Release / DevOps",
  SUPPORT: "Support / operations",
  BUSINESS: "Business SME / UAT",
};

export const TECHNOLOGIES = [
  "CANVAS",
  "CODEAPP",
  "MDA",
  "PAGES",
  "FLOW",
  "DESKTOPFLOW",
  "COPILOT",
  "DATAVERSE",
  "SHAREPOINT",
  "SQL",
  "AZURE",
  "CONNECTOR",
  "GENERAL",
] as const;
export type Technology = (typeof TECHNOLOGIES)[number];

export const TECH_LABEL: Record<Technology, string> = {
  CANVAS: "Canvas app",
  CODEAPP: "Power Apps code app (React/TS)",
  MDA: "Model-driven app",
  PAGES: "Power Pages",
  FLOW: "Power Automate cloud flow",
  DESKTOPFLOW: "Power Automate desktop flow",
  COPILOT: "Copilot Studio",
  DATAVERSE: "Dataverse",
  SHAREPOINT: "SharePoint list",
  SQL: "Azure SQL / SQL",
  AZURE: "Azure services",
  CONNECTOR: "Connector / API",
  GENERAL: "General / cross-cutting",
};

export type UiTech = "CANVAS" | "CODEAPP" | "MDA" | "PAGES";
export type DataTech = "DATAVERSE" | "SHAREPOINT" | "SQL";

export const PHASES = ["DISCOVERY", "ARCHITECTURE", "DESIGN", "BUILD", "TEST", "ALM", "KT", "HYPERCARE", "PM"] as const;
export type Phase = (typeof PHASES)[number];

export const PHASE_LABEL: Record<Phase, string> = {
  DISCOVERY: "A. Discovery & requirements",
  ARCHITECTURE: "B. Solution architecture",
  DESIGN: "C. UX & detailed design",
  BUILD: "D. Development & configuration",
  TEST: "E. Testing & UAT",
  ALM: "F. ALM & release",
  KT: "G. Knowledge transfer & handover",
  HYPERCARE: "H. Hypercare",
  PM: "I. PM & governance",
};

export type Complexity = "Simple" | "Medium" | "Complex";

export interface OMP {
  o: number;
  m: number;
  p: number;
}

/** Editable effort catalog entry. Hours are per unit and illustrative. */
export interface CatalogEntry {
  id: Id;
  name: string;
  category: string; // grouping used for calibration (e.g. "UI", "Validation")
  technology: Technology | "ANY";
  phase: Phase;
  role: Role;
  unit: string; // "screen", "field", "rule", "integration", "AC", "project"...
  hours: Record<Complexity, OMP>;
  description: string;
}

/* ---------------- Intake ---------------- */

export type Level = "Low" | "Medium" | "High";
export type Tristate = "Yes" | "No" | "Unknown";

export interface Stakeholder {
  id: Id;
  name: string; // synthetic persona label, e.g. "HR operations lead"
  role: string;
  interest: string;
}

export interface SourceSystem {
  id: Id;
  name: string; // ServiceNow, Workday (mock)...
  kind: "ServiceNow" | "Workday" | "SAP" | "SharePoint" | "Dataverse" | "SQL" | "CustomAPI" | "Other";
  ownerTeam: string;
  connector: "Standard" | "Premium" | "Custom" | "Unknown";
  direction: "Inbound" | "Outbound" | "Bidirectional";
  novelty: 0 | 1 | 2; // 0 known pattern, 2 new to team
  sandboxAvailable: Tristate;
  authModel: string; // e.g. "Entra ID service principal (to confirm)"
  notes: string;
}

export interface DataEntity {
  id: Id;
  name: string;
  records: number | null; // null = unknown
  growthPerYear: number | null;
  retentionYears: number | null;
  sensitivity: "Public" | "Internal" | "Confidential" | "Restricted" | "Unknown";
  owner: string;
}

export interface Intake {
  businessProblem: string;
  outcomes: string;
  scope: string;
  outOfScope: string;
  asIs: string;
  toBe: string;
  successMetrics: string;
  criticality: Level;
  userCount: number | null;
  concurrentUsers: number | null;
  geographies: string;
  timeZones: string;
  devices: string;
  externalUsers: Tristate;
  offlineRequired: Tristate;
  businessRules: string;
  security: string;
  accessibility: string;
  compliance: string;
  availabilitySla: string;
  technicalConstraints: string;
  existingAssets: string;
  dependencyTeams: string;
  desiredLaunch: ISODate | "";
  uiFlexibility: Level;
  processComplexity: Level;
  relationalData: Level;
  proDevSkills: Level; // team React/TS capability
  makerSkills: Level; // team low-code capability
  stakeholders: Stakeholder[];
  systems: SourceSystem[];
  entities: DataEntity[];
  attachments: { id: Id; name: string; size: number; type: string; addedAt: string }[];
}

/* ---------------- Requirements ---------------- */

export interface AcceptanceCriterion {
  id: Id;
  sourceId: string; // AC id as given by the source (e.g. "AC-2") or generated
  text: string;
  format: "GWT" | "FREE";
  given?: string;
  when?: string;
  then?: string;
}

export type AutomationKind = "none" | "notify" | "approval" | "scheduled" | "orchestration";

/** Structured, editable "features" of a story — what the estimation engine decomposes. */
export interface StoryFeatures {
  screens: number;
  fields: number;
  clientRules: number; // interactive validations
  serverRules: number; // authoritative backend/data rules
  submit: boolean; // data write
  automation: AutomationKind;
  integrationIds: Id[]; // SourceSystem ids
  newEntities: number; // data schema work
  reports: number;
}

export interface ComplexityDrivers {
  branching: 0 | 1 | 2;
  permissions: 0 | 1 | 2;
  dataVolume: 0 | 1 | 2;
  quality: 0 | 1 | 2; // accessibility/perf/security bar
  migration: 0 | 1 | 2;
  reuse: 0 | 1 | 2; // 2 = high reuse available (reduces)
  ambiguity: 0 | 1 | 2;
  familiarity: 0 | 1 | 2; // 2 = team very familiar (reduces)
}

export interface Story {
  id: Id;
  sourceId: string; // preserved ADO id or generated
  type: "Epic" | "Feature" | "Story";
  parentSourceId?: string;
  title: string;
  description: string;
  priority: "Must" | "Should" | "Could" | "Won't";
  acceptanceCriteria: AcceptanceCriterion[];
  features: StoryFeatures;
  drivers: ComplexityDrivers;
  techOverride?: UiTech | null;
  complexityOverride?: { value: Complexity; reason: string; at: string } | null;
  notes: string;
  inScope: boolean;
}

/* ---------------- Estimation ---------------- */

export interface TaskOverride {
  omp: OMP;
  reason: string;
  at: string;
}

/** Explicit manual WBS row (used by the seeded 1,000-hour sample and for user-added tasks). */
export interface ManualTask {
  id: Id;
  key: string;
  name: string;
  phase: Phase;
  role: Role;
  omp: OMP;
  predecessorKeys: string[];
  maxAssignees: number;
  storyId?: Id;
  loe?: boolean; // level-of-effort spread over its phase
  windowDays?: number; // time-boxed coverage (e.g. hypercare)
  entryGate?: GateId | null; // undefined = phase default, null = no gate
  exitGate?: GateId | null;
}

export interface EstimateSettings {
  managementContingencyPct: number;
  contingencyRationale: string;
  defectBufferPct: number; // applied once, on dev effort, as a separate remediation task
  pmPct: number; // PM level-of-effort as % of delivery effort
  baBuildSupportPct: number; // BA clarification support during build, % of build effort
  archOversightPct: number; // technical lead oversight during build, % of build effort
  includeSdlc: boolean;
  useManualWbsOnly: boolean; // true for the 1,000h sample
}

export interface HypercareSettings {
  weeks: number;
  dailySupportHours: Partial<Record<Role, number>>; // per role per workday
  expectedIncidentsPerWeek: number;
  hoursPerIncident: number;
  exitCriteria: string;
}

/* ---------------- Architecture ---------------- */

export interface ArchitectureState {
  weights: Record<string, number>; // criterion id -> weight 0..5
  scoreOverrides: Record<string, { score: number; reason: string }>; // `${option}:${criterion}`
  selectedUi: UiTech | null; // null = take recommendation
  selectedData: DataTech | null;
  hybrid: boolean;
  notes: string;
}

/* ---------------- RAID ---------------- */

export type RaidType = "Risk" | "Assumption" | "Issue" | "Dependency" | "Decision" | "Clarification";

export interface RaidItem {
  id: Id;
  type: RaidType;
  title: string;
  description: string;
  owner: string;
  dueDate: ISODate | "";
  status: "Open" | "In progress" | "Closed" | "Accepted";
  priority: "High" | "Medium" | "Low";
  probability?: number; // 0..1 judgement (risk only)
  impactHours?: number; // risk only
  coveredInTaskRange?: boolean; // true → excluded from reserve to avoid double counting
  blocker?: boolean;
  storyIds: Id[];
  // external dependency details
  externalTeam?: string;
  leadTimeDays?: number;
  raisedAtGate?: GateId;
  blocksGate?: GateId;
  systemId?: Id;
  impact?: string;
}

/* ---------------- Deliverables ---------------- */

export interface Deliverable {
  id: Id;
  name: string;
  phase: Phase;
  owner: Role;
  applicable: boolean;
  hours: number;
  status: "Not started" | "In progress" | "In review" | "Accepted" | "N/A";
  dependencies: string;
  acceptance: string;
  storyIds: Id[];
  taskKeys: string[]; // estimate tasks that produce this deliverable (hours computed live)
}

/* ---------------- Cost & licensing ---------------- */

export type LicenseStatus = "Covered" | "Incremental" | "Unknown" | "ThirdParty";

export interface LicenseLine {
  id: Id;
  label: string; // user-entered SKU/entitlement label
  category: "User license" | "Capacity" | "Pay-as-you-go" | "Storage" | "Azure" | "Third party" | "Support";
  status: LicenseStatus;
  quantity: number;
  unitCostMonthly: number | null; // null = TBC
  priceDate: ISODate | "";
  rateSource: string;
  verifyOwner: string;
  notes: string;
}

export interface UsageModel {
  users: number;
  transactionsPerUserPerDay: number;
  requestsPerTransaction: number;
  scheduledRunsPerDay: number;
  requestsPerScheduledRun: number;
  peakFactor: number;
  entitlementPerUserPerDay: number | null; // manual input; verify against source
  nonLicensedPoolPerDay: number | null;
  dataverseGbRequired: number | null;
  dataverseGbAvailable: number | null;
}

export interface CostSettings {
  currency: string;
  roleRates: Record<Role, number>; // per hour, demo values
  includeBusinessCost: boolean;
  taxPct: number;
  tcoYears: number;
  monthlySupportHours: number;
  supportRate: number;
  lines: LicenseLine[];
  usage: UsageModel;
}

/* ---------------- Resources & planning ---------------- */

export interface LeaveRange {
  id: Id;
  from: ISODate;
  to: ISODate;
  label: string;
}

export interface Resource {
  id: Id;
  name: string; // synthetic, e.g. "Developer A"
  role: Role;
  skills: string[];
  availabilityPct: number; // 0..100 of working day
  hoursPerDay: number;
  rate: number;
  timeZone: string;
  leave: LeaveRange[];
  external: boolean;
}

export interface TeamMember {
  resourceId: Id;
  allocationPct: number; // share of the resource's availability given to this project
}

export type GateId = "G0" | "G1" | "G2" | "G3" | "G4" | "G5" | "G6" | "G7" | "G8";

export interface PlanSettings {
  startDate: ISODate;
  targetDate: ISODate | "";
  holidays: { date: ISODate; label: string }[];
  team: TeamMember[];
  priority: number; // portfolio priority, 1 = highest
}

export interface PlanScenario {
  id: Id;
  name: string;
  createdAt: string;
  startDate: ISODate;
  team: TeamMember[];
  scopeFactor: number; // 1 = as estimated
  result: { finish: ISODate | null; cost: number; hours: number; peakUtil: number; unscheduled: number };
}

/* ---------------- Audit / versions ---------------- */

export interface AuditEntry {
  id: Id;
  at: string;
  area: string;
  message: string;
}

export interface ProjectVersion {
  id: Id;
  label: string;
  at: string;
  totals: { base: number; low: number; high: number; cost: number };
  snapshot: string; // JSON of project without versions
}

export interface HistoricalActual {
  id: Id;
  category: string;
  estimatedHours: number;
  actualHours: number;
  projectLabel: string;
}

export interface Project {
  id: Id;
  name: string;
  code: string;
  status: "Draft" | "In review" | "Approved" | "Archived";
  description: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  intake: Intake;
  stories: Story[];
  manualTasks: ManualTask[];
  taskOverrides: Record<string, TaskOverride>; // generated task key -> override
  excludedTaskKeys: string[];
  estimate: EstimateSettings;
  hypercare: HypercareSettings;
  architecture: ArchitectureState;
  raid: RaidItem[];
  deliverables: Deliverable[];
  cost: CostSettings;
  plan: PlanSettings;
  scenarios: PlanScenario[];
  audit: AuditEntry[];
  versions: ProjectVersion[];
  approval: { reviewer: string; decision: "Pending" | "Approved" | "Changes requested"; note: string; at: string };
}

export interface AppSettings {
  catalog: CatalogEntry[];
  defaultRates: Record<Role, number>;
  currency: string;
  historical: HistoricalActual[];
  reducedMotion: boolean;
  highContrast: boolean;
}

export interface AppState {
  schemaVersion: number;
  projects: Project[];
  resources: Resource[];
  settings: AppSettings;
  activeProjectId: Id | null;
}
