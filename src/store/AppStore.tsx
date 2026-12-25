import * as React from "react";
import type { AppSettings, AppState, Project, Resource } from "@/domain/types";
import { clearStored, loadState, saveState } from "./persistence";
import { seedState } from "@/data/seed";
import { estimateProject, type EstimateResult } from "@/engine/estimation";
import { planPortfolio } from "@/engine/wbs";
import type { Booked, ScheduleResult } from "@/engine/scheduler";
import { computeCost, type CostResult } from "@/engine/cost";
import { uid } from "@/lib/utils";

export interface Derived {
  estimates: Record<string, EstimateResult>;
  schedules: Record<string, ScheduleResult>;
  bookedBefore: Record<string, Booked>;
  costs: Record<string, CostResult>;
}

interface StoreValue {
  state: AppState;
  notice: string | null;
  saveError: string | null;
  dismissNotice: () => void;
  active: Project | null;
  setActive: (id: string) => void;
  updateProject: (id: string, fn: (p: Project) => Project, audit?: { area: string; message: string }) => void;
  addProject: (p: Project) => void;
  deleteProject: (id: string) => void;
  setResources: (fn: (r: Resource[]) => Resource[]) => void;
  setSettings: (fn: (s: AppSettings) => AppSettings) => void;
  replaceState: (s: AppState) => void;
  resetDemo: () => void;
  derived: Derived;
  computing: boolean;
}

const StoreCtx = React.createContext<StoreValue | null>(null);

function computeDerived(state: AppState): Derived {
  const estimates: Record<string, EstimateResult> = {};
  const costs: Record<string, CostResult> = {};
  for (const p of state.projects) {
    const est = estimateProject(p, state.settings.catalog, state.settings.historical);
    estimates[p.id] = est;
    costs[p.id] = computeCost(p, est);
  }
  const portfolio = planPortfolio(
    state.projects.map((p) => ({ project: p, est: estimates[p.id]! })),
    state.resources,
  );
  const schedules: Record<string, ScheduleResult> = {};
  const bookedBefore: Record<string, Booked> = {};
  for (const r of portfolio) {
    schedules[r.projectId] = r.result;
    bookedBefore[r.projectId] = r.bookedBefore;
  }
  return { estimates, schedules, bookedBefore, costs };
}

export function AppStoreProvider({ children, initial }: { children: React.ReactNode; initial?: AppState }) {
  const [boot] = React.useState(() => (initial ? { state: initial, notice: null } : loadState()));
  const [state, setState] = React.useState<AppState>(boot.state);
  const [notice, setNotice] = React.useState<string | null>(boot.notice);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  // debounced persistence
  React.useEffect(() => {
    if (initial) return;
    const t = window.setTimeout(() => setSaveError(saveState(state)), 400);
    return () => window.clearTimeout(t);
  }, [state, initial]);

  const deferred = React.useDeferredValue(state);
  const derived = React.useMemo(() => computeDerived(deferred), [deferred]);

  const updateProject = React.useCallback<StoreValue["updateProject"]>((id, fn, audit) => {
    setState((s) => ({
      ...s,
      projects: s.projects.map((p) => {
        if (p.id !== id) return p;
        const next = fn(p);
        const now = new Date().toISOString();
        return {
          ...next,
          updatedAt: now,
          audit: audit ? [{ id: uid("au"), at: now, area: audit.area, message: audit.message }, ...next.audit].slice(0, 300) : next.audit,
        };
      }),
    }));
  }, []);

  const value: StoreValue = {
    state,
    notice,
    saveError,
    dismissNotice: () => setNotice(null),
    active: state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0] ?? null,
    setActive: (id) => setState((s) => ({ ...s, activeProjectId: id })),
    updateProject,
    addProject: (p) => setState((s) => ({ ...s, projects: [...s.projects, p], activeProjectId: p.id })),
    deleteProject: (id) =>
      setState((s) => {
        const projects = s.projects.filter((p) => p.id !== id);
        return { ...s, projects, activeProjectId: s.activeProjectId === id ? projects[0]?.id ?? null : s.activeProjectId };
      }),
    setResources: (fn) => setState((s) => ({ ...s, resources: fn(s.resources) })),
    setSettings: (fn) => setState((s) => ({ ...s, settings: fn(s.settings) })),
    replaceState: (s) => setState(s),
    resetDemo: () => {
      clearStored();
      setState(seedState());
      setNotice("Demo data restored. Your previous local data was cleared.");
    },
    derived,
    computing: deferred !== state,
  };
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): StoreValue {
  const v = React.useContext(StoreCtx);
  if (!v) throw new Error("useStore must be used inside AppStoreProvider");
  return v;
}

/** Active project + its derived results; components render an empty state when null. */
export function useActive() {
  const s = useStore();
  const p = s.active;
  return {
    ...s,
    project: p,
    est: p ? s.derived.estimates[p.id] : undefined,
    sched: p ? s.derived.schedules[p.id] : undefined,
    cost: p ? s.derived.costs[p.id] : undefined,
    update: (fn: (p: Project) => Project, audit?: { area: string; message: string }): void => {
      if (p) s.updateProject(p.id, fn, audit);
    },
  };
}
