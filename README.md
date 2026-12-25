# Estimation Workbench — Power Platform estimation & resource planning (prototype)

A local-first, browser-only prototype that takes a Power Platform engagement from intake to a resource-loaded plan:

intake → requirements & discovery → architecture advice → complexity → granular WBS & effort → cost & consumption → RAID → role allocation → schedule → review/approval → export.

> **Demo only.** No backend, database, sign-in, tenant calls, Azure DevOps reads, AI services, integrations or deployment. All data is synthetic and lives in this browser's `localStorage`, which is **not** secure storage. Baseline hours, rates and holidays are illustrative. Not affiliated with or endorsed by Microsoft.

---

## Run it

Requires Node 18+ (tested on Node 24, npm 11).

```bash
npm install        # dependencies are listed below; nothing else is installed
npm run dev        # http://127.0.0.1:5179 (local only)
npm test           # 51 tests: engines, persistence, exports, page smoke + a11y basics
npm run build      # type-check + production bundle in dist/
npm run preview    # serve dist/ on http://127.0.0.1:5179
```

## Ten-minute walkthrough

1. **Portfolio dashboard** — four demo projects share one resource pool. Note the "shared-pool delay" column: lower-priority projects finish later than they would alone because capacity is already booked.
2. **Switch to "Sample: 1,000-hour WBS"** (project switcher, top bar). Its WBS totals exactly 1,000 person-hours and starts on 15 Jan 2027.
3. **Project planner** — earliest finish, target variance, cost, peak utilisation. The callout compares hours ÷ headcount against the dependency longest path and the levelled plan, and names bottlenecks. Explore the Gantt (week/day, expand phases, critical only), the utilisation heatmap, the weekly plan, RACI, gates and issues.
4. **Scenarios** (planner tab) — add a developer or move the start date, see the finish/cost change live, save, compare, apply.
5. **Resource pool** — change someone's availability or add leave; every project re-plans. The allocation matrix flags anyone above 100% across projects.
6. **Switch to "Employee onboarding"** — **Requirements** shows the ADO-style backlog, acceptance criteria, complexity drivers and clarification questions. Try **Paste & extract** with the sample text and **Import file** with a CSV.
7. **Architecture advisor** — weighted, editable decision matrix; primary and alternative; per-story reasons; Canvas vs code apps comparison; sources with verification dates.
8. **Estimation studio** — the estimate band (low → PERT → likely → high, plus reserve and contingency), WBS grid with overrides (reason required, audited), traceability, calibration from historical actuals, versions.
9. **Cost & licensing**, **RAID**, **Deliverables** — manual licence inventory with TBC lines, risk reserve inputs, external lead times, deliverable applicability.
10. **Reports** — CSV exports, full JSON backup, print view. **Settings** — baseline catalog editor, rates, high contrast, reduced motion, import/restore, reset demo (type `RESET`).

## How the numbers are produced

| Concern | Rule |
|---|---|
| Task effort | Catalog entry × quantity × complexity band, as optimistic / most likely / pessimistic hours |
| Expected | PERT `(O + 4M + P) / 6` per task |
| Base estimate | Sum of **unique counted** tasks (shared work such as one integration setup per system is de-duplicated; defect buffer applied once) |
| Scenarios | Low = ΣO, likely = ΣM, high = ΣP |
| Risk reserve | Σ probability × impact for open risks **not** already covered inside task ranges |
| Management contingency | % of base, shown separately; never mixed into the reserve |
| Recommended | Base + reserve + contingency |
| Complexity | Independent drivers (screens, fields, rules, integrations, data volume, novelty, ambiguity…) scored with an explanation; overrides need a reason |
| Confidence | Requirement clarity 40, historical calibration 20, dependency certainty 25, unknowns 15 |
| Hypercare | Staffing-based: people × daily support hours × window (default 2 weeks), not a fixed bucket |
| Cost | Σ role hours × rate, plus manual recurring licence lines (covered / incremental / unknown / third party) and TCO |
| Schedule | Dependency graph with gates G0–G8 → topological order (cycle detection) → CPM longest path → day-by-day resource levelling with weekends, holidays, leave, allocation % and shared-pool bookings. Unschedulable work and capacity shortfalls are reported, never hidden |

Unknowns stay unknown: they lower confidence and raise clarification questions rather than being guessed.

## Architecture of the code

```
src/
  domain/types.ts        all entities
  engine/                pure, deterministic logic (no browser or storage access)
    architecture.ts      weighted decision matrix and per-story technology
    estimation.ts        decomposition, PERT, dedupe, reserve, contingency, confidence, calibration
    wbs.ts               WBS graph, gates, external lead times, portfolio planning
    scheduler.ts         topo sort, cycles, CPM, resource levelling
    cost.ts              labour, licences, usage, TCO
    parsing.ts           requirement text / AC parsing, CSV/JSON import mapping
  data/                  illustrative catalog, synthetic seed, verified source register
  store/                 React store + persistence (versioned, zod-validated, migrations, corrupt-data backup)
  lib/                   dates (UTC), CSV (RFC 4180, formula-injection guard), exports, capacity helpers
  components/, pages/    UI (React 18, Tailwind, Radix primitives, Recharts)
```

Storage is isolated in `store/persistence.ts`; the engines can move unchanged to another host.

## Official references

Microsoft Learn pages on code apps, the Well-Architected framework for Power Platform, ALM, pipelines, licensing and request limits were reviewed on 2026-12-25. Facts, limitations and links are listed in the app under **Architecture advisor → Sources** and in `src/data/sources.ts`. No prices or entitlements are hard-coded; re-verify before decisions.

## Path to production (future work, needs approvals)

- **Data**: replace `localStorage` with Dataverse tables (or an API) behind the same persistence interface; keep the zod schema for validation.
- **Azure DevOps**: read-only import via an approved app registration, mapped through the existing import mapper. No secrets in the client.
- **AI-assisted extraction**: optional, behind the existing suggestion/evidence UI; humans still accept every suggestion.
- **Tenant setup**: environments, DLP policies, licences and security review by tenant admins; packaging with the officially documented PAC CLI steps into a managed solution, promoted through pipelines (dev → test → prod).
- **Power Apps code apps**: the app is already a React/TypeScript SPA. To host it as a code app: confirm current availability, licensing and region support; swap persistence for code-app data connections; re-test accessibility, DLP-blocked connectors and environment variables in the target tenant.

## Limitations

- Single-user, single-browser; no concurrency or permissions.
- Rule-based extraction only; it can miss or misread requirements — every suggestion is editable.
- Baselines must be calibrated with your own actuals before any commercial use.
- The scheduler is a heuristic (serial schedule generation with priority by latest start), not an optimiser.
- Large bundle due to charting (~150 kB gzip for Recharts).

## Dependencies

Runtime: react, react-dom, @radix-ui/react-dialog, @radix-ui/react-tabs, @radix-ui/react-slot, class-variance-authority, clsx, tailwind-merge, lucide-react, recharts, zod, @fontsource-variable/public-sans (font bundled locally, no CDN).

Development: vite, @vitejs/plugin-react, typescript, tailwindcss, postcss, autoprefixer, vitest, jsdom, @testing-library/react, @testing-library/jest-dom, @types/react, @types/react-dom.
