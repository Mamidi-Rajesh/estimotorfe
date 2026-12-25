import * as React from "react";
import { ChevronsLeft, ChevronsRight, Menu, X, FlaskConical, Loader2, Save, AlertTriangle } from "lucide-react";
import { NAV, type PageId } from "./nav";
import { useStore } from "@/store/AppStore";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AppShell({ page, onNavigate, children }: { page: PageId; onNavigate: (p: PageId) => void; children: React.ReactNode }) {
  const { state, active, setActive, notice, dismissNotice, saveError, computing } = useStore();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const mainRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    setMobileOpen(false);
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [page]);

  React.useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const groups = [...new Set(NAV.map((n) => n.group))];
  const nav = (isMobile: boolean) => (
    <nav aria-label="Main" className="flex-1 overflow-y-auto scrollbar-thin px-2 py-3">
      {groups.map((g) => (
        <div key={g} className="mb-3">
          {(!collapsed || isMobile) && <div className="px-2.5 pb-1 text-[11px] text-white/45">{g}</div>}
          <ul className="space-y-0.5">
            {NAV.filter((n) => n.group === g).map((n) => {
              const Icon = n.icon;
              const current = n.id === page;
              return (
                <li key={n.id}>
                  <a
                    href={`#/${n.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(n.id);
                    }}
                    aria-current={current ? "page" : undefined}
                    title={collapsed && !isMobile ? n.label : undefined}
                    className={cn(
                      "flex min-h-[40px] items-center gap-2.5 rounded-md px-2.5 text-[13px] text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AEB8FF]",
                      current && "bg-white/[.12] font-medium text-white shadow-[inset_3px_0_0_#AEB8FF]",
                      collapsed && !isMobile && "justify-center px-0",
                    )}
                  >
                    <Icon className="size-[18px] shrink-0" aria-hidden />
                    {(!collapsed || isMobile) && <span className="truncate">{n.label}</span>}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <div className="flex h-14 items-center gap-2.5 px-4">
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="7" fill="#24365F" />
        <path d="M8 22h4V12H8zm6 0h4V8h-4zm6 0h4v-7h-4z" fill="#AEB8FF" />
      </svg>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[13px] font-semibold text-white">Estimation Workbench</div>
          <div className="truncate text-[11px] text-white/55">Power Platform delivery planning</div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen">
      <a href="#main" className="sr-only z-[70] rounded bg-card px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      {/* desktop sidebar */}
      <aside className={cn("no-print sticky top-0 hidden h-screen shrink-0 flex-col bg-navy text-white lg:flex", collapsed ? "w-[64px]" : "w-[248px]")}>
        {brand}
        {nav(false)}
        <div className="border-t border-white/10 p-2">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md text-xs text-white/70 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AEB8FF]"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
          </button>
        </div>
      </aside>
      {/* mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-navy/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[min(86vw,300px)] flex-col bg-navy text-white shadow-pop">
            <div className="flex items-center justify-between pr-2">
              {brand}
              <button className="rounded p-2 text-white/80 hover:bg-white/10" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
                <X className="size-5" />
              </button>
            </div>
            {nav(true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-card/95 px-3 backdrop-blur sm:px-5">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu className="size-5" />
          </Button>
          <label htmlFor="project-switch" className="hidden text-xs text-muted-foreground md:block">
            Active project
          </label>
          <Select id="project-switch" value={active?.id ?? ""} onChange={(e) => setActive(e.target.value)} className="h-9 w-auto min-w-0 max-w-[58vw] flex-shrink sm:max-w-xs" aria-label="Active project">
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
              </option>
            ))}
          </Select>
          <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <span className="hidden items-center gap-1 sm:flex" aria-live="polite">
              {computing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : saveError ? <AlertTriangle className="size-3.5 text-destructive" aria-hidden /> : <Save className="size-3.5" aria-hidden />}
              {computing ? "Recalculating" : saveError ? "Not saved" : "Saved locally"}
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-[11px] font-medium text-warning" title="Prototype with synthetic data. No tenant, ADO, AI or network calls.">
              <FlaskConical className="size-3" aria-hidden /> Demo · synthetic data
            </span>
          </div>
        </header>
        {(notice || saveError) && (
          <div role="alert" className="no-print flex items-start gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <span className="flex-1">{saveError ?? notice}</span>
            {notice && (
              <button className="text-xs underline" onClick={dismissNotice}>
                Dismiss
              </button>
            )}
          </div>
        )}
        <main id="main" ref={mainRef} tabIndex={-1} className="print-area mx-auto w-full max-w-[1680px] flex-1 px-3 py-5 focus:outline-none sm:px-5 lg:px-7">
          {children}
        </main>
        <footer className="no-print border-t px-5 py-3 text-[11px] text-muted-foreground">
          Decision-support prototype. Estimates are not quotes and require human review. Baselines are illustrative. Not affiliated with or endorsed by Microsoft.
        </footer>
      </div>
    </div>
  );
}
