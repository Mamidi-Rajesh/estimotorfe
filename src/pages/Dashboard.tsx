import * as React from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertOctagon, CalendarClock, Clock, Coins, FolderKanban, Gauge, Receipt, ArrowRight } from "lucide-react";
import { useStore } from "@/store/AppStore";
import { useNavigate } from "@/components/layout/navigate";
import { PageHeader, Kpi, ConfidenceChip, Callout, Computing } from "@/components/shared/common";
import { EstimateBand } from "@/components/shared/EstimateBand";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableWrap, Th, Td } from "@/components/ui/misc";
import { ROLES, ROLE_LABEL, TECH_LABEL } from "@/domain/types";
import { ROLE_COLOR, ROLE_SHORT } from "@/lib/roles";
import { fmtMoney, fmtNum } from "@/lib/utils";
import { diffDays, fmtDate } from "@/lib/dates";
import { planProject } from "@/engine/wbs";

export function Dashboard() {
  const { state, derived, setActive, computing } = useStore();
  const navigate = useNavigate();
  const projects = state.projects.filter((p) => p.status !== "Archived");
  const ready = projects.every((p) => derived.estimates[p.id] && derived.schedules[p.id]);

  // standalone schedules (no shared-pool bookings) to expose delay caused by resource conflicts
  const standalone = React.useMemo(() => {
    const out: Record<string, string | null> = {};
    for (const p of projects) {
      const est = derived.estimates[p.id];
      if (est) out[p.id] = planProject(p, est, state.resources).finish;
    }
    return out;
  }, [projects, derived.estimates, state.resources]);

  if (!ready) return <Computing />;

  const ests = projects.map((p) => derived.estimates[p.id]!);
  const sum = (f: (i: number) => number): number => projects.reduce((s, _p, i) => s + f(i), 0);
  const low = sum((i) => ests[i]!.totals.low);
  const high = sum((i) => ests[i]!.totals.high);
  const base = sum((i) => ests[i]!.totals.expected);
  const labor = sum((i) => derived.costs[projects[i]!.id]!.oneTime);
  const monthly = sum((i) => {
    const c = derived.costs[projects[i]!.id]!;
    return c.monthly.incremental + c.monthly.thirdParty;
  });
  const tbc = sum((i) => derived.costs[projects[i]!.id]!.tbc.length);
  const finishes = projects.map((p) => derived.schedules[p.id]!.finish).filter((x): x is string => !!x).sort();
  const latest = finishes[finishes.length - 1] ?? null;
  const avgConf = Math.round(sum((i) => ests[i]!.confidence.score) / Math.max(1, projects.length));
  const blockers = projects.reduce((s, p) => s + p.raid.filter((r) => r.blocker && r.status !== "Closed").length + derived.schedules[p.id]!.unscheduledCount, 0);
  const currency = state.settings.currency;
  const maxHigh = Math.max(...ests.map((e) => e.recommended), ...ests.map((e) => e.totals.high));

  const chartData = projects.map((p, i) => {
    const row: Record<string, string | number> = { name: p.code };
    for (const r of ROLES) row[r] = Math.round(ests[i]!.byRole[r].expected);
    return row;
  });

  const allocation = state.resources
    .map((r) => {
      const uses = state.projects.filter((p) => p.status !== "Archived").flatMap((p) => p.plan.team.filter((m) => m.resourceId === r.id).map((m) => ({ project: p.code, pct: m.allocationPct })));
      return { r, uses, total: uses.reduce((s, u) => s + u.pct, 0) };
    })
    .filter((x) => x.total > 100)
    .sort((a, b) => b.total - a.total);

  return (
    <div>
      <PageHeader
        title="Portfolio dashboard"
        description="Ranges, not single numbers. Each project is estimated by the deterministic rules engine and scheduled against a shared resource pool in priority order."
        actions={
          <Button onClick={() => navigate("intake")}>
            New estimate <ArrowRight />
          </Button>
        }
      />
      <section aria-label="Key indicators" className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Kpi icon={<FolderKanban />} label="Active projects" value={projects.length} sub={`${state.projects.length - projects.length} archived`} />
        <Kpi icon={<Clock />} label="Total effort range" value={`${fmtNum(low)}–${fmtNum(high)} h`} sub={`PERT base ${fmtNum(base)} h`} />
        <Kpi icon={<Coins />} label="One-time role cost" value={fmtMoney(labor, currency)} sub="Incl. reserve & contingency" />
        <Kpi icon={<Receipt />} label="Incremental platform / month" value={fmtMoney(monthly, currency)} sub={tbc ? `${tbc} line(s) TBC` : "All lines priced"} tone={tbc ? "warning" : undefined} />
        <Kpi icon={<CalendarClock />} label="Latest projected delivery" value={fmtDate(latest)} sub="Resource-levelled" />
        <Kpi icon={<Gauge />} label="Average confidence" value={`${avgConf}/100`} sub={avgConf >= 70 ? "High" : avgConf >= 45 ? "Medium" : "Low"} tone={avgConf < 45 ? "danger" : avgConf < 70 ? "warning" : "success"} />
        <Kpi icon={<AlertOctagon />} label="Unresolved blockers" value={blockers} sub="RAID blockers + unschedulable" tone={blockers ? "danger" : "success"} />
      </section>

      <Card className="mt-5">
        <CardHeader>
          <div>
            <CardTitle>Portfolio</CardTitle>
            <CardDescription>Band = Σ optimistic → Σ pessimistic; marker = PERT base; amber/hatched = risk reserve + management contingency. Select a project to open its estimate.</CardDescription>
          </div>
          {computing && <Badge variant="muted">Recalculating…</Badge>}
        </CardHeader>
        <CardContent>
          <TableWrap label="Portfolio projects">
            <table className="w-full min-w-[1080px] border-collapse">
              <thead>
                <tr>
                  <Th>Project</Th>
                  <Th>Architecture</Th>
                  <Th className="w-[260px]">Effort range</Th>
                  <Th className="text-right">Base h</Th>
                  <Th className="text-right">Budget h</Th>
                  <Th className="text-right">One-time cost</Th>
                  <Th>Start → finish</Th>
                  <Th>vs target</Th>
                  <Th>Shared-pool delay</Th>
                  <Th>Confidence</Th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p, i) => {
                  const e = ests[i]!;
                  const sc = derived.schedules[p.id]!;
                  const variance = sc.finish && p.plan.targetDate ? diffDays(p.plan.targetDate, sc.finish) : null;
                  const alone = standalone[p.id];
                  const delay = alone && sc.finish ? diffDays(alone, sc.finish) : null;
                  return (
                    <tr key={p.id} className="hover:bg-muted/40">
                      <Td>
                        <button
                          className="text-left font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() => {
                            setActive(p.id);
                            navigate("estimation");
                          }}
                        >
                          {p.name}
                        </button>
                        <div className="flex gap-1.5 text-[11px] text-muted-foreground">
                          {p.code} <Badge variant="muted">{p.status}</Badge> <span>P{p.plan.priority}</span>
                        </div>
                      </Td>
                      <Td className="text-xs">
                        {p.estimate.useManualWbsOnly ? <span className="text-muted-foreground">Manual WBS</span> : <>{TECH_LABEL[e.arch.uiTech]}<div className="text-muted-foreground">{TECH_LABEL[e.arch.dataTech]}</div></>}
                      </Td>
                      <Td>
                        <EstimateBand compact low={e.totals.low} likely={e.totals.likely} expected={e.totals.expected} high={e.totals.high} reserve={e.riskReserve.hours} contingency={e.contingency.hours} scaleMax={maxHigh} />
                        <div className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                          {fmtNum(e.totals.low)}–{fmtNum(e.totals.high)} h
                        </div>
                      </Td>
                      <Td className="text-right font-medium">{fmtNum(e.totals.expected)}</Td>
                      <Td className="text-right">{fmtNum(e.recommended)}</Td>
                      <Td className="text-right">{fmtMoney(derived.costs[p.id]!.oneTime, currency)}</Td>
                      <Td className="whitespace-nowrap text-xs">
                        {fmtDate(p.plan.startDate)} → <b>{fmtDate(sc.finish)}</b>
                        {sc.unscheduledCount > 0 && <div className="text-destructive">{sc.unscheduledCount} unschedulable</div>}
                      </Td>
                      <Td>
                        {variance === null ? <span className="text-xs text-muted-foreground">No target</span> : variance > 0 ? <Badge variant="danger">{variance} days late</Badge> : <Badge variant="success">{-variance} days early</Badge>}
                      </Td>
                      <Td>{delay === null ? "—" : delay > 0 ? <Badge variant="warning">+{delay} days</Badge> : <span className="text-xs text-muted-foreground">None</span>}</Td>
                      <Td>
                        <ConfidenceChip level={e.confidence.level} score={e.confidence.score} />
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </CardContent>
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <div>
              <CardTitle>Effort by role (PERT base hours)</CardTitle>
              <CardDescription>Role-level demand per project before scheduling.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]" role="img" aria-label="Stacked bar chart of PERT base hours by role per project">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ left: 0, right: 8, top: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={44} />
                  <Tooltip formatter={(v: number, n: string) => [`${fmtNum(v)} h`, ROLE_LABEL[n as keyof typeof ROLE_LABEL] ?? n]} />
                  <Legend formatter={(v: string) => ROLE_SHORT[v as keyof typeof ROLE_SHORT] ?? v} wrapperStyle={{ fontSize: 12 }} />
                  {ROLES.map((r) => (
                    <Bar key={r} dataKey={r} stackId="a" fill={ROLE_COLOR[r]} isAnimationActive={!state.settings.reducedMotion} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer text-muted-foreground">Chart data as table</summary>
              <TableWrap label="Effort by role data" className="mt-2">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <Th>Project</Th>
                      {ROLES.map((r) => (
                        <Th key={r} className="text-right">{ROLE_SHORT[r]}</Th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.map((row) => (
                      <tr key={row.name}>
                        <Td>{row.name}</Td>
                        {ROLES.map((r) => (
                          <Td key={r} className="text-right">{fmtNum(Number(row[r]))}</Td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </details>
          </CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Shared resource conflicts</CardTitle>
              <CardDescription>Resources allocated above 100% across projects. The scheduler gives later-priority projects only the capacity that is genuinely left.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {allocation.length === 0 ? (
              <Callout title="No over-allocation">All pool allocations are within 100%.</Callout>
            ) : (
              allocation.map(({ r, uses, total }) => (
                <div key={r.id} className="rounded-md border px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{r.name}</span>
                    <Badge variant="danger">{total}% allocated</Badge>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{uses.map((u) => `${u.project} ${u.pct}%`).join(" · ")}</div>
                </div>
              ))
            )}
            <Button variant="outline" size="sm" onClick={() => navigate("resources")}>
              Open resource pool
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
