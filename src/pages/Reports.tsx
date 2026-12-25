import { Download, Printer, FileJson, FileSpreadsheet } from "lucide-react";
import { useActive } from "@/store/AppStore";
import { PageHeader, NoProject, Computing, Callout } from "@/components/shared/common";
import { EstimateBand } from "@/components/shared/EstimateBand";
import { useToast } from "@/components/shared/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TableWrap, Th, Td } from "@/components/ui/misc";
import { downloadText } from "@/lib/csv";
import { calendarCSV, deliverablesCSV, estimateSummaryCSV, gateList, raidCSV, resourcePlanCSV, traceabilityCSV, wbsCSV } from "@/lib/exports";
import { exportEnvelope } from "@/store/persistence";
import { PHASES, PHASE_LABEL, ROLES, ROLE_LABEL } from "@/domain/types";
import { fmtDate, todayISO } from "@/lib/dates";
import { fmtHours, fmtMoney } from "@/lib/utils";
import { SOURCES, VERIFIED_ON } from "@/data/sources";

export function Reports() {
  const { project, est, sched, cost, state } = useActive();
  const toast = useToast();
  if (!project) return <NoProject />;
  if (!est || !sched) return <Computing />;
  const stamp = `${project.code}_${todayISO()}`;
  const dl = (name: string, content: string, mime?: string): void => { downloadText(`${stamp}_${name}`, content, mime); toast(`Downloaded ${name}`); };
  const exportsList: { name: string; desc: string; run: () => void }[] = [
    { name: "estimate-summary.csv", desc: "Totals, scenarios, reserve, contingency, confidence, roles and phases.", run: () => dl("estimate-summary.csv", estimateSummaryCSV(project, est, cost, sched)) },
    { name: "wbs.csv", desc: "Every task with O/M/P, PERT, overrides, status and dates.", run: () => dl("wbs.csv", wbsCSV(est, sched)) },
    { name: "resource-plan.csv", desc: "Hours per person per week from the levelled schedule.", run: () => dl("resource-plan.csv", resourcePlanCSV(sched, state.resources)) },
    { name: "calendar.csv", desc: "Tasks, gates, external lead times and holidays with dates.", run: () => dl("calendar.csv", calendarCSV(project, est, sched)) },
    { name: "raid.csv", desc: "Risks, assumptions, issues, dependencies, decisions, questions.", run: () => dl("raid.csv", raidCSV(project)) },
    { name: "deliverables.csv", desc: "Applicability, owner, live hours, status and acceptance.", run: () => dl("deliverables.csv", deliverablesCSV(project, est)) },
    { name: "traceability.csv", desc: "Story → acceptance criterion → tasks → hours.", run: () => dl("traceability.csv", traceabilityCSV(project, est)) },
  ];
  const currency = cost?.currency ?? state.settings.currency;
  return (
    <div>
      <PageHeader
        title="Reports & exports"
        description="Local downloads only — nothing is sent anywhere. CSV cells are quoted and guarded against spreadsheet formula injection."
        actions={<span className="no-print flex gap-2"><Button variant="outline" onClick={() => window.print()}><Printer /> Print report</Button><Button onClick={() => dl("full-state.json", exportEnvelope(state), "application/json")}><FileJson /> Full JSON backup</Button></span>}
      />
      <div className="no-print mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {exportsList.map((e) => (
          <Card key={e.name} className="flex flex-col">
            <CardContent className="flex flex-1 flex-col gap-2 pt-4">
              <div className="flex items-center gap-2 text-sm font-semibold"><FileSpreadsheet className="size-4 text-primary" aria-hidden /> {e.name}</div>
              <p className="flex-1 text-xs text-muted-foreground">{e.desc}</p>
              <Button size="sm" variant="outline" onClick={e.run}><Download /> Download</Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* printable report */}
      <Card className="print-area">
        <CardHeader>
          <div>
            <CardTitle className="text-lg">{project.name} — estimate & plan</CardTitle>
            <CardDescription>{project.code} · status {project.status} · generated {fmtDate(todayISO())} · illustrative prototype output, synthetic data, not a commercial quote.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 text-sm">
          <section aria-labelledby="r-est">
            <h2 id="r-est" className="mb-2 font-semibold">Estimate</h2>
            <EstimateBand low={est.totals.low} likely={est.totals.likely} expected={est.totals.expected} high={est.totals.high} reserve={est.riskReserve.hours} contingency={est.contingency.hours} />
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
              <dt className="text-muted-foreground">Base (PERT)</dt><dd className="font-medium">{fmtHours(est.totals.expected)}</dd>
              <dt className="text-muted-foreground">Risk reserve</dt><dd className="font-medium">{fmtHours(est.riskReserve.hours)}</dd>
              <dt className="text-muted-foreground">Contingency {est.contingency.pct}%</dt><dd className="font-medium">{fmtHours(est.contingency.hours)}</dd>
              <dt className="text-muted-foreground">Recommended</dt><dd className="font-semibold">{fmtHours(est.recommended)}</dd>
              <dt className="text-muted-foreground">Confidence</dt><dd className="font-medium">{est.confidence.level} ({est.confidence.score}/100)</dd>
              <dt className="text-muted-foreground">Architecture</dt><dd className="font-medium">{est.arch.uiTech} + {est.arch.dataTech}</dd>
              <dt className="text-muted-foreground">Labour cost</dt><dd className="font-medium">{cost ? fmtMoney(cost.labor, currency) : "—"}</dd>
              <dt className="text-muted-foreground">Earliest finish</dt><dd className="font-medium">{fmtDate(sched.finish)}</dd>
            </dl>
          </section>
          <section aria-labelledby="r-phase">
            <h2 id="r-phase" className="mb-2 font-semibold">Hours by phase and role</h2>
            <TableWrap label="Hours by phase and role">
              <table className="w-full min-w-[720px] border-collapse text-xs">
                <thead><tr><Th>Phase</Th><Th className="text-right">Low</Th><Th className="text-right">Expected</Th><Th className="text-right">High</Th></tr></thead>
                <tbody>
                  {PHASES.filter((ph) => est.byPhase[ph]?.expected).map((ph) => <tr key={ph}><Td>{PHASE_LABEL[ph]}</Td><Td className="text-right tabular-nums">{fmtHours(est.byPhase[ph]!.low)}</Td><Td className="text-right tabular-nums">{fmtHours(est.byPhase[ph]!.expected)}</Td><Td className="text-right tabular-nums">{fmtHours(est.byPhase[ph]!.high)}</Td></tr>)}
                  {ROLES.filter((r) => est.byRole[r]?.expected).map((r) => <tr key={r}><Td className="text-muted-foreground">Role: {ROLE_LABEL[r]}</Td><Td className="text-right tabular-nums">{fmtHours(est.byRole[r]!.low)}</Td><Td className="text-right tabular-nums">{fmtHours(est.byRole[r]!.expected)}</Td><Td className="text-right tabular-nums">{fmtHours(est.byRole[r]!.high)}</Td></tr>)}
                </tbody>
              </table>
            </TableWrap>
          </section>
          <section aria-labelledby="r-gates" className="print-break">
            <h2 id="r-gates" className="mb-2 font-semibold">Gates</h2>
            <ul className="grid gap-1 sm:grid-cols-2">{gateList(sched).map((g) => <li key={g.id} className="flex justify-between gap-3 border-b py-1"><span>{g.id} · {g.name}</span><span className="tabular-nums">{fmtDate(g.date)}</span></li>)}</ul>
          </section>
          <section aria-labelledby="r-risk">
            <h2 id="r-risk" className="mb-2 font-semibold">Open risks, blockers and dependencies</h2>
            <ul className="space-y-1">{project.raid.filter((r) => r.status !== "Closed" && (r.type === "Risk" || r.type === "Dependency" || r.blocker)).map((r) => <li key={r.id}><b>{r.type}</b>: {r.title}{r.leadTimeDays ? ` — ${r.leadTimeDays} working days lead time` : ""}{r.owner ? ` (owner: ${r.owner})` : ""}</li>)}</ul>
          </section>
          <section aria-labelledby="r-assume">
            <h2 id="r-assume" className="mb-2 font-semibold">Assumptions & limitations</h2>
            <ul className="list-disc space-y-1 pl-5 text-xs">
              <li>Baseline hours in the catalog are illustrative and must be calibrated with your own historical actuals.</li>
              <li>Licensing and capacity entries are manual inputs; no prices or entitlements are asserted. Lines marked TBC need an owner to confirm.</li>
              <li>Dates assume the listed team, allocations, holidays and leave. External lead times are elapsed time, not internal hours.</li>
              <li>Microsoft documentation referenced was reviewed on {VERIFIED_ON}: {SOURCES.map((s) => s.title).join("; ")}.</li>
              <li>This tool is an independent prototype and is not affiliated with or endorsed by Microsoft.</li>
            </ul>
          </section>
        </CardContent>
      </Card>
      <Callout className="no-print mt-4">Full JSON backup contains every project, the resource pool and settings. Restore it from Settings → Data. It is not encrypted; keep it to synthetic data.</Callout>
    </div>
  );
}
