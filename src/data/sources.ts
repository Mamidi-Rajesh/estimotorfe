/**
 * Official-source register. Facts summarised from Microsoft Learn pages read on the
 * verification date below. Licensing and limits change: re-verify before any decision.
 * These references do not replace tenant-specific governance or licensing approval.
 */

export const VERIFIED_ON = "2026-12-25";

export interface SourceRef {
  id: string;
  title: string;
  url: string;
  pageUpdated: string;
  verifiedOn: string;
  facts: string[];
  limitations: string[];
  usedFor: string;
}

export const SOURCES: SourceRef[] = [
  {
    id: "codeapps",
    title: "Power Apps code apps — overview",
    url: "https://learn.microsoft.com/en-us/power-apps/developer/code-apps/overview",
    pageUpdated: "2026-12-09",
    verifiedOn: VERIFIED_ON,
    facts: [
      "Code-first web apps built in an IDE with popular frameworks (React, Vue and others), running on the managed platform.",
      "Prerequisites listed: IDE, Node.js (LTS), npm, Git and the Power Apps CLI.",
      "Must be enabled per environment by an admin (Environments › Settings › Product › Features › Power Apps code apps).",
      "Connectors callable directly from JavaScript; authentication is Microsoft Entra.",
      "End-user licensing listed: Power Apps Premium, pay-as-you-go, App Pass, auto-claim, or Dynamics licenses with Power Apps use rights.",
    ],
    limitations: [
      "Not supported (per page): SAS IP binding/firewall, Secure Implicit Connections, Power Platform Git integration, Power Apps for Windows, PowerBIIntegration function, SharePoint forms integration.",
      "Mobile differences apply; IP restriction should use Conditional Access.",
      "Preview vs GA status not stated in the read text — confirm before production.",
      "Specific PAC CLI commands are not named on the overview page — confirm in the linked quickstart.",
    ],
    usedFor: "Code Apps option scoring, blockers, D.codeapp packaging task, migration notes.",
  },
  {
    id: "waf",
    title: "Power Platform Well-Architected (hub & pillars)",
    url: "https://learn.microsoft.com/en-us/power-platform/well-architected/pillars",
    pageUpdated: "2025-08-08 / 2025-08-22",
    verifiedOn: VERIFIED_ON,
    facts: [
      "Five pillars: Reliability, Security, Operational Excellence, Performance Efficiency, Experience Optimization.",
      "Each pillar has design principles and trade-off guidance; an assessment tool is linked from the hub.",
    ],
    limitations: ["Guidance framework, not a certification; apply per workload."],
    usedFor: "Architecture criteria (reliability, security, operations, performance, experience).",
  },
  {
    id: "alm-overview",
    title: "ALM with Microsoft Power Platform — overview",
    url: "https://learn.microsoft.com/en-us/power-platform/alm/overview-alm",
    pageUpdated: "2025-05-07",
    verifiedOn: VERIFIED_ON,
    facts: [
      "Every environment participating in ALM must include a Dataverse database.",
      "Solutions are the mechanism for moving components between environments.",
      "Source control should be the source of truth; CI/CD tools such as Azure DevOps can be used alongside in-product pipelines.",
    ],
    limitations: ["High-level overview; details in linked articles."],
    usedFor: "ALM phase tasks, Dataverse ALM scoring.",
  },
  {
    id: "alm-basics",
    title: "ALM basics",
    url: "https://learn.microsoft.com/en-us/power-platform/alm/basics-alm",
    pageUpdated: "2025-11-05",
    verifiedOn: VERIFIED_ON,
    facts: [
      "Environment types: Sandbox, Production, Developer, Default.",
      "Managed solutions for non-development environments, built as build artifacts; unmanaged for development.",
      "Store each solution's source in source control; avoid simultaneous edits to complex components (forms, flows, canvas apps).",
      "Creating or editing apps and flows requires a per-user license or appropriate Dynamics 365 license.",
    ],
    limitations: ["Environment policy (managed vs unmanaged per stage) must be confirmed with the tenant admin."],
    usedFor: "Environment strategy (DEV/QA/UAT/PROD), managed solution assumption.",
  },
  {
    id: "pipelines",
    title: "Pipelines in Power Platform",
    url: "https://learn.microsoft.com/en-us/power-platform/alm/pipelines",
    pageUpdated: "2026-11-07",
    verifiedOn: VERIFIED_ON,
    facts: [
      "Deploys solutions plus connections, connection references and environment variables — not Dataverse data.",
      "Target (non-development) environments must be managed environments; premium use rights required for managed environments.",
      "Approvals via delegated deployments; service principals can be used; the same artifact moves through stages in order.",
      "Automatic backups in the host; rollback to previous versions if enabled.",
    ],
    limitations: [
      "Unmanaged solutions cannot be deployed; one solution per deployment; no cross-tenant deployment.",
      "Power BI dashboards/datasets not supported; same environment cannot be both dev and host.",
      "Page mentions admin notices for unmanaged targets starting October 2026 — check current enforcement.",
    ],
    usedFor: "F.pipeline task, data migration being separate, rollback planning.",
  },
  {
    id: "licensing",
    title: "Licensing overview (pricing & billing SKUs)",
    url: "https://learn.microsoft.com/en-us/power-platform/admin/pricing-billing-skus/",
    pageUpdated: "2026-10-16",
    verifiedOn: VERIFIED_ON,
    facts: [
      "Licensing forms: standalone licenses, use rights bundled with other products, capacity add-ons, pay-as-you-go meters.",
      "Microsoft 365 seeded rights don't provide the same rights as standalone premium licenses.",
      "Capacity add-ons include Dataverse storage, AI Builder credits, Power Pages capacity, Copilot Credits.",
      "Power Apps per app: page notes it is no longer available to new customers through some channels (effective Jan 2, 2026).",
    ],
    limitations: ["No prices captured in this prototype; prices and SKUs change — use your agreement and the Licensing Guide."],
    usedFor: "License status categories (covered / incremental / unknown / third party).",
  },
  {
    id: "pa-licensing",
    title: "Types of Power Automate licenses",
    url: "https://learn.microsoft.com/en-us/power-platform/admin/power-automate-licensing/types",
    pageUpdated: "2026-09-22",
    verifiedOn: VERIFIED_ON,
    facts: [
      "Premium user license: cloud flows with premium/custom connectors, one attended bot.",
      "Process license attaches to a cloud flow or machine; flows must be in a solution for a Process license to be assigned.",
      "Seeded Dynamics 365 rights must be used in the context of the licensed Dynamics 365 application.",
      "Capacity licenses aren't meant to replace user licenses in an environment.",
    ],
    limitations: ["Independent/unattended or service-account flows need explicit licensing analysis — not assumed covered by an app license."],
    usedFor: "Automation licensing lines and blockers.",
  },
  {
    id: "requests",
    title: "Requests limits and allocations",
    url: "https://learn.microsoft.com/en-us/power-platform/admin/api-request-limits-allocations",
    pageUpdated: "2026-11-11",
    verifiedOn: VERIFIED_ON,
    facts: [
      "Requests counted per rolling 24 hours; no roll-over.",
      "Page lists per-license daily allocations (e.g. 40,000 for Power Apps/Power Automate per-user licenses; lower for some other licenses).",
      "Non-licensed users/application users draw from tenant-level pools; add-ons increase allocations.",
      "Desktop flow executions do not consume Power Platform requests; connector and Dataverse service protection limits are separate.",
    ],
    limitations: [
      "A transition period with per-flow limits is described; phased rollout dates apply — re-verify.",
      "Microsoft reserves the right to enforce limits for overages; throttling is possible.",
    ],
    usedFor: "Usage model inputs (entitlement per user per day is a manual input you must confirm).",
  },
];
