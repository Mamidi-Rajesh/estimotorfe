import { Plus, Trash2 } from "lucide-react";
import { useActive } from "@/store/AppStore";
import { PageHeader, NoProject, Callout, Computing, Kpi, RoleChip } from "@/components/shared/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NumberInput, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch, TableWrap, Th, Td } from "@/components/ui/misc";
import type { CostSettings, LicenseLine, LicenseStatus, Role } from "@/domain/types";
import { fmtMoney, fmtNum, uid } from "@/lib/utils";

const STATUS_HELP: Record<LicenseStatus, string> = {
  Covered: "Already owned and assigned",
  Incremental: "New purchase required",
  Unknown: "Validate with licensing desk",
  ThirdParty: "Non-Microsoft or cross-charged spend",
};

export function Cost() {
  const { project, est, cost, update } = useActive();
  if (!project) return <NoProject />;
  if (!est || !cost) return <Computing />;
  const c = project.cost;
  const cur = c.currency;
  const set = (patch: Partial<CostSettings>, msg?: string): void => update((p) => ({ ...p, cost: { ...p.cost, ...patch } }), msg ? { area: "Cost", message: msg } : undefined);
  const setUsage = (patch: Partial<CostSettings["usage"]>): void => update((p) => ({ ...p, cost: { ...p.cost, usage: { ...p.cost.usage, ...patch } } }));
  const setLine = (id: string, patch: Partial<LicenseLine>): void => set({ lines: c.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const u = cost.usage;
  return (
    <div>
      <PageHeader
        title="Cost, licensing & capacity"
        eyebrow={`${project.code} · ${project.name}`}
        description="Existing enterprise licensing is captured as manual inventory — never assumed to cover a scenario. Unknown prices stay TBC with a verification owner. No purchases or license changes are made."
      />
      <Callout tone="warning" className="mb-4" title="Rates and prices are manual inputs">
        Demo values are illustrative and are not Microsoft prices. Enter your agreement prices and price dates; verify entitlements (independent flows, service accounts, code apps end-user rights, request limits) against the sources register and your licensing desk.
      </Callout>
      <section aria-label="Cost indicators" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Labor (PERT base)" value={fmtMoney(cost.labor, cur)} sub={`${fmtNum(cost.laborHours)} h · blended ${fmtMoney(cost.blendedRate, cur)}/h`} />
        <Kpi label="Risk reserve + contingency" value={fmtMoney(cost.reserveCost + cost.contingencyCost, cur)} sub={`${fmtNum(est.riskReserve.hours + est.contingency.hours)} h at blended rate`} />
        <Kpi label="One-time total" value={fmtMoney(cost.oneTime, cur)} />
        <Kpi label="Incremental recurring / month" value={fmtMoney(cost.monthly.total, cur)} sub={`Licenses ${fmtMoney(cost.monthly.incremental, cur)} · 3rd party ${fmtMoney(cost.monthly.thirdParty, cur)} · support ${fmtMoney(cost.monthly.support, cur)}`} tone={cost.tbc.length ? "warning" : undefined} />
        <Kpi label="Annual recurring" value={fmtMoney(cost.annualRecurring, cur)} sub={c.taxPct ? `incl. ${c.taxPct}% tax` : "excl. tax"} />
        <Kpi label={`TCO (${cost.tcoYears} yr)`} value={fmtMoney(cost.tco, cur)} sub={cost.tbc.length ? `${cost.tbc.length} line(s) TBC — understated` : "All lines priced"} tone={cost.tbc.length ? "warning" : undefined} />
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader><div><CardTitle>Role rates & labor</CardTitle><CardDescription>One-time labor = Σ (role hours × role rate). Hours from the estimate's PERT base.</CardDescription></div></CardHeader>
          <CardContent>
            <TableWrap label="Role rates">
              <table className="w-full border-collapse">
                <thead><tr><Th>Role</Th><Th className="text-right">Hours</Th><Th className="w-28">Rate / h</Th><Th className="text-right">Cost</Th></tr></thead>
                <tbody>
                  {cost.roleCosts.map((r) => (
                    <tr key={r.role}>
                      <Td><RoleChip role={r.role} /></Td>
                      <Td className="text-right">{fmtNum(r.hours)}</Td>
                      <Td><NumberInput aria-label={`Rate for ${r.role}`} value={c.roleRates[r.role]} min={0} className="h-8" onCommit={(v) => set({ roleRates: { ...c.roleRates, [r.role as Role]: v ?? 0 } }, `Rate ${r.role} = ${v}`)} /></Td>
                      <Td className="text-right font-medium">{fmtMoney(r.cost, cur)}</Td>
                    </tr>
                  ))}
                  <tr className="bg-muted/50 font-semibold"><Td>Total</Td><Td className="text-right">{fmtNum(cost.laborHours)}</Td><Td /><Td className="text-right">{fmtMoney(cost.labor, cur)}</Td></tr>
                </tbody>
              </table>
            </TableWrap>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Currency (ISO code)">{(a) => <Input {...a} value={c.currency} maxLength={3} onChange={(e) => set({ currency: e.target.value.toUpperCase() || "USD" })} />}</Field>
              <label className="flex items-center gap-2 pt-5 text-sm"><Switch label="Include business SME cost" checked={c.includeBusinessCost} onCheckedChange={(v) => set({ includeBusinessCost: v }, `Business SME cost ${v ? "included" : "excluded"}`)} /> Include business SME time</label>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader>
            <div><CardTitle>License & capacity inventory</CardTitle><CardDescription>Covered · Incremental · Unknown/validate · Third party. Blank unit cost = TBC.</CardDescription></div>
            <Button size="sm" variant="outline" onClick={() => set({ lines: [...c.lines, { id: uid("lic"), label: "New line", category: "User license", status: "Unknown", quantity: 0, unitCostMonthly: null, priceDate: "", rateSource: "", verifyOwner: "", notes: "" }] }, "Added license line")}><Plus /> Add line</Button>
          </CardHeader>
          <CardContent>
            <TableWrap label="License lines">
              <table className="w-full min-w-[1000px] border-collapse">
                <thead><tr><Th>Item</Th><Th>Category</Th><Th>Status</Th><Th className="w-20">Qty</Th><Th className="w-28">Unit / month</Th><Th className="text-right">Monthly</Th><Th>Rate source & date</Th><Th>Verify owner</Th><Th><span className="sr-only">Delete</span></Th></tr></thead>
                <tbody>
                  {c.lines.map((l) => (
                    <tr key={l.id}>
                      <Td><Input aria-label="Item" value={l.label} onChange={(e) => setLine(l.id, { label: e.target.value })} className="h-8 min-w-[200px]" /><div className="mt-0.5 text-[11px] text-muted-foreground">{l.notes}</div></Td>
                      <Td><Select aria-label="Category" value={l.category} onChange={(e) => setLine(l.id, { category: e.target.value as LicenseLine["category"] })} className="h-8">{["User license", "Capacity", "Pay-as-you-go", "Storage", "Azure", "Third party", "Support"].map((x) => <option key={x}>{x}</option>)}</Select></Td>
                      <Td><Select aria-label="Status" title={STATUS_HELP[l.status]} value={l.status} onChange={(e) => setLine(l.id, { status: e.target.value as LicenseStatus })} className="h-8">{(["Covered", "Incremental", "Unknown", "ThirdParty"] as LicenseStatus[]).map((x) => <option key={x} value={x}>{x === "ThirdParty" ? "Third party" : x}</option>)}</Select></Td>
                      <Td><NumberInput aria-label="Quantity" value={l.quantity} min={0} className="h-8" onCommit={(v) => setLine(l.id, { quantity: v ?? 0 })} /></Td>
                      <Td><NumberInput aria-label="Unit cost per month" allowNull placeholder="TBC" value={l.unitCostMonthly} min={0} className="h-8" onCommit={(v) => setLine(l.id, { unitCostMonthly: v })} /></Td>
                      <Td className="text-right">{l.unitCostMonthly == null ? <Badge variant="warning">TBC</Badge> : l.status === "Covered" ? <span className="text-muted-foreground">{fmtMoney(l.unitCostMonthly * l.quantity, cur)} (sunk)</span> : fmtMoney(l.unitCostMonthly * l.quantity, cur)}</Td>
                      <Td><Input aria-label="Rate source" value={l.rateSource} onChange={(e) => setLine(l.id, { rateSource: e.target.value })} className="h-8 min-w-[160px]" /><Input aria-label="Price date" type="date" value={l.priceDate} onChange={(e) => setLine(l.id, { priceDate: e.target.value })} className="mt-1 h-8" /></Td>
                      <Td><Input aria-label="Verification owner" value={l.verifyOwner} placeholder="Owner" onChange={(e) => setLine(l.id, { verifyOwner: e.target.value })} className="h-8 min-w-[120px]" /></Td>
                      <Td><Button variant="ghost" size="iconSm" aria-label={`Delete ${l.label}`} onClick={() => set({ lines: c.lines.filter((x) => x.id !== l.id) }, `Removed line ${l.label}`)}><Trash2 /></Button></Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            {cost.tbc.length > 0 && <p className="mt-2 text-xs text-warning">TBC: {cost.tbc.map((l) => `${l.label} (owner: ${l.verifyOwner || "unassigned"})`).join("; ")}</p>}
          </CardContent>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><div><CardTitle>Usage & request volume</CardTitle><CardDescription>Daily requests = users × transactions × requests/transaction + scheduled runs × requests/run. Compared with the entitlement you enter.</CardDescription></div></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Users">{(a) => <NumberInput {...a} value={c.usage.users} min={0} onCommit={(v) => setUsage({ users: v ?? 0 })} />}</Field>
              <Field label="Transactions / user / day">{(a) => <NumberInput {...a} value={c.usage.transactionsPerUserPerDay} min={0} step={0.1} onCommit={(v) => setUsage({ transactionsPerUserPerDay: v ?? 0 })} />}</Field>
              <Field label="Requests / transaction">{(a) => <NumberInput {...a} value={c.usage.requestsPerTransaction} min={0} onCommit={(v) => setUsage({ requestsPerTransaction: v ?? 0 })} />}</Field>
              <Field label="Scheduled runs / day">{(a) => <NumberInput {...a} value={c.usage.scheduledRunsPerDay} min={0} onCommit={(v) => setUsage({ scheduledRunsPerDay: v ?? 0 })} />}</Field>
              <Field label="Requests / scheduled run">{(a) => <NumberInput {...a} value={c.usage.requestsPerScheduledRun} min={0} onCommit={(v) => setUsage({ requestsPerScheduledRun: v ?? 0 })} />}</Field>
              <Field label="Peak factor">{(a) => <NumberInput {...a} value={c.usage.peakFactor} min={1} step={0.1} onCommit={(v) => setUsage({ peakFactor: v ?? 1 })} />}</Field>
              <Field label="Entitlement / user / 24h" hint="Manual input — verify on the requests limits page">{(a) => <NumberInput {...a} allowNull placeholder="TBC" value={c.usage.entitlementPerUserPerDay} min={0} onCommit={(v) => setUsage({ entitlementPerUserPerDay: v })} />}</Field>
              <Field label="Non-licensed pool / 24h" hint="Service/application users">{(a) => <NumberInput {...a} allowNull placeholder="TBC" value={c.usage.nonLicensedPoolPerDay} min={0} onCommit={(v) => setUsage({ nonLicensedPoolPerDay: v })} />}</Field>
            </div>
            <div className="grid gap-2 rounded-md border bg-muted/30 p-3 text-sm sm:grid-cols-2">
              <div>Daily requests: <b className="tabular-nums">{fmtNum(u.dailyRequests)}</b></div>
              <div>Peak day: <b className="tabular-nums">{fmtNum(u.peakDailyRequests)}</b></div>
              <div>Entered entitlement: <b className="tabular-nums">{u.entitlementDaily == null ? "TBC" : fmtNum(u.entitlementDaily)}</b></div>
              <div>Status: <Badge variant={u.status.startsWith("Within") ? "success" : u.status.startsWith("Exceeds") ? "danger" : "warning"}>{u.status}</Badge>{u.headroomPct != null && <span className="ml-1 text-xs text-muted-foreground">{fmtNum(u.headroomPct)}% headroom</span>}</div>
            </div>
            <p className="text-xs text-muted-foreground">Pooled per-user allocations, per-flow limits, connector throttling and Dataverse service protection limits are separate constraints and may bind first. Unattended/service-account flows need explicit licensing analysis.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Storage, support & TCO settings</CardTitle></div></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Field label="Dataverse database GB required" hint="Estimate from entity volumes × record size">{(a) => <NumberInput {...a} allowNull placeholder="TBC" value={c.usage.dataverseGbRequired} min={0} step={0.5} onCommit={(v) => setUsage({ dataverseGbRequired: v })} />}</Field>
            <Field label="Dataverse database GB available" hint="Tenant pool headroom (manual)">{(a) => <NumberInput {...a} allowNull placeholder="TBC" value={c.usage.dataverseGbAvailable} min={0} step={0.5} onCommit={(v) => setUsage({ dataverseGbAvailable: v })} />}</Field>
            <div className="sm:col-span-2 text-sm">Storage status: <Badge variant={u.storageStatus === "OK" ? "success" : u.storageStatus === "Short" ? "danger" : "warning"}>{u.storageStatus}</Badge> <span className="text-xs text-muted-foreground">File and log capacity are tracked separately (add lines if relevant).</span></div>
            <Field label="Monthly support hours (post-hypercare)">{(a) => <NumberInput {...a} value={c.monthlySupportHours} min={0} onCommit={(v) => set({ monthlySupportHours: v ?? 0 }, `Support ${v} h/month`)} />}</Field>
            <Field label="Support rate / h">{(a) => <NumberInput {...a} value={c.supportRate} min={0} onCommit={(v) => set({ supportRate: v ?? 0 })} />}</Field>
            <Field label="Tax %">{(a) => <NumberInput {...a} value={c.taxPct} min={0} max={50} onCommit={(v) => set({ taxPct: v ?? 0 })} />}</Field>
            <Field label="TCO horizon (years)">{(a) => <NumberInput {...a} value={c.tcoYears} min={1} max={10} onCommit={(v) => set({ tcoYears: v ?? 3 })} />}</Field>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
