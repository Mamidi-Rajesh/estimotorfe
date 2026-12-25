import {
  LayoutDashboard,
  FilePlus2,
  ListChecks,
  Network,
  Calculator,
  Receipt,
  Users,
  CalendarRange,
  ShieldAlert,
  PackageCheck,
  FileBarChart,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type PageId =
  | "dashboard"
  | "intake"
  | "requirements"
  | "architecture"
  | "estimation"
  | "cost"
  | "resources"
  | "planner"
  | "raid"
  | "deliverables"
  | "reports"
  | "settings";

export const NAV: { id: PageId; label: string; icon: LucideIcon; group: string }[] = [
  { id: "dashboard", label: "Portfolio dashboard", icon: LayoutDashboard, group: "Portfolio" },
  { id: "intake", label: "New project / intake", icon: FilePlus2, group: "Estimate" },
  { id: "requirements", label: "Requirements & discovery", icon: ListChecks, group: "Estimate" },
  { id: "architecture", label: "Architecture advisor", icon: Network, group: "Estimate" },
  { id: "estimation", label: "Estimation studio", icon: Calculator, group: "Estimate" },
  { id: "cost", label: "Cost & licensing", icon: Receipt, group: "Estimate" },
  { id: "resources", label: "Resource pool", icon: Users, group: "Plan" },
  { id: "planner", label: "Project planner", icon: CalendarRange, group: "Plan" },
  { id: "raid", label: "RAID & decisions", icon: ShieldAlert, group: "Govern" },
  { id: "deliverables", label: "Deliverables", icon: PackageCheck, group: "Govern" },
  { id: "reports", label: "Reports & export", icon: FileBarChart, group: "Govern" },
  { id: "settings", label: "Settings & baseline catalog", icon: Settings, group: "System" },
];

export function readHash(): PageId {
  const h = window.location.hash.replace(/^#\/?/, "") as PageId;
  return NAV.some((n) => n.id === h) ? h : "dashboard";
}
