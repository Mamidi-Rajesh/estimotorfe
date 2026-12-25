import type { CatalogEntry, Complexity, OMP, Phase, Role, Technology } from "@/domain/types";

/**
 * ILLUSTRATIVE demo effort catalog.
 * These hours are configurable examples for the prototype. They are NOT Microsoft
 * guidance and NOT industry benchmarks. Calibrate them with your own anonymized actuals.
 * Values are hours PER UNIT, with Optimistic / Most likely / Pessimistic per complexity band.
 */

type Triple = [number, number, number];
const omp = ([o, m, p]: Triple): OMP => ({ o, m, p });

function e(
  id: string,
  name: string,
  category: string,
  technology: Technology | "ANY",
  phase: Phase,
  role: Role,
  unit: string,
  s: Triple,
  m: Triple,
  c: Triple,
  description = "",
): CatalogEntry {
  return {
    id,
    name,
    category,
    technology,
    phase,
    role,
    unit,
    hours: { Simple: omp(s), Medium: omp(m), Complex: omp(c) } as Record<Complexity, OMP>,
    description,
  };
}

/* UI implementation entries per UI technology. Canvas and Code Apps differ deliberately. */
const ui: CatalogEntry[] = [
  // Canvas (Power Fx)
  e("CANVAS.screen", "Canvas screen layout & navigation (Power Fx)", "UI", "CANVAS", "BUILD", "DEV", "screen", [3, 4, 6], [5, 7, 10], [8, 12, 16], "Containers, galleries/forms, navigation, responsive layout in Power Fx."),
  e("CANVAS.field", "Canvas control binding & field config", "UI", "CANVAS", "BUILD", "DEV", "field", [0.25, 0.4, 0.6], [0.4, 0.6, 1], [0.6, 1, 1.5]),
  e("CANVAS.rule", "Interactive validation (Power Fx)", "Validation", "CANVAS", "BUILD", "DEV", "rule", [0.5, 1, 2], [1, 2, 3], [2, 3, 5], "Client-side only; authoritative rules are estimated separately."),
  e("CANVAS.submit", "Submit / Patch with delegation-aware data write", "Data write", "CANVAS", "BUILD", "DEV", "story", [2, 3, 5], [3, 5, 8], [5, 8, 12], "Includes delegation review for large data sources."),
  e("CANVAS.error", "Failure path: IfError, notify & retry", "Error handling", "CANVAS", "BUILD", "DEV", "story", [1, 2, 3], [2, 3, 5], [3, 5, 8]),
  e("CANVAS.a11y", "Accessibility (labels, tab order, contrast) per screen", "Accessibility", "CANVAS", "BUILD", "DEV", "screen", [0.5, 1, 1.5], [1, 1.5, 2.5], [1.5, 2.5, 4]),
  e("CANVAS.unit", "Unit checks (Test Studio / Power Fx test cases)", "Unit test", "CANVAS", "BUILD", "DEV", "story", [1, 1.5, 2.5], [1.5, 2.5, 4], [2.5, 4, 6]),

  // Code Apps (React + TypeScript)
  e("CODEAPP.screen", "React view, route & layout (TypeScript)", "UI", "CODEAPP", "BUILD", "DEV", "screen", [4, 6, 8], [6, 9, 13], [10, 14, 20], "Component tree, state management, responsive styles."),
  e("CODEAPP.field", "Typed form field + state binding", "UI", "CODEAPP", "BUILD", "DEV", "field", [0.3, 0.5, 0.8], [0.5, 0.8, 1.2], [0.8, 1.2, 2]),
  e("CODEAPP.rule", "Client validation schema rule (TS)", "Validation", "CODEAPP", "BUILD", "DEV", "rule", [0.5, 1, 1.5], [1, 1.5, 2.5], [1.5, 2.5, 4], "Interactive only; server-side rule estimated separately."),
  e("CODEAPP.submit", "Connector/SDK call, typed models & mutation", "Data write", "CODEAPP", "BUILD", "DEV", "story", [3, 4, 6], [4, 6, 9], [6, 10, 14], "Generated service/model usage, loading states."),
  e("CODEAPP.error", "Failure path: error boundary, retry & toast", "Error handling", "CODEAPP", "BUILD", "DEV", "story", [1.5, 2, 3], [2, 3, 5], [3, 5, 8]),
  e("CODEAPP.a11y", "Accessibility (ARIA, focus, keyboard) per screen", "Accessibility", "CODEAPP", "BUILD", "DEV", "screen", [1, 1.5, 2], [1.5, 2, 3], [2, 3, 5]),
  e("CODEAPP.unit", "Unit tests (components / hooks)", "Unit test", "CODEAPP", "BUILD", "DEV", "story", [2, 3, 4], [3, 4, 6], [4, 6, 9]),

  // Model-driven
  e("MDA.screen", "Model-driven form / view / sitemap configuration", "UI", "MDA", "BUILD", "DEV", "screen", [1.5, 2, 3], [2, 3, 5], [3, 5, 8]),
  e("MDA.field", "Column placement & form field config", "UI", "MDA", "BUILD", "DEV", "field", [0.1, 0.2, 0.3], [0.2, 0.3, 0.5], [0.3, 0.5, 0.8]),
  e("MDA.rule", "Business rule / form script", "Validation", "MDA", "BUILD", "DEV", "rule", [0.5, 1, 1.5], [1, 2, 3], [2, 3, 5]),
  e("MDA.submit", "Command bar & save behaviour", "Data write", "MDA", "BUILD", "DEV", "story", [1, 1.5, 2], [1.5, 2.5, 4], [3, 4, 6]),
  e("MDA.error", "Failure path: form notifications & recovery", "Error handling", "MDA", "BUILD", "DEV", "story", [0.5, 1, 1.5], [1, 1.5, 2.5], [2, 3, 4]),
  e("MDA.a11y", "Accessibility review per form", "Accessibility", "MDA", "BUILD", "DEV", "screen", [0.3, 0.5, 1], [0.5, 1, 1.5], [1, 1.5, 2]),
  e("MDA.unit", "Unit checks (rules / scripts)", "Unit test", "MDA", "BUILD", "DEV", "story", [0.5, 1, 2], [1, 2, 3], [2, 3, 5]),

  // Power Pages
  e("PAGES.screen", "Power Pages web page, list & form", "UI", "PAGES", "BUILD", "DEV", "screen", [3, 4, 6], [4, 6, 9], [7, 10, 14]),
  e("PAGES.field", "Basic/multistep form field config", "UI", "PAGES", "BUILD", "DEV", "field", [0.2, 0.3, 0.5], [0.3, 0.5, 0.8], [0.5, 0.8, 1.2]),
  e("PAGES.rule", "Client validation (form metadata / JS)", "Validation", "PAGES", "BUILD", "DEV", "rule", [0.5, 1, 1.5], [1, 1.5, 2.5], [1.5, 2.5, 4]),
  e("PAGES.submit", "Table permissions & submit configuration", "Data write", "PAGES", "BUILD", "DEV", "story", [2, 3, 4], [3, 4, 6], [5, 7, 10]),
  e("PAGES.error", "Failure path & user messaging", "Error handling", "PAGES", "BUILD", "DEV", "story", [1, 1.5, 2], [1.5, 2, 3], [2, 3, 5]),
  e("PAGES.a11y", "Accessibility per page (external users)", "Accessibility", "PAGES", "BUILD", "DEV", "screen", [1, 1.5, 2], [1.5, 2, 3], [2, 3, 4]),
  e("PAGES.unit", "Unit checks", "Unit test", "PAGES", "BUILD", "DEV", "story", [1, 1.5, 2], [1.5, 2, 3], [2, 3, 5]),
];

const data: CatalogEntry[] = [
  e("DATAVERSE.entity", "Dataverse table, columns, relationships & role entries", "Data schema", "DATAVERSE", "BUILD", "DEV", "entity", [2, 3, 5], [4, 6, 9], [6, 10, 14]),
  e("SHAREPOINT.entity", "SharePoint list, columns & permissions", "Data schema", "SHAREPOINT", "BUILD", "DEV", "entity", [1, 1.5, 2.5], [2, 3, 4], [3, 5, 7]),
  e("SQL.entity", "SQL table, stored procedure & access", "Data schema", "SQL", "BUILD", "DEV", "entity", [3, 4, 6], [5, 7, 10], [8, 12, 16]),
  e("SERVER.rule", "Authoritative server-side rule (business rule / plug-in / constraint)", "Server validation", "DATAVERSE", "BUILD", "DEV", "rule", [1, 2, 3], [2, 4, 6], [4, 7, 10], "Backend enforcement so data stays valid regardless of client."),
  e("REPORT.view", "Report / dashboard view", "Reporting", "ANY", "BUILD", "DEV", "report", [3, 4, 6], [5, 7, 10], [8, 12, 18]),
];

const automation: CatalogEntry[] = [
  e("FLOW.notify", "Notification flow (trigger, compose, send)", "Automation", "FLOW", "BUILD", "DEV", "flow", [2, 3, 5], [3, 5, 8], [5, 8, 12]),
  e("FLOW.approval", "Approval flow (stages, conditions, timeouts)", "Automation", "FLOW", "BUILD", "DEV", "flow", [4, 6, 9], [6, 9, 12], [10, 14, 20]),
  e("FLOW.scheduled", "Scheduled flow (recurrence, pagination, batching)", "Automation", "FLOW", "BUILD", "DEV", "flow", [3, 5, 7], [5, 8, 12], [8, 12, 18]),
  e("FLOW.orchestration", "Orchestration flow (child flows, error scopes)", "Automation", "FLOW", "BUILD", "DEV", "flow", [6, 8, 12], [8, 12, 18], [14, 20, 28]),
];

const integration: CatalogEntry[] = [
  e("INT.setup", "Integration foundation per system (auth, connection ref, throttling, retries, pagination, idempotency)", "Integration", "CONNECTOR", "BUILD", "DEV", "system", [8, 12, 16], [12, 18, 26], [20, 28, 40], "Shared across stories that use the same system: counted once."),
  e("INT.mapping", "Integration mapping & connector actions (per story, per system)", "Integration", "CONNECTOR", "BUILD", "DEV", "integration", [4, 6, 8], [8, 12, 16], [16, 24, 40]),
  e("INT.test", "Integration scenario test (per story, per system)", "Integration test", "CONNECTOR", "TEST", "QA", "integration", [1.5, 2, 3], [2, 3, 5], [4, 6, 8]),
];

const storyCommon: CatalogEntry[] = [
  e("STORY.design", "Story design: field & validation spec, wireframe update", "Design", "ANY", "DESIGN", "UX", "story", [1, 1.5, 2], [2, 3, 4], [3, 5, 7]),
  e("STORY.review", "Peer / code review", "Review", "ANY", "BUILD", "ARCH", "story", [0.5, 1, 1.5], [1, 1.5, 2], [1.5, 2, 3]),
  e("QA.case", "Test case design traced to AC", "QA", "ANY", "TEST", "QA", "AC", [0.5, 0.75, 1], [0.75, 1, 1.5], [1, 1.5, 2.5]),
  e("QA.exec", "Functional test execution per AC", "QA", "ANY", "TEST", "QA", "AC", [0.5, 0.75, 1], [0.75, 1, 1.5], [1, 1.5, 2.5]),
  e("UAT.ac", "Business UAT execution per AC", "UAT", "ANY", "TEST", "BUSINESS", "AC", [0.25, 0.5, 0.75], [0.5, 0.75, 1], [0.75, 1, 1.5]),
  e("BA.ac", "Acceptance criteria refinement per story", "Requirements", "ANY", "DISCOVERY", "BA", "story", [0.5, 0.75, 1], [0.75, 1, 1.5], [1, 1.5, 2]),
];

/* Fixed (per-project) SDLC entries. The complexity band is chosen from project tier. */
const sdlc: CatalogEntry[] = [
  // A. Discovery
  e("A.interviews", "Stakeholder interviews (per stakeholder)", "Discovery", "GENERAL", "DISCOVERY", "BA", "stakeholder", [1.5, 2, 3], [2, 3, 4], [3, 4, 6]),
  e("A.process", "AS-IS / TO-BE process mapping", "Discovery", "GENERAL", "DISCOVERY", "BA", "project", [4, 6, 9], [8, 12, 16], [14, 20, 28]),
  e("A.workshops", "Requirements workshops (prep, facilitation, notes)", "Discovery", "GENERAL", "DISCOVERY", "BA", "project", [4, 6, 8], [8, 12, 16], [14, 20, 28]),
  e("A.workshops.arch", "Architect participation in workshops", "Discovery", "GENERAL", "DISCOVERY", "ARCH", "project", [2, 3, 4], [4, 6, 8], [6, 9, 12]),
  e("A.brd", "BRD / FRD and use cases", "Discovery", "GENERAL", "DISCOVERY", "BA", "project", [4, 6, 10], [10, 14, 20], [18, 26, 36]),
  e("A.data", "Data inventory & NFR capture", "Discovery", "GENERAL", "DISCOVERY", "BA", "project", [2, 3, 4], [3, 5, 7], [6, 8, 12]),
  e("A.trace", "Scope baseline & traceability matrix", "Discovery", "GENERAL", "DISCOVERY", "BA", "project", [1, 2, 3], [2, 3, 4], [3, 5, 7]),
  e("A.approval", "Requirements review & approval", "Discovery", "GENERAL", "DISCOVERY", "BA", "project", [1, 2, 3], [2, 3, 4], [3, 4, 6]),
  // B. Architecture
  e("B.env", "Environment, license & capacity assessment", "Architecture", "GENERAL", "ARCHITECTURE", "ARCH", "project", [2, 3, 4], [3, 5, 7], [5, 8, 12]),
  e("B.options", "Architecture options & decision records (ADRs)", "Architecture", "GENERAL", "ARCHITECTURE", "ARCH", "project", [3, 4, 6], [6, 8, 12], [10, 14, 20]),
  e("B.hld", "High-level design (HLD)", "Architecture", "GENERAL", "ARCHITECTURE", "ARCH", "project", [4, 6, 8], [8, 12, 16], [14, 20, 28]),
  e("B.datamodel", "Data model & ownership design", "Architecture", "GENERAL", "ARCHITECTURE", "ARCH", "project", [2, 3, 5], [4, 6, 9], [8, 12, 16]),
  e("B.integration", "Integration design (per system)", "Architecture", "GENERAL", "ARCHITECTURE", "ARCH", "system", [3, 4, 6], [4, 6, 9], [6, 10, 14]),
  e("B.security", "Identity, security, privacy & DLP design", "Architecture", "GENERAL", "ARCHITECTURE", "ARCH", "project", [3, 4, 6], [5, 7, 10], [8, 12, 16]),
  e("B.nfr", "Scalability, reliability & monitoring design", "Architecture", "GENERAL", "ARCHITECTURE", "ARCH", "project", [2, 3, 4], [3, 5, 7], [6, 8, 12]),
  e("B.review", "Security & architecture review", "Architecture", "GENERAL", "ARCHITECTURE", "ARCH", "project", [2, 3, 4], [3, 4, 6], [4, 6, 8]),
  // C. Design
  e("C.journeys", "User journeys", "Design", "GENERAL", "DESIGN", "UX", "project", [2, 3, 4], [3, 5, 7], [6, 8, 12]),
  e("C.wireframes", "Wireframes (per screen)", "Design", "GENERAL", "DESIGN", "UX", "screen", [1, 1.5, 2], [1.5, 2, 3], [2, 3, 4]),
  e("C.designsystem", "Design system, responsive & accessibility patterns", "Design", "GENERAL", "DESIGN", "UX", "project", [3, 4, 6], [5, 7, 10], [8, 12, 16]),
  e("C.prototype", "Clickable prototype", "Design", "GENERAL", "DESIGN", "UX", "project", [3, 4, 6], [5, 8, 12], [10, 14, 20]),
  e("C.lld", "LLD / technical design document", "Design", "GENERAL", "DESIGN", "ARCH", "project", [4, 6, 8], [6, 9, 13], [12, 16, 24]),
  e("C.testapproach", "Test strategy & approach", "Design", "GENERAL", "DESIGN", "QA", "project", [2, 3, 4], [3, 4, 6], [5, 7, 10]),
  e("C.signoff", "Business design sign-off", "Design", "GENERAL", "DESIGN", "BA", "project", [1, 1.5, 2], [1.5, 2, 3], [2, 3, 4]),
  // D. Build (fixed)
  e("D.repo", "Repository, solution & publisher setup", "Build setup", "GENERAL", "BUILD", "ARCH", "project", [2, 3, 4], [3, 4, 6], [4, 6, 8]),
  e("D.shared", "Shared components & theme", "Build setup", "GENERAL", "BUILD", "DEV", "project", [4, 6, 8], [6, 9, 12], [10, 14, 20]),
  e("D.codeapp", "Code app scaffolding, SDK init, auth & packaging", "Build setup", "CODEAPP", "BUILD", "DEV", "project", [6, 8, 12], [8, 12, 16], [12, 16, 24], "Only when a code app is chosen."),
  e("D.security", "Security roles & sharing configuration", "Build setup", "GENERAL", "BUILD", "DEV", "project", [2, 3, 5], [4, 6, 8], [6, 9, 12]),
  e("D.telemetry", "Telemetry, logging & exception monitoring", "Build setup", "GENERAL", "BUILD", "DEV", "project", [2, 3, 4], [3, 5, 7], [5, 8, 12]),
  // E. Test
  e("E.plan", "QA test plan", "Testing", "GENERAL", "TEST", "QA", "project", [3, 4, 6], [4, 6, 8], [6, 9, 12]),
  e("E.sit", "SIT cycle (per integrated system)", "Testing", "GENERAL", "TEST", "QA", "system", [3, 4, 6], [4, 6, 9], [6, 9, 14]),
  e("E.e2e", "End-to-end & regression testing", "Testing", "GENERAL", "TEST", "QA", "project", [3, 4, 6], [5, 7, 10], [8, 12, 16]),
  e("E.a11y", "Accessibility testing", "Testing", "GENERAL", "TEST", "QA", "project", [2, 3, 4], [3, 4, 6], [5, 7, 10]),
  e("E.security", "Role & security testing", "Testing", "GENERAL", "TEST", "QA", "project", [2, 3, 4], [3, 4, 6], [5, 7, 10]),
  e("E.perf", "Performance / load testing", "Testing", "GENERAL", "TEST", "QA", "project", [4, 6, 8], [6, 9, 12], [10, 14, 20], "Included only when criticality or concurrency warrants it."),
  e("E.uatprep", "UAT preparation (scripts, data, user access)", "Testing", "GENERAL", "TEST", "BA", "project", [3, 4, 6], [4, 6, 8], [6, 9, 12]),
  e("E.uatsupport", "UAT support & defect triage", "Testing", "GENERAL", "TEST", "BA", "project", [3, 4, 6], [5, 7, 10], [8, 12, 16]),
  e("E.signoff", "UAT business sign-off", "Testing", "GENERAL", "TEST", "BUSINESS", "project", [1, 1, 2], [1, 2, 3], [2, 3, 4]),
  // F. ALM
  e("F.env", "Environment strategy & provisioning requests (DEV/QA/UAT/PROD)", "ALM", "GENERAL", "ALM", "DEVOPS", "project", [2, 3, 5], [3, 5, 7], [5, 8, 12]),
  e("F.pipeline", "Pipelines, connection references & environment variables", "ALM", "GENERAL", "ALM", "DEVOPS", "project", [4, 6, 9], [6, 9, 12], [9, 12, 18]),
  e("F.source", "Source control & branching strategy", "ALM", "GENERAL", "ALM", "DEVOPS", "project", [1, 2, 3], [2, 3, 4], [3, 4, 6]),
  e("F.deployqa", "Deploy managed solution to QA/SIT + smoke checks", "ALM", "GENERAL", "ALM", "DEVOPS", "project", [1, 2, 3], [2, 3, 4], [3, 4, 6]),
  e("F.deployuat", "Deploy to UAT + smoke checks", "ALM", "GENERAL", "ALM", "DEVOPS", "project", [1, 2, 3], [2, 3, 4], [3, 4, 6]),
  e("F.runbook", "Deployment runbook, backup & rollback plan", "ALM", "GENERAL", "ALM", "DEVOPS", "project", [2, 3, 4], [3, 4, 6], [4, 6, 9]),
  e("F.migration", "Configuration / data migration", "ALM", "GENERAL", "ALM", "DEV", "project", [4, 6, 9], [8, 12, 16], [14, 20, 30], "Only when migration driver is set."),
  e("F.cab", "Change approval package", "ALM", "GENERAL", "ALM", "PM", "project", [1, 2, 3], [2, 3, 4], [3, 4, 6]),
  e("F.prod", "Production deployment", "ALM", "GENERAL", "ALM", "DEVOPS", "project", [2, 3, 4], [3, 4, 6], [4, 6, 8]),
  e("F.verify", "Production verification", "ALM", "GENERAL", "ALM", "QA", "project", [1, 2, 3], [2, 3, 4], [3, 4, 6]),
  // G. KT
  e("G.admin", "Admin guide", "Knowledge transfer", "GENERAL", "KT", "ARCH", "project", [2, 3, 4], [3, 5, 7], [5, 8, 12]),
  e("G.tdd", "Technical design document (as-built)", "Knowledge transfer", "GENERAL", "KT", "ARCH", "project", [3, 4, 6], [4, 6, 9], [8, 12, 16]),
  e("G.userguide", "Business / user guide", "Knowledge transfer", "GENERAL", "KT", "BA", "project", [2, 3, 5], [4, 6, 8], [6, 9, 12]),
  e("G.supportguide", "Support guide, operations runbook, known issues & troubleshooting", "Knowledge transfer", "GENERAL", "KT", "DEVOPS", "project", [2, 3, 5], [4, 6, 8], [6, 9, 12]),
  e("G.prep", "KT preparation", "Knowledge transfer", "GENERAL", "KT", "ARCH", "project", [1, 2, 3], [2, 3, 4], [3, 5, 7]),
  e("G.session", "Live KT sessions (delivery)", "Knowledge transfer", "GENERAL", "KT", "ARCH", "project", [2, 3, 4], [3, 4, 6], [4, 6, 9]),
  e("G.session.support", "Live KT sessions (support team attendance)", "Knowledge transfer", "GENERAL", "KT", "SUPPORT", "project", [2, 3, 4], [3, 4, 6], [4, 6, 9]),
  e("G.accept", "Support team acceptance", "Knowledge transfer", "GENERAL", "KT", "SUPPORT", "project", [1, 1.5, 2], [1, 2, 3], [2, 3, 4]),
  // I. PM fixed
  e("I.kickoff", "Kickoff preparation & session", "PM", "GENERAL", "PM", "PM", "project", [3, 4, 6], [4, 6, 8], [6, 8, 12]),
  e("I.closeout", "Project closeout & lessons learned", "PM", "GENERAL", "PM", "PM", "project", [2, 3, 4], [3, 4, 6], [4, 6, 8]),
];

export const DEFAULT_CATALOG: CatalogEntry[] = [...ui, ...data, ...automation, ...integration, ...storyCommon, ...sdlc];
