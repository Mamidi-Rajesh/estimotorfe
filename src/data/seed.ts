import type {
  AcceptanceCriterion,
  AppState,
  ComplexityDrivers,
  CostSettings,
  Deliverable,
  GateId,
  Intake,
  ManualTask,
  Phase,
  Project,
  RaidItem,
  Resource,
  Role,
  Story,
  StoryFeatures,
  TeamMember,
} from "@/domain/types";
import { DEFAULT_CATALOG } from "./catalog";
import { detectAmbiguities } from "@/engine/parsing";

/** All data below is SYNTHETIC demo data. Names are role placeholders, not people. */

export const SCHEMA_VERSION = 1;
const SEEDED_AT = "2026-12-25T09:00:00.000Z";

export const DEFAULT_RATES: Record<Role, number> = {
  PM: 95,
  BA: 85,
  ARCH: 120,
  UX: 90,
  DEV: 95,
  QA: 75,
  DEVOPS: 100,
  SUPPORT: 70,
  BUSINESS: 60,
};

export const ILLUSTRATIVE_HOLIDAYS_2027 = [
  { date: "2027-01-01", label: "New Year (illustrative)" },
  { date: "2027-01-18", label: "Company holiday (illustrative)" },
  { date: "2027-05-31", label: "Public holiday (illustrative)" },
  { date: "2027-07-05", label: "Public holiday (illustrative)" },
  { date: "2027-09-06", label: "Public holiday (illustrative)" },
  { date: "2027-11-25", label: "Public holiday (illustrative)" },
  { date: "2027-11-26", label: "Company holiday (illustrative)" },
  { date: "2027-12-24", label: "Company holiday (illustrative)" },
  { date: "2027-12-27", label: "Company holiday (illustrative)" },
];

/* ---------------- Resource pool ---------------- */

function res(id: string, name: string, role: Role, rate: number, extra: Partial<Resource> = {}): Resource {
  return { id, name, role, skills: [], availabilityPct: 100, hoursPerDay: 8, rate, timeZone: "UTC-05:00", leave: [], external: false, ...extra };
}

export const SEED_RESOURCES: Resource[] = [
  res("r-pm-a", "Project manager A", "PM", 95, { skills: ["Agile", "RAID", "Governance"] }),
  res("r-pm-b", "Project manager B", "PM", 95, { skills: ["Waterfall", "Vendor mgmt"], timeZone: "UTC+00:00" }),
  res("r-ba-a", "Business analyst A", "BA", 85, { skills: ["Process mapping", "ADO"] }),
  res("r-ba-b", "Business analyst B", "BA", 85, { skills: ["HR processes"], timeZone: "UTC+05:30" }),
  res("r-ba-c", "Business analyst C", "BA", 85, { skills: ["Analytics"], availabilityPct: 90 }),
  res("r-lead-a", "Technical lead A", "ARCH", 120, { skills: ["Dataverse", "Canvas", "ALM"] }),
  res("r-lead-b", "Technical lead B", "ARCH", 125, { skills: ["React", "TypeScript", "Azure"] }),
  res("r-ux-a", "UX designer A", "UX", 90, { skills: ["Design systems", "Accessibility"] }),
  res("r-dev-a", "Developer A", "DEV", 95, { skills: ["Canvas", "Power Automate"] }),
  res("r-dev-b", "Developer B", "DEV", 95, { skills: ["Canvas", "Dataverse"], leave: [{ id: "lv-1", from: "2027-03-08", to: "2027-03-12", label: "Planned leave" }] }),
  res("r-dev-c", "Developer C", "DEV", 90, { skills: ["Power Automate", "Connectors"], timeZone: "UTC+05:30" }),
  res("r-dev-d", "Developer D", "DEV", 90, { skills: ["Canvas", "SharePoint"] }),
  res("r-dev-e", "Developer E", "DEV", 105, { skills: ["React", "TypeScript", "Code apps"] }),
  res("r-dev-f", "Developer F", "DEV", 105, { skills: ["React", "Testing", "Code apps"] }),
  res("r-qa-a", "QA analyst A", "QA", 75, { skills: ["Manual", "Accessibility"], leave: [{ id: "lv-2", from: "2027-04-19", to: "2027-04-23", label: "Training" }] }),
  res("r-qa-b", "QA analyst B", "QA", 75, { skills: ["Automation"] }),
  res("r-qa-c", "QA analyst C", "QA", 80, { skills: ["Performance", "Playwright"] }),
  res("r-devops-a", "Release / DevOps lead A", "DEVOPS", 100, { skills: ["Pipelines", "PAC CLI"] }),
  res("r-sup-a", "Support analyst A", "SUPPORT", 70, { skills: ["Operations"] }),
  res("r-sup-b", "Support analyst B", "SUPPORT", 70, { skills: ["Operations"], timeZone: "UTC+05:30" }),
  res("r-biz", "Business SME / UAT pool", "BUSINESS", 60, { availabilityPct: 50, external: true, skills: ["UAT"] }),
];

/* ---------------- Builders ---------------- */

const blankIntake = (): Intake => ({
  businessProblem: "",
  outcomes: "",
  scope: "",
  outOfScope: "",
  asIs: "",
  toBe: "",
  successMetrics: "",
  criticality: "Medium",
  userCount: null,
  concurrentUsers: null,
  geographies: "",
  timeZones: "",
  devices: "",
  externalUsers: "No",
  offlineRequired: "Unknown",
  businessRules: "",
  security: "",
  accessibility: "WCAG 2.2 AA target (to confirm)",
  compliance: "",
  availabilitySla: "",
  technicalConstraints: "",
  existingAssets: "",
  dependencyTeams: "",
  desiredLaunch: "",
  uiFlexibility: "Medium",
  processComplexity: "Medium",
  relationalData: "Medium",
  proDevSkills: "Medium",
  makerSkills: "Medium",
  stakeholders: [],
  systems: [],
  entities: [],
  attachments: [],
});

const D0: ComplexityDrivers = { branching: 0, permissions: 0, dataVolume: 0, quality: 0, migration: 0, reuse: 0, ambiguity: 0, familiarity: 1 };
const F0: StoryFeatures = { screens: 0, fields: 0, clientRules: 0, serverRules: 0, submit: false, automation: "none", integrationIds: [], newEntities: 0, reports: 0 };

function gwt(prefix: string, items: [string, string, string][]): AcceptanceCriterion[] {
  return items.map(([g, w, t], i) => ({
    id: `${prefix}-ac${i + 1}`,
    sourceId: `AC-${i + 1}`,
    format: "GWT",
    given: g,
    when: w,
    then: t,
    text: `Given ${g} When ${w} Then ${t}`,
  }));
}
function free(prefix: string, items: string[]): AcceptanceCriterion[] {
  return items.map((t, i) => ({ id: `${prefix}-ac${i + 1}`, sourceId: `AC-${i + 1}`, format: "FREE", text: t }));
}

function story(
  id: string,
  sourceId: string,
  title: string,
  description: string,
  acs: AcceptanceCriterion[],
  features: Partial<StoryFeatures>,
  drivers: Partial<ComplexityDrivers> = {},
  extra: Partial<Story> = {},
): Story {
  const amb = detectAmbiguities(title, description, acs);
  const ambiguity: ComplexityDrivers["ambiguity"] = amb.some((a) => a.severity === "High") ? 2 : amb.length ? 1 : 0;
  return {
    id,
    sourceId,
    type: "Story",
    title,
    description,
    priority: "Must",
    acceptanceCriteria: acs,
    features: { ...F0, ...features },
    drivers: { ...D0, ambiguity, ...drivers },
    techOverride: null,
    complexityOverride: null,
    notes: "",
    inScope: true,
    ...extra,
  };
}

function clarificationsFrom(stories: Story[], owner: string, due: string): RaidItem[] {
  const out: RaidItem[] = [];
  for (const s of stories) {
    for (const a of detectAmbiguities(s.title, s.description, s.acceptanceCriteria)) {
      out.push({
        id: `${s.id}-q${out.length + 1}`,
        type: "Clarification",
        title: a.question,
        description: `${a.message}. Evidence: "${a.evidence}"`,
        owner,
        dueDate: due,
        status: "Open",
        priority: a.severity,
        storyIds: [s.id],
        impact: "Affects confidence and complexity of the linked story.",
      });
    }
  }
  return out;
}

const DELIVERABLES: { name: string; phase: Phase; owner: Role; taskKeys: string[]; acceptance: string; deps: string }[] = [
  { name: "Business requirements (BRD / FRD)", phase: "DISCOVERY", owner: "BA", taskKeys: ["sdlc:A.brd", "w06"], acceptance: "Reviewed and approved by business owner; every story traced.", deps: "Stakeholder interviews, workshops" },
  { name: "Traceability matrix", phase: "DISCOVERY", owner: "BA", taskKeys: ["sdlc:A.trace"], acceptance: "Story → AC → task → test links complete.", deps: "BRD" },
  { name: "High-level design (HLD) & ADRs", phase: "ARCHITECTURE", owner: "ARCH", taskKeys: ["sdlc:B.options", "sdlc:B.hld", "w10", "w11"], acceptance: "Approved at architecture review; unverified assumptions listed.", deps: "Requirements baseline" },
  { name: "Data & integration maps", phase: "ARCHITECTURE", owner: "ARCH", taskKeys: ["sdlc:B.datamodel", "sdlc:B.integration", "w12", "w13"], acceptance: "Owners, source of truth, residency and auth confirmed per system.", deps: "HLD, system owners" },
  { name: "Security, privacy & DLP design", phase: "ARCHITECTURE", owner: "ARCH", taskKeys: ["sdlc:B.security", "w14"], acceptance: "Security review sign-off; least privilege documented.", deps: "HLD" },
  { name: "LLD / technical design document", phase: "DESIGN", owner: "ARCH", taskKeys: ["sdlc:C.lld", "w17"], acceptance: "Peer reviewed; covers components, validation layers and error handling.", deps: "HLD" },
  { name: "Test plan & strategy", phase: "DESIGN", owner: "QA", taskKeys: ["sdlc:C.testapproach", "sdlc:E.plan", "w18"], acceptance: "Test cases traceable to every AC.", deps: "Acceptance criteria" },
  { name: "Deployment runbook & rollback plan", phase: "ALM", owner: "DEVOPS", taskKeys: ["sdlc:F.runbook", "w47"], acceptance: "Dry-run in UAT; rollback steps validated.", deps: "Pipelines" },
  { name: "User guide", phase: "KT", owner: "BA", taskKeys: ["sdlc:G.userguide", "w52"], acceptance: "Reviewed by business SMEs.", deps: "UAT" },
  { name: "Admin guide", phase: "KT", owner: "ARCH", taskKeys: ["sdlc:G.admin", "w51"], acceptance: "Reviewed by platform admin team.", deps: "Build complete" },
  { name: "Support guide & operations runbook", phase: "KT", owner: "DEVOPS", taskKeys: ["sdlc:G.supportguide", "w53"], acceptance: "Accepted by support team; known issues listed.", deps: "SIT" },
  { name: "KT sessions & support acceptance", phase: "KT", owner: "SUPPORT", taskKeys: ["sdlc:G.session", "sdlc:G.accept", "w54", "w56"], acceptance: "Support team signs acceptance form.", deps: "Support guide" },
  { name: "Hypercare exit report", phase: "HYPERCARE", owner: "PM", taskKeys: ["hc:SUPPORT", "w57"], acceptance: "Exit criteria met (see hypercare settings).", deps: "Go-live" },
];

export function defaultDeliverables(prefix: string): Deliverable[] {
  return DELIVERABLES.map((d, i) => ({
    id: `${prefix}-dl${i + 1}`,
    name: d.name,
    phase: d.phase,
    owner: d.owner,
    applicable: true,
    hours: 0,
    status: "Not started",
    dependencies: d.deps,
    acceptance: d.acceptance,
    storyIds: [],
    taskKeys: d.taskKeys,
  }));
}

function baseCost(lines: CostSettings["lines"], usage: Partial<CostSettings["usage"]>): CostSettings {
  return {
    currency: "USD",
    roleRates: { ...DEFAULT_RATES },
    includeBusinessCost: false,
    taxPct: 0,
    tcoYears: 3,
    monthlySupportHours: 16,
    supportRate: 70,
    lines,
    usage: {
      users: 100,
      transactionsPerUserPerDay: 2,
      requestsPerTransaction: 20,
      scheduledRunsPerDay: 0,
      requestsPerScheduledRun: 0,
      peakFactor: 2,
      entitlementPerUserPerDay: null,
      nonLicensedPoolPerDay: null,
      dataverseGbRequired: null,
      dataverseGbAvailable: null,
      ...usage,
    },
  };
}

const team = (pairs: [string, number][]): TeamMember[] => pairs.map(([resourceId, allocationPct]) => ({ resourceId, allocationPct }));

function baseProject(id: string, name: string, code: string): Project {
  return {
    id,
    name,
    code,
    status: "Draft",
    description: "",
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
    isDemo: true,
    intake: blankIntake(),
    stories: [],
    manualTasks: [],
    taskOverrides: {},
    excludedTaskKeys: [],
    estimate: {
      managementContingencyPct: 10,
      contingencyRationale: "Management reserve for unidentified scope change; held by PM, released via change control.",
      defectBufferPct: 15,
      pmPct: 10,
      baBuildSupportPct: 5,
      archOversightPct: 5,
      includeSdlc: true,
      useManualWbsOnly: false,
    },
    hypercare: {
      weeks: 2,
      dailySupportHours: { SUPPORT: 4, DEV: 2, QA: 1, ARCH: 0.5 },
      expectedIncidentsPerWeek: 4,
      hoursPerIncident: 3,
      exitCriteria: "No open Sev1/Sev2 incidents for 5 consecutive business days; support team accepted runbook; KPIs reported.",
    },
    architecture: { weights: {}, scoreOverrides: {}, selectedUi: null, selectedData: null, hybrid: false, notes: "" },
    raid: [],
    deliverables: defaultDeliverables(id),
    cost: baseCost([], {}),
    plan: { startDate: "2027-01-15", targetDate: "", holidays: ILLUSTRATIVE_HOLIDAYS_2027, team: [], priority: 5 },
    scenarios: [],
    audit: [{ id: `${id}-a0`, at: SEEDED_AT, area: "Project", message: "Seeded synthetic demo project." }],
    versions: [],
    approval: { reviewer: "", decision: "Pending", note: "", at: "" },
  };
}

/* ---------------- Demo 1: simple Canvas approval ---------------- */

function facilities(): Project {
  const p = baseProject("p-fac", "Facilities request & approval", "FAC-01");
  p.description = "Simple internal request/approval scenario. Expected recommendation: Canvas app + SharePoint list.";
  p.intake = {
    ...p.intake,
    businessProblem: "Facilities requests arrive by email and are lost or delayed; no status visibility for requesters.",
    outcomes: "Single intake form, manager approval, trackable status, monthly summary.",
    scope: "Request form, approval, status tracking, facilities queue, monthly report.",
    outOfScope: "Vendor invoicing; space booking.",
    asIs: "Email to shared mailbox → manual triage in spreadsheet.",
    toBe: "Canvas form → approval flow → facilities queue with status updates.",
    successMetrics: "Median turnaround under 3 business days; 95% requests tracked in-app.",
    criticality: "Low",
    userCount: 400,
    concurrentUsers: 40,
    geographies: "Single region",
    timeZones: "UTC-05:00",
    devices: "Desktop, mobile browser",
    externalUsers: "No",
    offlineRequired: "No",
    uiFlexibility: "Low",
    processComplexity: "Low",
    relationalData: "Low",
    makerSkills: "High",
    proDevSkills: "Low",
    desiredLaunch: "2027-04-30",
    stakeholders: [
      { id: "fac-s1", name: "Facilities operations lead", role: "Business owner", interest: "Queue visibility" },
      { id: "fac-s2", name: "Line manager persona", role: "Approver", interest: "Quick approvals" },
      { id: "fac-s3", name: "Employee persona", role: "Requester", interest: "Status visibility" },
    ],
    entities: [{ id: "fac-e1", name: "Facility request", records: 5000, growthPerYear: 2500, retentionYears: 3, sensitivity: "Internal", owner: "Facilities" }],
  };
  p.stories = [
    story("fac-1", "FR-101", "Submit a facilities request", "As an employee I want to submit a facilities request so that it is tracked. Fields: category, location, description, priority, needed-by date, cost centre, contact phone, attachment.", gwt("fac-1", [
      ["the request form is open", "I submit without category", "a required-field message is shown and nothing is saved"],
      ["I enter a needed-by date", "the date is in the past", "a validation message asks for a future date"],
      ["all fields are valid", "I select Submit", "the request is saved and I see a reference number"],
    ]), { screens: 1, fields: 8, clientRules: 3, submit: true, newEntities: 1 }, { reuse: 1 }),
    story("fac-2", "FR-102", "Manager approves or rejects a request", "As a manager I want to approve or reject requests so that budget is controlled.", gwt("fac-2", [
      ["a request is submitted", "the approval is created", "the requester's manager receives an approval"],
      ["the manager rejects", "a comment is entered", "the requester is notified with the comment"],
    ]), { automation: "approval", serverRules: 1 }),
    story("fac-3", "FR-103", "Requester tracks status", "As an employee I want to see my requests and their status so that I don't chase by email.", free("fac-3", ["My requests are listed newest first.", "Status and last update date are visible."]), { screens: 1, fields: 6 }),
    story("fac-4", "FR-104", "Facilities team queue & assignment", "As a facilities coordinator I want a queue to assign and update requests so that work is balanced. Notify requester on status change.", gwt("fac-4", [
      ["I open the queue", "I filter by location", "only matching requests are shown"],
      ["I assign a request", "I save", "the assignee and status update and the requester is notified"],
    ]), { screens: 2, fields: 6, clientRules: 2, submit: true, automation: "notify" }, { permissions: 1 }),
    story("fac-5", "FR-105", "Monthly summary report", "Some charts etc. showing volumes and turnaround — format TBD?", [], { reports: 1, screens: 1 }, {}, { priority: "Should" }),
  ];
  p.raid = [
    { id: "fac-r1", type: "Risk", title: "Approver hierarchy data incomplete in directory", description: "Manager attribute may be missing for some users.", owner: "Facilities operations lead", dueDate: "2027-02-15", status: "Open", priority: "Medium", probability: 0.3, impactHours: 16, coveredInTaskRange: false, storyIds: ["fac-2"] },
    { id: "fac-a1", type: "Assumption", title: "All connectors used are standard (SharePoint, Outlook, Approvals)", description: "To be confirmed against tenant DLP policy and licensing inventory.", owner: "Platform admin team", dueDate: "2027-02-05", status: "Open", priority: "High", storyIds: [] },
    { id: "fac-d1", type: "Dependency", title: "UAT environment provisioned by platform team", description: "Environment request lead time.", owner: "PM", externalTeam: "Platform admin team", leadTimeDays: 10, raisedAtGate: "G0", blocksGate: "G4", dueDate: "", status: "Open", priority: "Medium", storyIds: [] },
  ];
  p.raid.push(...clarificationsFrom(p.stories, "Facilities operations lead", "2027-02-10"));
  p.architecture = { ...p.architecture, weights: { d_licensing: 5 }, notes: "Cost-sensitive: licensing fit weighted 5 for the data store." };
  p.hypercare = { ...p.hypercare, weeks: 1, dailySupportHours: { SUPPORT: 2, DEV: 1 }, expectedIncidentsPerWeek: 2, hoursPerIncident: 2 };
  p.deliverables = p.deliverables.map((d) => (d.name.startsWith("Data & integration") || d.name.startsWith("Security, privacy") ? { ...d, applicable: false, status: "N/A" } : d));
  p.cost = baseCost(
    [
      { id: "fac-l1", label: "Existing Microsoft 365 seeded Power Apps/Automate rights", category: "User license", status: "Covered", quantity: 400, unitCostMonthly: null, priceDate: "", rateSource: "Tenant inventory (manual input)", verifyOwner: "Licensing desk", notes: "Only valid if every connector is standard — verify." },
      { id: "fac-l2", label: "Premium licensing if any premium connector is introduced", category: "User license", status: "Unknown", quantity: 0, unitCostMonthly: null, priceDate: "", rateSource: "TBC", verifyOwner: "Licensing desk", notes: "Not required in current design." },
    ],
    { users: 400, transactionsPerUserPerDay: 0.2, requestsPerTransaction: 25, peakFactor: 3 },
  );
  p.plan = { ...p.plan, startDate: "2027-02-01", targetDate: "2027-04-30", priority: 3, team: team([["r-pm-b", 30], ["r-ba-c", 50], ["r-lead-b", 30], ["r-ux-a", 30], ["r-dev-d", 100], ["r-qa-b", 30], ["r-devops-a", 15], ["r-sup-a", 25], ["r-biz", 10]]) };
  return p;
}

/* ---------------- Demo 2: medium onboarding with Workday/ServiceNow mocks ---------------- */

function onboarding(): Project {
  const p = baseProject("p-onb", "Employee onboarding orchestration", "ONB-02");
  p.description = "Medium scenario integrating MOCK Workday (source of truth for hires) and MOCK ServiceNow (IT access requests).";
  p.status = "In review";
  p.intake = {
    ...p.intake,
    businessProblem: "New hires wait for laptops and access; HR, IT and managers coordinate via email and spreadsheets.",
    outcomes: "Day-one readiness for 95% of hires; one onboarding case per hire with tasks across HR, IT and facilities.",
    scope: "Hire intake from Workday (mock), onboarding case, manager checklist, IT access via ServiceNow (mock), equipment approval, reminders, audit view.",
    outOfScope: "Payroll; background checks; offboarding.",
    asIs: "HR emails IT; manager forgets equipment; no shared status.",
    toBe: "Workday event creates case → tasks fan out → ServiceNow requests → status sync back.",
    successMetrics: "Day-one readiness ≥ 95%; HR coordination effort −40%.",
    criticality: "Medium",
    userCount: 1200,
    concurrentUsers: 150,
    geographies: "North America, India",
    timeZones: "UTC-05:00, UTC+05:30",
    devices: "Desktop, tablet",
    externalUsers: "No",
    offlineRequired: "No",
    businessRules: "Employee ID unique; equipment over budget threshold needs director approval.",
    security: "Confidential HR data; least-privilege roles for HR, IT, managers.",
    compliance: "Audit trail of access grants (internal policy).",
    availabilitySla: "Business hours, 99.5% (target, to confirm)",
    uiFlexibility: "Medium",
    processComplexity: "High",
    relationalData: "High",
    makerSkills: "High",
    proDevSkills: "Medium",
    desiredLaunch: "2027-07-30",
    dependencyTeams: "HRIS team (Workday mock owner), ITSM team (ServiceNow mock owner), Security",
    stakeholders: [
      { id: "onb-s1", name: "HR operations lead", role: "Business owner", interest: "Day-one readiness" },
      { id: "onb-s2", name: "IT service desk manager", role: "Fulfilment", interest: "Clean requests" },
      { id: "onb-s3", name: "Hiring manager persona", role: "User", interest: "Simple checklist" },
      { id: "onb-s4", name: "Information security", role: "Reviewer", interest: "Least privilege" },
      { id: "onb-s5", name: "HRIS integration owner", role: "Dependency", interest: "API usage" },
    ],
    systems: [
      { id: "sys-wd", name: "Workday (mock)", kind: "Workday", ownerTeam: "HRIS team", connector: "Unknown", direction: "Bidirectional", novelty: 2, sandboxAvailable: "Unknown", authModel: "Service identity via Entra ID (to confirm)", notes: "Tenant connector availability and API scopes unconfirmed." },
      { id: "sys-sn", name: "ServiceNow (mock)", kind: "ServiceNow", ownerTeam: "ITSM team", connector: "Premium", direction: "Outbound", novelty: 1, sandboxAvailable: "Yes", authModel: "Integration user / OAuth (to confirm)", notes: "Catalog item for access requests exists in mock." },
    ],
    entities: [
      { id: "onb-e1", name: "New hire", records: 3000, growthPerYear: 1500, retentionYears: 7, sensitivity: "Confidential", owner: "HR" },
      { id: "onb-e2", name: "Onboarding task", records: 60000, growthPerYear: 30000, retentionYears: 3, sensitivity: "Internal", owner: "HR" },
      { id: "onb-e3", name: "Equipment request", records: null, growthPerYear: null, retentionYears: null, sensitivity: "Unknown", owner: "Facilities" },
    ],
  };
  p.stories = [
    story("onb-1", "ON-201", "Receive new hire from Workday", "As HR I want new hires created automatically from Workday so that no manual entry is needed. Reject duplicate employee IDs (unique).", gwt("onb-1", [
      ["a hire is finalised in Workday", "the daily sync runs", "an onboarding case is created with hire details"],
      ["an employee ID already exists", "the sync runs", "no duplicate is created and the record is logged for review"],
    ]), { integrationIds: ["sys-wd"], automation: "scheduled", serverRules: 2, newEntities: 1 }, { dataVolume: 1 }),
    story("onb-2", "ON-202", "HR onboarding case dashboard", "As HR I want a dashboard of cases by start date and readiness so that I can intervene early.", gwt("onb-2", [
      ["cases exist", "I open the dashboard", "I see cases grouped by start week with readiness percentage"],
      ["I am an HR partner for a region", "I open the dashboard", "I only see cases for my region"],
    ]), { screens: 2, fields: 14, reports: 1, newEntities: 1 }, { permissions: 2 }),
    story("onb-3", "ON-203", "Create IT access request in ServiceNow", "As IT I want access requests created in ServiceNow when the manager confirms role access so that fulfilment is tracked.", gwt("onb-3", [
      ["the manager confirms required access", "the case is saved", "a request is created in ServiceNow and its number stored"],
      ["ServiceNow is unavailable", "the request fails", "the flow retries and alerts the support queue after 3 failures"],
    ]), { integrationIds: ["sys-sn"], automation: "orchestration", serverRules: 1 }, { branching: 1 }),
    story("onb-4", "ON-204", "Hiring manager checklist", "As a hiring manager I want a checklist with required items before day one so that nothing is missed. Notify me of overdue items.", gwt("onb-4", [
      ["the checklist is open", "I mark items complete", "progress updates immediately"],
      ["a required item is incomplete", "I try to confirm readiness", "I see which items are required"],
      ["the start date is within 5 days", "items are open", "I receive a reminder"],
    ]), { screens: 1, fields: 10, clientRules: 4, submit: true, automation: "notify" }),
    story("onb-5", "ON-205", "Equipment request approval", "As a manager I want to request equipment and have it approved by the appropriate approver etc.", free("onb-5", ["Requests above budget threshold route to director.", "Approved requests create a facilities task."]), { screens: 1, fields: 6, clientRules: 2, submit: true, automation: "approval", serverRules: 1 }),
    story("onb-6", "ON-206", "Day-one reminders", "As HR I want reminders sent to hire, manager and IT 3 days before start so that everyone is prepared.", gwt("onb-6", [["a start date is 3 business days away", "the scheduled job runs", "reminders are sent to hire, manager and IT"]]), { automation: "scheduled" }),
    story("onb-7", "ON-207", "Status sync back to Workday", "As HR I want onboarding completion written back to Workday so that the HR record is complete.", gwt("onb-7", [["all tasks are complete", "the sync runs", "the onboarding status in Workday is set to complete"]]), { integrationIds: ["sys-wd"], automation: "scheduled" }),
    story("onb-8", "ON-208", "Audit trail & compliance view", "As security I want an audit view of who granted which access and when so that reviews are evidence-based.", gwt("onb-8", [
      ["access was granted", "I open the audit view", "I see grantor, timestamp and request number"],
      ["I am not in the security role", "I open the audit view", "access is denied"],
    ]), { screens: 1, fields: 8, serverRules: 2 }, { permissions: 2, quality: 2 }),
  ];
  p.raid = [
    { id: "onb-r1", type: "Risk", title: "Workday API scopes not approved in time", description: "HRIS team must approve API access; mock today.", owner: "HRIS integration owner", dueDate: "2027-03-15", status: "Open", priority: "High", probability: 0.4, impactHours: 60, coveredInTaskRange: false, blocker: false, storyIds: ["onb-1", "onb-7"] },
    { id: "onb-r2", type: "Risk", title: "ServiceNow catalog variables change during build", description: "Mapping rework.", owner: "IT service desk manager", dueDate: "2027-04-01", status: "Open", priority: "Medium", probability: 0.3, impactHours: 24, coveredInTaskRange: true, storyIds: ["onb-3"] },
    { id: "onb-r3", type: "Risk", title: "Equipment approval thresholds undefined", description: "Policy not documented.", owner: "HR operations lead", dueDate: "2027-02-20", status: "Open", priority: "Medium", probability: 0.5, impactHours: 12, coveredInTaskRange: false, storyIds: ["onb-5"] },
    { id: "onb-d1", type: "Dependency", title: "Workday sandbox & integration identity", description: "Sandbox tenant and service identity from HRIS team.", owner: "PM", externalTeam: "HRIS team", leadTimeDays: 15, raisedAtGate: "G0", systemId: "sys-wd", dueDate: "", status: "Open", priority: "High", blocker: true, storyIds: ["onb-1", "onb-7"] },
    { id: "onb-d2", type: "Dependency", title: "ServiceNow integration user & catalog access", description: "ITSM team provides integration account in sandbox.", owner: "PM", externalTeam: "ITSM team", leadTimeDays: 10, raisedAtGate: "G1", systemId: "sys-sn", dueDate: "", status: "Open", priority: "Medium", storyIds: ["onb-3"] },
    { id: "onb-d3", type: "Dependency", title: "Change advisory board approval", description: "CAB slot for production release.", owner: "PM", externalTeam: "Change management", leadTimeDays: 5, raisedAtGate: "G5", blocksGate: "G6", dueDate: "", status: "Open", priority: "Medium", storyIds: [] },
    { id: "onb-d4", type: "Dependency", title: "DLP policy exception review for Workday connector", description: "Connector classification in DLP policy unknown.", owner: "Platform admin team", externalTeam: "Platform governance", leadTimeDays: 12, raisedAtGate: "G1", blocksGate: "G3", dueDate: "", status: "Open", priority: "High", blocker: true, storyIds: [] },
    { id: "onb-a1", type: "Assumption", title: "Managed environments available for UAT and PROD", description: "Required for pipelines targets (per source) — confirm with admin.", owner: "Platform admin team", dueDate: "2027-02-01", status: "Open", priority: "High", storyIds: [] },
    { id: "onb-x1", type: "Decision", title: "Dataverse chosen as system of record for onboarding cases", description: "Workday remains source of truth for worker data.", owner: "Technical lead A", dueDate: "2027-02-10", status: "Accepted", priority: "High", storyIds: [] },
  ];
  p.raid.push(...clarificationsFrom(p.stories, "HR operations lead", "2027-03-05"));
  p.cost = baseCost(
    [
      { id: "onb-l1", label: "Existing premium user licenses (HR & IT makers/users)", category: "User license", status: "Covered", quantity: 150, unitCostMonthly: null, priceDate: "", rateSource: "Tenant inventory (manual input)", verifyOwner: "Licensing desk", notes: "Confirm assignment to HR partners." },
      { id: "onb-l2", label: "Additional premium licenses for hiring managers", category: "User license", status: "Incremental", quantity: 300, unitCostMonthly: 12, priceDate: "2026-12-01", rateSource: "ILLUSTRATIVE demo value — replace with your agreement price", verifyOwner: "Licensing desk", notes: "Alternative: pay-as-you-go per environment — compare." },
      { id: "onb-l3", label: "Process capacity for unattended sync flows", category: "Capacity", status: "Unknown", quantity: 2, unitCostMonthly: null, priceDate: "", rateSource: "TBC", verifyOwner: "Licensing desk", notes: "Service-account flows are not assumed covered by app licenses." },
      { id: "onb-l4", label: "Dataverse database capacity (GB)", category: "Storage", status: "Incremental", quantity: 5, unitCostMonthly: 30, priceDate: "2026-12-01", rateSource: "ILLUSTRATIVE demo value", verifyOwner: "Platform admin team", notes: "Only if tenant pool is insufficient." },
      { id: "onb-l5", label: "Workday integration middleware (if required)", category: "Third party", status: "ThirdParty", quantity: 1, unitCostMonthly: null, priceDate: "", rateSource: "TBC", verifyOwner: "HRIS team", notes: "Depends on connector availability." },
    ],
    { users: 1200, transactionsPerUserPerDay: 1.5, requestsPerTransaction: 30, scheduledRunsPerDay: 48, requestsPerScheduledRun: 400, peakFactor: 2.5, dataverseGbRequired: 4, dataverseGbAvailable: null },
  );
  p.plan = { ...p.plan, startDate: "2027-03-01", targetDate: "2027-07-30", priority: 2, team: team([["r-pm-a", 40], ["r-ba-b", 100], ["r-lead-a", 25], ["r-ux-a", 50], ["r-dev-a", 50], ["r-dev-c", 100], ["r-qa-b", 100], ["r-devops-a", 25], ["r-sup-a", 50], ["r-biz", 20]]) };
  return p;
}

/* ---------------- Demo 3: complex Code App with Dataverse ---------------- */

function operations(): Project {
  const p = baseProject("p-ops", "Operations insight & case workflow", "OPS-03");
  p.description = "Complex scenario: bespoke analytics + case workflow on Dataverse. Expected recommendation: Power Apps code app (verify environment and licensing).";
  p.intake = {
    ...p.intake,
    businessProblem: "Operations analysts triage supplier cases across ERP extracts and spreadsheets with no shared risk view.",
    outcomes: "Unified case workspace with risk scoring, SLA tracking and drill-down analytics.",
    scope: "Case workspace, triage rules, ERP supplier sync (mock SAP), risk score API (mock), analytics, escalations, SLA alerts, documents, RBAC & masking, bulk reassignment, history migration.",
    outOfScope: "Supplier portal for external users; ERP write-back.",
    asIs: "Weekly ERP extract → spreadsheets → email escalations.",
    toBe: "Near-real-time case workspace on Dataverse with scheduled ERP sync and on-demand risk scoring.",
    successMetrics: "Case cycle time −30%; SLA breaches visible within 1 hour.",
    criticality: "High",
    userCount: 2500,
    concurrentUsers: 400,
    geographies: "Global",
    timeZones: "UTC-08:00 to UTC+08:00",
    devices: "Desktop, large monitors",
    externalUsers: "No",
    offlineRequired: "No",
    security: "Confidential supplier data; field-level masking for financial values.",
    compliance: "Data residency in-region (to confirm); 7-year retention for case history.",
    availabilitySla: "99.9% business hours (target, to confirm)",
    technicalConstraints: "React/TypeScript preferred by engineering; code apps must be enabled in target environments.",
    uiFlexibility: "High",
    processComplexity: "High",
    relationalData: "High",
    makerSkills: "Medium",
    proDevSkills: "High",
    desiredLaunch: "2027-10-29",
    dependencyTeams: "ERP team (SAP mock), Data science (risk API mock), Security, Records management",
    stakeholders: [
      { id: "ops-s1", name: "Operations director", role: "Sponsor", interest: "Cycle time" },
      { id: "ops-s2", name: "Operations analyst persona", role: "Primary user", interest: "One workspace" },
      { id: "ops-s3", name: "ERP integration owner", role: "Dependency", interest: "API load" },
      { id: "ops-s4", name: "Data science lead", role: "Dependency", interest: "Risk model use" },
      { id: "ops-s5", name: "Records manager", role: "Compliance", interest: "Retention" },
      { id: "ops-s6", name: "Security architect", role: "Reviewer", interest: "Masking" },
    ],
    systems: [
      { id: "sys-sap", name: "SAP ERP (mock)", kind: "SAP", ownerTeam: "ERP team", connector: "Premium", direction: "Inbound", novelty: 2, sandboxAvailable: "Unknown", authModel: "On-premises data gateway + service account (to confirm)", notes: "Gateway and network path unconfirmed." },
      { id: "sys-risk", name: "Risk scoring API (mock)", kind: "CustomAPI", ownerTeam: "Data science", connector: "Custom", direction: "Outbound", novelty: 2, sandboxAvailable: "Yes", authModel: "Entra ID app registration (to confirm)", notes: "Rate limit and pagination unknown." },
      { id: "sys-sp", name: "SharePoint document library", kind: "SharePoint", ownerTeam: "Records management", connector: "Standard", direction: "Bidirectional", novelty: 0, sandboxAvailable: "Yes", authModel: "Delegated user", notes: "" },
    ],
    entities: [
      { id: "ops-e1", name: "Case", records: 750000, growthPerYear: 200000, retentionYears: 7, sensitivity: "Confidential", owner: "Operations" },
      { id: "ops-e2", name: "Case event", records: 5000000, growthPerYear: 1500000, retentionYears: 7, sensitivity: "Internal", owner: "Operations" },
      { id: "ops-e3", name: "Supplier", records: 20000, growthPerYear: 1000, retentionYears: 10, sensitivity: "Internal", owner: "ERP team" },
      { id: "ops-e4", name: "Risk score", records: null, growthPerYear: null, retentionYears: null, sensitivity: "Unknown", owner: "Data science" },
    ],
  };
  p.stories = [
    story("ops-1", "OI-301", "Case workspace", "As an analyst I want a case workspace with details, timeline and actions so that I can resolve cases in one place.", gwt("ops-1", [
      ["a case is open", "I edit priority and owner", "changes save and appear on the timeline"],
      ["required fields are empty", "I save", "inline errors list each missing field"],
      ["the amount exceeds my authority", "I approve", "the server rejects the change with a clear message"],
      ["I lose connectivity", "I save", "I see a retry option and no data is lost"],
    ]), { screens: 3, fields: 30, clientRules: 8, serverRules: 4, submit: true, newEntities: 2 }, { branching: 2, permissions: 2, quality: 1 }),
    story("ops-2", "OI-302", "Case triage rules", "As operations I want new cases triaged by rules so that high-risk cases are prioritised. Policy limits are authoritative server-side.", gwt("ops-2", [
      ["a new case arrives", "triage runs", "priority and queue are set by the rule table"],
      ["no rule matches", "triage runs", "the case goes to the default queue and is flagged"],
    ]), { serverRules: 6, automation: "orchestration" }, { branching: 2 }),
    story("ops-3", "OI-303", "SAP supplier sync", "As operations I want supplier master data synced nightly from SAP so that cases reference current suppliers.", gwt("ops-3", [
      ["supplier changes exist in SAP", "the nightly sync runs", "suppliers are upserted with paging"],
      ["the gateway is unavailable", "the sync runs", "the run fails safely and alerts support"],
    ]), { integrationIds: ["sys-sap"], automation: "scheduled", newEntities: 1 }, { dataVolume: 2 }),
    story("ops-4", "OI-304", "Risk score enrichment", "As an analyst I want each case scored by the risk API so that I can prioritise.", gwt("ops-4", [
      ["a case is created", "enrichment runs", "a score and reason codes are stored"],
      ["the API throttles", "enrichment runs", "requests back off and retry idempotently"],
    ]), { integrationIds: ["sys-risk"], automation: "orchestration", serverRules: 1 }, { branching: 1 }),
    story("ops-5", "OI-305", "Analytics overview", "As a director I want an overview of volumes, SLA and risk distribution so that I can steer the team.", gwt("ops-5", [
      ["data exists", "I open the overview", "four KPI views load within the agreed time"],
      ["I filter by region", "I apply", "all views update consistently"],
    ]), { screens: 2, reports: 4, fields: 6 }, { dataVolume: 2, quality: 1 }),
    story("ops-6", "OI-306", "Drill-down trend analysis", "As an analyst I want to drill from a KPI to the underlying cases.", gwt("ops-6", [["a KPI is shown", "I select a bar", "the filtered case list opens"]]), { screens: 1, reports: 2 }, { dataVolume: 2 }),
    story("ops-7", "OI-307", "Escalation approvals", "As a team lead I want escalations above threshold approved by the director.", gwt("ops-7", [
      ["an escalation exceeds threshold", "it is submitted", "the director receives an approval"],
      ["the approval times out after 48h", "no response", "it escalates to the deputy"],
    ]), { automation: "approval", screens: 1, fields: 5, clientRules: 2, submit: true }),
    story("ops-8", "OI-308", "SLA breach notifications", "As a team lead I want hourly checks for SLA breaches with alerts.", gwt("ops-8", [["a case is within 2 hours of breach", "the hourly check runs", "the owner and lead are alerted"]]), { automation: "scheduled" }, { dataVolume: 1 }),
    story("ops-9", "OI-309", "Case documents", "As an analyst I want to attach and view documents stored in SharePoint.", gwt("ops-9", [["a case is open", "I upload a file", "it is stored in the case folder and listed"]]), { integrationIds: ["sys-sp"], screens: 1, fields: 3, submit: true }),
    story("ops-10", "OI-310", "Role-based access & masking", "As security I want role-based access and masking of financial fields with audit.", gwt("ops-10", [
      ["I lack the finance role", "I view a case", "financial fields are masked"],
      ["I change a masked value", "I save", "the server rejects and audits the attempt"],
    ]), { serverRules: 3 }, { permissions: 2, quality: 2 }),
    story("ops-11", "OI-311", "Bulk case reassignment", "As a team lead I want to reassign many cases at once with validation.", gwt("ops-11", [["I select 50 cases", "I reassign to an analyst at capacity", "I'm warned and can override with a reason"]]), { screens: 1, fields: 4, clientRules: 3, serverRules: 2, submit: true }, { branching: 1 }),
    story("ops-12", "OI-312", "Historical case migration", "As records management I want 5 years of case history migrated so that analytics has trend data.", gwt("ops-12", [["history extracts are provided", "migration runs", "row counts and checksums reconcile"]]), { newEntities: 1 }, { migration: 2, dataVolume: 2 }),
    story("ops-13", "OI-313", "Supplier performance scorecard", "Scorecard for suppliers — metrics to be agreed, should be fast and user-friendly.", [], { screens: 1, reports: 1 }, {}, { priority: "Could" }),
  ];
  p.raid = [
    { id: "ops-r1", type: "Risk", title: "Code apps feature not enabled in target environments", description: "Requires admin enablement per environment (per source).", owner: "Platform admin team", dueDate: "2027-04-20", status: "Open", priority: "High", probability: 0.3, impactHours: 80, coveredInTaskRange: false, blocker: true, storyIds: [] },
    { id: "ops-r2", type: "Risk", title: "Data volume degrades analytics performance", description: "5M case events.", owner: "Technical lead B", dueDate: "2027-05-15", status: "Open", priority: "High", probability: 0.35, impactHours: 60, coveredInTaskRange: false, storyIds: ["ops-5", "ops-6"] },
    { id: "ops-r3", type: "Risk", title: "Risk API pagination/throttling undocumented", description: "May need redesign.", owner: "Data science lead", dueDate: "2027-05-01", status: "Open", priority: "Medium", probability: 0.4, impactHours: 30, coveredInTaskRange: true, storyIds: ["ops-4"] },
    { id: "ops-r4", type: "Risk", title: "Migration data quality issues", description: "Legacy extracts inconsistent.", owner: "Records manager", dueDate: "2027-06-01", status: "Open", priority: "Medium", probability: 0.5, impactHours: 40, coveredInTaskRange: false, storyIds: ["ops-12"] },
    { id: "ops-d1", type: "Dependency", title: "On-premises data gateway & SAP service account", description: "Network and gateway path for SAP (mock).", owner: "PM", externalTeam: "ERP team / Network", leadTimeDays: 20, raisedAtGate: "G0", systemId: "sys-sap", dueDate: "", status: "Open", priority: "High", blocker: true, storyIds: ["ops-3"] },
    { id: "ops-d2", type: "Dependency", title: "Risk API app registration & consent", description: "Entra ID app registration approval.", owner: "PM", externalTeam: "Identity team", leadTimeDays: 10, raisedAtGate: "G1", systemId: "sys-risk", dueDate: "", status: "Open", priority: "Medium", storyIds: ["ops-4"] },
    { id: "ops-d3", type: "Dependency", title: "Security architecture review slot", description: "Monthly board.", owner: "Technical lead B", externalTeam: "Security architecture board", leadTimeDays: 10, raisedAtGate: "G1", blocksGate: "G2", dueDate: "", status: "Open", priority: "High", storyIds: [] },
    { id: "ops-d4", type: "Dependency", title: "Change advisory board approval", description: "Production release window.", owner: "PM", externalTeam: "Change management", leadTimeDays: 5, raisedAtGate: "G5", blocksGate: "G6", dueDate: "", status: "Open", priority: "Medium", storyIds: [] },
    { id: "ops-a1", type: "Assumption", title: "React/Tailwind build output is compatible with the code apps runtime", description: "Validate with a spike before build (unverified).", owner: "Technical lead B", dueDate: "2027-04-30", status: "Open", priority: "High", storyIds: [] },
  ];
  p.raid.push(...clarificationsFrom(p.stories, "Operations director", "2027-04-23"));
  p.hypercare = { ...p.hypercare, weeks: 3, dailySupportHours: { SUPPORT: 6, DEV: 4, QA: 2, ARCH: 1 }, expectedIncidentsPerWeek: 8, hoursPerIncident: 4 };
  p.cost = baseCost(
    [
      { id: "ops-l1", label: "Existing premium user licenses (operations analysts)", category: "User license", status: "Covered", quantity: 600, unitCostMonthly: null, priceDate: "", rateSource: "Tenant inventory (manual input)", verifyOwner: "Licensing desk", notes: "" },
      { id: "ops-l2", label: "Additional premium licenses for remaining users", category: "User license", status: "Incremental", quantity: 1900, unitCostMonthly: null, priceDate: "", rateSource: "TBC — quote requested", verifyOwner: "Licensing desk", notes: "Compare per-user vs pay-as-you-go." },
      { id: "ops-l3", label: "Dataverse database capacity (GB)", category: "Storage", status: "Incremental", quantity: 40, unitCostMonthly: 30, priceDate: "2026-12-01", rateSource: "ILLUSTRATIVE demo value", verifyOwner: "Platform admin team", notes: "Case events drive storage." },
      { id: "ops-l4", label: "Azure (gateway VM, monitoring)", category: "Azure", status: "Incremental", quantity: 1, unitCostMonthly: 450, priceDate: "2026-12-01", rateSource: "ILLUSTRATIVE demo value", verifyOwner: "Cloud platform team", notes: "" },
      { id: "ops-l5", label: "Risk API hosting (data science)", category: "Third party", status: "ThirdParty", quantity: 1, unitCostMonthly: null, priceDate: "", rateSource: "TBC", verifyOwner: "Data science lead", notes: "Cross-charge model unknown." },
    ],
    { users: 2500, transactionsPerUserPerDay: 20, requestsPerTransaction: 40, scheduledRunsPerDay: 26, requestsPerScheduledRun: 5000, peakFactor: 2, entitlementPerUserPerDay: 40000, nonLicensedPoolPerDay: null, dataverseGbRequired: 38, dataverseGbAvailable: 20 },
  );
  p.plan = { ...p.plan, startDate: "2027-04-05", targetDate: "2027-10-29", priority: 4, team: team([["r-pm-b", 60], ["r-ba-c", 50], ["r-lead-b", 70], ["r-ux-a", 20], ["r-dev-e", 100], ["r-dev-f", 100], ["r-qa-c", 100], ["r-devops-a", 35], ["r-sup-b", 75], ["r-biz", 20]]) };
  return p;
}

/* ---------------- Demo 4: exact 1,000 base person-hour WBS ---------------- */

type Row = [key: string, name: string, phase: Phase, role: Role, weight: number, preds: string[], opts?: { max?: number; loe?: boolean; window?: number; entry?: GateId | null; exit?: GateId | null }];

const ROWS_1000: Row[] = [
  ["w01", "Kickoff preparation & session", "PM", "PM", 12, [], { entry: null, exit: "G0" }],
  ["w02", "Stakeholder interviews", "DISCOVERY", "BA", 24, []],
  ["w03", "AS-IS / TO-BE process mapping", "DISCOVERY", "BA", 32, ["w02"]],
  ["w04", "Requirements workshops", "DISCOVERY", "BA", 40, ["w02"]],
  ["w05", "Architect participation in workshops", "DISCOVERY", "ARCH", 16, ["w02"]],
  ["w06", "BRD / FRD and use cases", "DISCOVERY", "BA", 40, ["w03", "w04"]],
  ["w07", "Data inventory & NFRs", "DISCOVERY", "BA", 16, ["w04"]],
  ["w08", "Requirements review & approval", "DISCOVERY", "BA", 8, ["w06", "w07"]],
  ["w60", "PM governance — discovery", "DISCOVERY", "PM", 14, [], { loe: true }],
  ["w09", "Environment, license & capacity assessment", "ARCHITECTURE", "ARCH", 8, [], { entry: "G0" }],
  ["w10", "Architecture options & ADRs", "ARCHITECTURE", "ARCH", 24, [], { entry: "G0" }],
  ["w11", "High-level design (HLD)", "ARCHITECTURE", "ARCH", 32, ["w10"]],
  ["w12", "Data model design", "ARCHITECTURE", "ARCH", 16, ["w10"]],
  ["w13", "Integration design (ServiceNow mock)", "ARCHITECTURE", "ARCH", 16, ["w11"]],
  ["w14", "Identity, security & DLP design", "ARCHITECTURE", "ARCH", 16, ["w11"]],
  ["w15", "Architecture & security review", "ARCHITECTURE", "ARCH", 8, ["w12", "w13", "w14"]],
  ["w61", "PM governance — architecture", "ARCHITECTURE", "PM", 8, [], { loe: true }],
  ["w16", "Wireframes & clickable prototype", "DESIGN", "BA", 24, []],
  ["w17", "LLD / technical design", "DESIGN", "ARCH", 24, []],
  ["w18", "Test strategy & approach", "DESIGN", "QA", 16, []],
  ["w19", "Business design sign-off", "DESIGN", "BA", 4, ["w16", "w17"]],
  ["w62", "PM governance — design", "DESIGN", "PM", 6, [], { loe: true }],
  ["w20", "Solution, publisher & environment setup", "BUILD", "ARCH", 12, [], { entry: "G2" }],
  ["w21", "Shared components & theme", "BUILD", "DEV", 32, ["w20"], { entry: "G2" }],
  ["w22", "Dataverse tables & security roles", "BUILD", "DEV", 40, ["w20"]],
  ["w23", "Request intake screens", "BUILD", "DEV", 60, ["w21", "w22"], { max: 2 }],
  ["w24", "Approval flow", "BUILD", "DEV", 48, ["w22"]],
  ["w25", "Notifications", "BUILD", "DEV", 24, ["w24"]],
  ["w26", "ServiceNow (mock) integration", "BUILD", "DEV", 64, ["w22"]],
  ["w27", "Reporting views", "BUILD", "DEV", 40, ["w22"]],
  ["w28", "Role-based access configuration", "BUILD", "DEV", 24, ["w22"]],
  ["w29", "Unit tests", "BUILD", "DEV", 40, ["w23", "w24", "w25", "w26", "w27"]],
  ["w30", "Peer / code review (lead)", "BUILD", "ARCH", 24, [], { loe: true }],
  ["w31", "BA clarification support during build", "BUILD", "BA", 24, [], { loe: true }],
  ["w63", "PM governance — build", "BUILD", "PM", 30, [], { loe: true }],
  ["w32", "Test case design traced to AC", "TEST", "QA", 40, [], { entry: "G3" }],
  ["w33", "SIT execution", "TEST", "QA", 48, ["w32", "w45"]],
  ["w34", "Regression testing", "TEST", "QA", 24, ["w33"]],
  ["w35", "Accessibility testing", "TEST", "QA", 12, ["w45"]],
  ["w36", "Defect remediation (buffer, once)", "TEST", "DEV", 48, ["w33"], { max: 2 }],
  ["w37", "Defect retest", "TEST", "QA", 16, ["w36"]],
  ["w38", "UAT preparation", "TEST", "BA", 16, []],
  ["w39", "UAT support & triage", "TEST", "BA", 16, ["w38", "w46"]],
  ["w40", "Business UAT execution", "TEST", "BUSINESS", 24, ["w38", "w46"]],
  ["w41", "UAT business sign-off", "TEST", "BUSINESS", 4, ["w40", "w39", "w37", "w34"]],
  ["w64", "PM governance — testing", "TEST", "PM", 14, [], { loe: true }],
  ["w42", "Pipelines, connection references & env variables", "ALM", "DEVOPS", 16, [], { entry: "G2", exit: "G4" }],
  ["w45", "Deploy to QA/SIT + smoke", "ALM", "DEVOPS", 4, ["w42"], { entry: "G4", exit: "G5" }],
  ["w46", "Deploy to UAT + smoke", "ALM", "DEVOPS", 4, ["w34"], { entry: "G4", exit: "G5" }],
  ["w47", "Deployment runbook, backup & rollback", "ALM", "DEVOPS", 8, [], { entry: "G4" }],
  ["w48", "Change approval package", "ALM", "PM", 4, ["w47"], { entry: "G4" }],
  ["w49", "Production deployment", "ALM", "DEVOPS", 6, ["w48"]],
  ["w50", "Production verification", "ALM", "QA", 4, ["w49"]],
  ["w51", "Admin guide", "KT", "ARCH", 8, []],
  ["w52", "User guide", "KT", "BA", 12, []],
  ["w53", "Support guide & runbook", "KT", "DEVOPS", 10, []],
  ["w54", "KT sessions (delivery)", "KT", "ARCH", 8, ["w51", "w53"], { entry: "G5" }],
  ["w55", "KT sessions (support attendance)", "KT", "SUPPORT", 8, ["w51", "w53"], { entry: "G5" }],
  ["w56", "Support team acceptance", "KT", "SUPPORT", 4, [], { entry: "G6", exit: "G7" }],
  ["w57", "Hypercare support coverage", "HYPERCARE", "SUPPORT", 30, [], { window: 10 }],
  ["w58", "Hypercare incident fixes & retest", "HYPERCARE", "DEV", 24, [], { window: 10 }],
  ["w65", "PM governance — hypercare", "HYPERCARE", "PM", 4, [], { loe: true }],
  ["w59", "Project closeout & lessons learned", "PM", "PM", 8, [], { entry: "G7", exit: "G8" }],
];

/** Normalise weights to integers summing to EXACTLY `target` using largest-remainder rounding. */
export function normaliseToTotal(weights: number[], target: number): number[] {
  const total = weights.reduce((s, w) => s + w, 0);
  const raw = weights.map((w) => (w / total) * target);
  const floors = raw.map(Math.floor);
  let rem = target - floors.reduce((s, v) => s + v, 0);
  const order = raw.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const o of order) {
    if (rem <= 0) break;
    floors[o.i]! += 1;
    rem--;
  }
  return floors;
}

function sample1000(): Project {
  const p = baseProject("p-1000", "Sample: 1,000-hour WBS (Jan 15, 2027 start)", "S1K-04");
  p.description = "Seeded manual WBS totalling exactly 1,000 base person-hours (PERT expected) to demonstrate effort vs calendar duration.";
  p.estimate = { ...p.estimate, useManualWbsOnly: true, includeSdlc: false, managementContingencyPct: 10 };
  p.intake = {
    ...p.intake,
    businessProblem: "Reference sample for planning: request intake, approval, ServiceNow (mock) integration and reporting.",
    userCount: 600,
    concurrentUsers: 60,
    criticality: "Medium",
    stakeholders: [
      { id: "s1k-s1", name: "Business owner persona", role: "Sponsor", interest: "On-time delivery" },
      { id: "s1k-s2", name: "Support lead persona", role: "Operations", interest: "Clean handover" },
    ],
    systems: [{ id: "sys-sn-s", name: "ServiceNow (mock)", kind: "ServiceNow", ownerTeam: "ITSM team", connector: "Premium", direction: "Outbound", novelty: 1, sandboxAvailable: "Yes", authModel: "Integration user (to confirm)", notes: "" }],
  };
  const hours = normaliseToTotal(ROWS_1000.map((r) => r[4]), 1000);
  p.manualTasks = ROWS_1000.map(([key, name, phase, role, , preds, opts], i): ManualTask => {
    const m = hours[i]!;
    const d = m * 0.2; // symmetric range → PERT expected equals most likely exactly
    return {
      id: `mt-${key}`,
      key,
      name,
      phase,
      role,
      omp: { o: m - d, m, p: m + d },
      predecessorKeys: preds,
      maxAssignees: opts?.max ?? 1,
      loe: opts?.loe,
      windowDays: opts?.window,
      entryGate: opts?.entry,
      exitGate: opts?.exit,
    };
  });
  p.raid = [
    { id: "s1k-d1", type: "Dependency", title: "ServiceNow integration user in sandbox", description: "", owner: "PM", externalTeam: "ITSM team", leadTimeDays: 10, raisedAtGate: "G1", blocksGate: "G3", dueDate: "", status: "Open", priority: "Medium", storyIds: [] },
    { id: "s1k-d2", type: "Dependency", title: "Change advisory board approval", description: "", owner: "PM", externalTeam: "Change management", leadTimeDays: 5, raisedAtGate: "G5", blocksGate: "G6", dueDate: "", status: "Open", priority: "Medium", storyIds: [] },
    { id: "s1k-r1", type: "Risk", title: "Business SMEs unavailable during UAT window", description: "Quarter-end conflicts.", owner: "Business owner persona", dueDate: "2027-05-01", status: "Open", priority: "Medium", probability: 0.3, impactHours: 40, coveredInTaskRange: false, storyIds: [] },
  ];
  p.cost = baseCost([{ id: "s1k-l1", label: "Existing premium licenses", category: "User license", status: "Covered", quantity: 600, unitCostMonthly: null, priceDate: "", rateSource: "Tenant inventory", verifyOwner: "Licensing desk", notes: "" }], { users: 600 });
  p.plan = {
    ...p.plan,
    startDate: "2027-01-15",
    targetDate: "2027-06-30",
    priority: 1,
    team: team([["r-pm-a", 50], ["r-ba-a", 100], ["r-lead-a", 80], ["r-dev-a", 100], ["r-dev-b", 100], ["r-qa-a", 100], ["r-devops-a", 25], ["r-sup-a", 40], ["r-biz", 20]]),
  };
  return p;
}

export function seedProjects(): Project[] {
  return [sample1000(), facilities(), onboarding(), operations()];
}

export function seedState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    projects: seedProjects(),
    resources: structuredClone(SEED_RESOURCES),
    settings: {
      catalog: structuredClone(DEFAULT_CATALOG),
      defaultRates: { ...DEFAULT_RATES },
      currency: "USD",
      historical: [],
      reducedMotion: false,
      highContrast: false,
    },
    activeProjectId: "p-1000",
  };
}

export function newProject(id: string, name: string): Project {
  const p = baseProject(id, name, `NEW-${id.slice(-4).toUpperCase()}`);
  p.isDemo = false;
  p.createdAt = new Date().toISOString();
  p.updatedAt = p.createdAt;
  p.audit = [{ id: `${id}-a0`, at: p.createdAt, area: "Project", message: "Project created." }];
  p.cost = baseCost([], {});
  p.plan = { ...p.plan, startDate: "2027-01-15", priority: 9, team: [] };
  return p;
}
