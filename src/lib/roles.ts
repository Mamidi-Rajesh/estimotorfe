import type { Role } from "@/domain/types";

/** Role palette: distinct hues, readable on white; used consistently in Gantt, heatmaps and chips. */
export const ROLE_COLOR: Record<Role, string> = {
  PM: "#7C3AED",
  BA: "#0F766E",
  ARCH: "#3B4BC8",
  UX: "#BE185D",
  DEV: "#2563EB",
  QA: "#B45309",
  DEVOPS: "#475569",
  SUPPORT: "#C2410C",
  BUSINESS: "#15803D",
};

export const ROLE_SHORT: Record<Role, string> = {
  PM: "PM",
  BA: "BA",
  ARCH: "Lead",
  UX: "UX",
  DEV: "Dev",
  QA: "QA",
  DEVOPS: "DevOps",
  SUPPORT: "Support",
  BUSINESS: "Business",
};
