import * as React from "react";
import { AppStoreProvider, useStore } from "@/store/AppStore";
import { ToastProvider } from "@/components/shared/toast";
import { AppShell } from "@/components/layout/AppShell";
import { readHash, type PageId } from "@/components/layout/nav";
import { NavigateCtx } from "@/components/layout/navigate";
import { Dashboard } from "@/pages/Dashboard";
import { Intake } from "@/pages/Intake";
import { Requirements } from "@/pages/Requirements";
import { Architecture } from "@/pages/Architecture";
import { Estimation } from "@/pages/Estimation";
import { Cost } from "@/pages/Cost";
import { Resources } from "@/pages/Resources";
import { Planner } from "@/pages/Planner";
import { Raid } from "@/pages/Raid";
import { Deliverables } from "@/pages/Deliverables";
import { Reports } from "@/pages/Reports";
import { SettingsPage } from "@/pages/Settings";


function Pages() {
  const [page, setPage] = React.useState<PageId>(() => readHash());
  const { state } = useStore();
  React.useEffect(() => {
    const onHash = (): void => setPage(readHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  React.useEffect(() => {
    document.documentElement.classList.toggle("hc", state.settings.highContrast);
    document.documentElement.classList.toggle("reduce-motion", state.settings.reducedMotion);
  }, [state.settings.highContrast, state.settings.reducedMotion]);
  const navigate = React.useCallback((p: PageId) => {
    window.location.hash = `/${p}`;
    setPage(p);
  }, []);
  const view: Record<PageId, React.ReactNode> = {
    dashboard: <Dashboard />,
    intake: <Intake />,
    requirements: <Requirements />,
    architecture: <Architecture />,
    estimation: <Estimation />,
    cost: <Cost />,
    resources: <Resources />,
    planner: <Planner />,
    raid: <Raid />,
    deliverables: <Deliverables />,
    reports: <Reports />,
    settings: <SettingsPage />,
  };
  return (
    <NavigateCtx.Provider value={navigate}>
      <AppShell page={page} onNavigate={navigate}>
        {view[page]}
      </AppShell>
    </NavigateCtx.Provider>
  );
}

export function App() {
  return (
    <AppStoreProvider>
      <ToastProvider>
        <Pages />
      </ToastProvider>
    </AppStoreProvider>
  );
}
