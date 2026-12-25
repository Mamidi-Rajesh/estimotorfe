import * as React from "react";
import { Upload, Download, RotateCcw, Trash2, Search, Database, Info, SlidersHorizontal, BookOpen } from "lucide-react";
import { useStore } from "@/store/AppStore";
import { PageHeader, Callout, RoleChip, Illustrative } from "@/components/shared/common";
import { useToast } from "@/components/shared/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input, NumberInput, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch, TableWrap, Th, Td } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { DEFAULT_CATALOG } from "@/data/catalog";
import { DEFAULT_RATES } from "@/data/seed";
import { exportEnvelope, validateState, STORAGE_KEY } from "@/store/persistence";
import { downloadText } from "@/lib/csv";
import { todayISO } from "@/lib/dates";
import { PHASE_LABEL, ROLES, ROLE_LABEL, type AppState, type CatalogEntry, type Complexity, type OMP } from "@/domain/types";
import { pert, validOmp } from "@/engine/estimation";
import { round1 } from "@/lib/utils";

export function SettingsPage() {
  return (
    <div>
      <PageHeader title="Settings & baseline catalog" description="Tune the illustrative baselines and rates, manage local data, and read the prototype's limits." />
      <Tabs defaultValue="catalog">
        <TabsList aria-label="Settings sections" className="flex-wrap">
          <TabsTrigger value="catalog"><SlidersHorizontal /> Baseline catalog</TabsTrigger>
          <TabsTrigger value="general"><Info /> Rates & display</TabsTrigger>
          <TabsTrigger value="data"><Database /> Data</TabsTrigger>
          <TabsTrigger value="about"><BookOpen /> Limits & roadmap</TabsTrigger>
        </TabsList>
        <TabsContent value="catalog"><Catalog /></TabsContent>
        <TabsContent value="general"><General /></TabsContent>
        <TabsContent value="data"><DataMgmt /></TabsContent>
        <TabsContent value="about"><About /></TabsContent>
      </Tabs>
    </div>
  );
}

const BANDS: Complexity[] = ["Simple", "Medium", "Complex"];

function Catalog() {
  const { state, setSettings } = useStore();
  const toast = useToast();
  const [q, setQ] = React.useState("");
  const [tech, setTech] = React.useState("All");
  const [confirmReset, setConfirmReset] = React.useState(false);
  const cat = state.settings.catalog;
  const techs = [...new Set(cat.map((c) => c.technology))];
  const list = cat.filter((c) => (tech === "All" || c.technology === tech) && (!q || `${c.id} ${c.name} ${c.category}`.toLowerCase().includes(q.toLowerCase())));
  const setOmp = (id: string, band: Complexity, k: keyof OMP, v: number): void =>
    setSettings((s) => ({ ...s, catalog: s.catalog.map((c) => (c.id === id ? { ...c, hours: { ...c.hours, [band]: { ...c.hours[band], [k]: v } } } : c)) }));
  const changed = (c: CatalogEntry): boolean => { const d = DEFAULT_CATALOG.find((x) => x.id === c.id); return !d || JSON.stringify(d.hours) !== JSON.stringify(c.hours); };
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Baseline catalog <Illustrative /></CardTitle>
          <CardDescription>Optimistic / most likely / pessimistic hours per unit for each complexity band. Every project recalculates immediately. Calibrate with historical actuals in the Estimation Studio.</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => setConfirmReset(true)}><RotateCcw /> Restore defaults</Button>
      </CardHeader>
      <CardContent>
        <div className="mb-3 flex flex-wrap gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input aria-label="Search catalog" placeholder="Search id, name, category" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
          </div>
          <Select aria-label="Technology filter" value={tech} onChange={(e) => setTech(e.target.value)} className="w-44"><option value="All">All technologies</option>{techs.map((t) => <option key={t}>{t}</option>)}</Select>
        </div>
        <TableWrap label="Baseline catalog">
          <table className="w-full min-w-[1180px] border-collapse text-xs">
            <thead>
              <tr><Th rowSpan={2}>Entry</Th><Th rowSpan={2}>Role · phase</Th><Th rowSpan={2}>Unit</Th>{BANDS.map((b) => <Th key={b} colSpan={3} className="border-l text-center">{b}</Th>)}<Th rowSpan={2} className="text-right">PERT (M)</Th></tr>
              <tr>{BANDS.flatMap((b) => (["o", "m", "p"] as const).map((k) => <Th key={b + k} className={k === "o" ? "border-l text-center" : "text-center"}>{k.toUpperCase()}</Th>))}</tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id}>
                  <Td className="min-w-[200px]"><div className="font-medium">{c.name}{changed(c) && <Badge variant="warning" className="ml-1">edited</Badge>}</div><div className="font-mono text-[10px] text-muted-foreground">{c.id}</div></Td>
                  <Td><RoleChip role={c.role} short /><div className="mt-0.5 text-[10px] text-muted-foreground">{PHASE_LABEL[c.phase].replace(/^[A-I]\. /, "")}</div></Td>
                  <Td>{c.unit}</Td>
                  {BANDS.flatMap((b) => {
                    const bad = !!validOmp(c.hours[b]);
                    return (["o", "m", "p"] as const).map((k) => (
                      <Td key={b + k} className={k === "o" ? "border-l" : undefined}>
                        <NumberInput aria-label={`${c.name} ${b} ${k.toUpperCase()}`} aria-invalid={bad || undefined} value={c.hours[b][k]} min={0} max={2000} step={0.5} className={bad ? "h-7 w-14 border-destructive px-1.5 text-xs" : "h-7 w-14 px-1.5 text-xs"} onCommit={(v) => setOmp(c.id, b, k, v ?? 0)} />
                      </Td>
                    ));
                  })}
                  <Td className="text-right tabular-nums">{!validOmp(c.hours.Medium) ? round1(pert(c.hours.Medium)) : <span className="text-destructive">O≤M≤P</span>}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <p className="mt-2 text-[11px] text-muted-foreground">Invalid ranges (O &gt; M or M &gt; P) are highlighted; the engine falls back to the default for that entry until fixed.</p>
      </CardContent>
      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent>
          <DialogTitle>Restore default baselines?</DialogTitle>
          <DialogDescription>All catalog edits are replaced by the illustrative defaults. Projects re-estimate immediately; task-level overrides are kept.</DialogDescription>
          <DialogFooter><Button variant="outline" onClick={() => setConfirmReset(false)}>Cancel</Button><Button variant="destructive" onClick={() => { setSettings((s) => ({ ...s, catalog: DEFAULT_CATALOG })); setConfirmReset(false); toast("Default baselines restored"); }}>Restore defaults</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function General() {
  const { state, setSettings } = useStore();
  const s = state.settings;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><div><CardTitle>Default role rates <Illustrative /></CardTitle><CardDescription>Used for new projects and new pool members. Each project keeps its own rate card in Cost & Licensing.</CardDescription></div></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="Currency code" hint="Display only, e.g. USD, EUR, INR">{(a) => <Input {...a} value={s.currency} maxLength={3} onChange={(e) => setSettings((x) => ({ ...x, currency: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") }))} />}</Field>
          <div />
          {ROLES.map((r) => <Field key={r} label={`${ROLE_LABEL[r]} / hour`}>{(a) => <NumberInput {...a} value={s.defaultRates[r]} min={0} onCommit={(v) => setSettings((x) => ({ ...x, defaultRates: { ...x.defaultRates, [r]: v ?? 0 } }))} />}</Field>)}
          <Button variant="outline" size="sm" className="sm:col-span-2 justify-self-start" onClick={() => setSettings((x) => ({ ...x, defaultRates: { ...DEFAULT_RATES } }))}><RotateCcw /> Restore illustrative rates</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><div><CardTitle>Display & accessibility</CardTitle><CardDescription>Also respects your operating system's reduced-motion setting.</CardDescription></div></CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center justify-between gap-3 text-sm"><span><b>High contrast</b><br /><span className="text-xs text-muted-foreground">Stronger borders and text, no tinted fills.</span></span><Switch label="High contrast" checked={s.highContrast} onCheckedChange={(v) => setSettings((x) => ({ ...x, highContrast: v }))} /></label>
          <label className="flex items-center justify-between gap-3 text-sm"><span><b>Reduce motion</b><br /><span className="text-xs text-muted-foreground">Turns off transitions and animated charts.</span></span><Switch label="Reduce motion" checked={s.reducedMotion} onCheckedChange={(v) => setSettings((x) => ({ ...x, reducedMotion: v }))} /></label>
        </CardContent>
      </Card>
    </div>
  );
}

function DataMgmt() {
  const { state, replaceState, resetDemo, deleteProject } = useStore();
  const toast = useToast();
  const [pending, setPending] = React.useState<AppState | null>(null);
  const [importErr, setImportErr] = React.useState<string | null>(null);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [resetText, setResetText] = React.useState("");
  const [delId, setDelId] = React.useState<string | null>(null);
  const [delText, setDelText] = React.useState("");
  const fileRef = React.useRef<HTMLInputElement>(null);
  const size = React.useMemo(() => { try { return (localStorage.getItem(STORAGE_KEY) ?? "").length; } catch { return 0; } }, [state]);
  const delProject = state.projects.find((p) => p.id === delId);

  const onFile = async (f: File | undefined): Promise<void> => {
    setImportErr(null);
    if (!f) return;
    if (f.size > 10_000_000) return setImportErr("File is larger than 10 MB — not a backup from this tool.");
    try {
      const res = validateState(JSON.parse(await f.text()));
      if (res.ok) setPending(res.state);
      else setImportErr(res.error);
    } catch {
      setImportErr("Not valid JSON.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><div><CardTitle>Backup & restore</CardTitle><CardDescription>Versioned JSON with schema validation and migration. Stored locally in this browser ({(size / 1024).toFixed(0)} KB used).</CardDescription></div></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { downloadText(`estimation-workbench_${todayISO()}.json`, exportEnvelope(state), "application/json"); toast("Backup downloaded"); }}><Download /> Export all data</Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload /> Import backup…</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Choose backup file" onChange={(e) => void onFile(e.target.files?.[0])} />
          </div>
          {importErr && <p role="alert" className="text-sm text-destructive">Import rejected: {importErr}</p>}
          <Callout>Browser storage is demo-only, not secure tenant storage. Use synthetic data; never store credentials or personal data.</Callout>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><div><CardTitle>Projects</CardTitle><CardDescription>Delete one project, or restore the four demo projects and pool.</CardDescription></div></CardHeader>
        <CardContent className="space-y-3">
          <ul className="divide-y rounded-md border">
            {state.projects.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 truncate"><b>{p.code}</b> {p.name} {p.isDemo && <Badge variant="muted">demo</Badge>}</span>
                <Button size="iconSm" variant="ghost" aria-label={`Delete ${p.name}`} onClick={() => { setDelId(p.id); setDelText(""); }}><Trash2 /></Button>
              </li>
            ))}
          </ul>
          <Button variant="destructive" onClick={() => { setResetOpen(true); setResetText(""); }}><RotateCcw /> Reset to demo data…</Button>
        </CardContent>
      </Card>

      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent>
          <DialogTitle>Replace all local data?</DialogTitle>
          <DialogDescription>The backup is valid: {pending?.projects.length} projects, {pending?.resources.length} pool members, {pending?.settings.catalog.length} catalog entries. Everything currently in this browser will be replaced. Export first if unsure.</DialogDescription>
          <DialogFooter><Button variant="outline" onClick={() => setPending(null)}>Cancel</Button><Button onClick={() => { if (pending) { replaceState(pending); toast("Backup restored"); } setPending(null); }}>Replace data</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogTitle>Reset to demo data</DialogTitle>
          <DialogDescription>Deletes every project, scenario, version and pool change in this browser, then reloads the four demo projects. This cannot be undone.</DialogDescription>
          <Field label='Type RESET to confirm' className="mt-3">{(a) => <Input {...a} value={resetText} onChange={(e) => setResetText(e.target.value)} autoComplete="off" />}</Field>
          <DialogFooter><Button variant="outline" onClick={() => setResetOpen(false)}>Cancel</Button><Button variant="destructive" disabled={resetText !== "RESET"} onClick={() => { resetDemo(); setResetOpen(false); }}>Reset everything</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!delProject} onOpenChange={(o) => !o && setDelId(null)}>
        <DialogContent>
          <DialogTitle>Delete {delProject?.name}?</DialogTitle>
          <DialogDescription>Removes the project with its versions, scenarios and audit trail. Its pool allocations are released.</DialogDescription>
          <Field label={`Type ${delProject?.code ?? ""} to confirm`} className="mt-3">{(a) => <Input {...a} value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" />}</Field>
          <DialogFooter><Button variant="outline" onClick={() => setDelId(null)}>Cancel</Button><Button variant="destructive" disabled={!delProject || delText !== delProject.code} onClick={() => { if (delProject) { deleteProject(delProject.id); toast(`${delProject.code} deleted`); } setDelId(null); }}>Delete project</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function About() {
  const block = (title: string, items: string[]) => (
    <Card>
      <CardHeader><div><CardTitle>{title}</CardTitle></div></CardHeader>
      <CardContent><ul className="list-disc space-y-1.5 pl-5 text-sm">{items.map((i) => <li key={i}>{i}</li>)}</ul></CardContent>
    </Card>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {block("What this prototype is not", [
        "No backend, database, sign-in, tenant connection, Azure DevOps read, AI service or deployment. All processing runs in this browser.",
        "Extraction from pasted text and files is deterministic rule-based parsing with visible evidence — not AI.",
        "Baseline hours and rates are illustrative. Licence lines are manual inputs; no prices, entitlements or purchases.",
        "Browser storage is demo-only and unencrypted. Use synthetic data only.",
        "Independent prototype — not affiliated with or endorsed by Microsoft.",
      ])}
      {block("Path to production (future work, needs approvals)", [
        "Replace the local store with a Dataverse or API adapter behind the same repository interface (store/persistence.ts is the only storage touchpoint).",
        "Azure DevOps import via an approved app registration and read-only scopes, mapped through the existing import mapper.",
        "Optional AI-assisted extraction behind the same suggestion/evidence UI, with human acceptance retained.",
        "Tenant work requires admin approval: environments, DLP policies, licences, PAC CLI/pipelines and security review.",
      ])}
      {block("Migrating to Power Apps code apps", [
        "Code apps host a React/TypeScript single-page app inside Power Platform; check current preview status, licensing and region availability in the Architecture → Sources tab before committing.",
        "Pure engines (engine/*) have no browser or storage dependencies and can move unchanged.",
        "Swap persistence for Dataverse tables through the code apps SDK/connectors; keep the zod schema as the validation layer.",
        "Package and deploy with the officially documented PAC CLI steps into a managed solution, through ALM pipelines (dev → test → prod).",
        "Re-test accessibility, DLP-blocked connectors and environment variables in the target tenant.",
      ])}
      {block("Algorithms in one place", [
        "PERT expected = (O + 4M + P) ÷ 6 per task; base = Σ unique counted tasks.",
        "Scenario totals: low = ΣO, likely = ΣM, high = ΣP (not statistically combined).",
        "Risk reserve = Σ probability × impact for risks not already inside task ranges; contingency = % of base, shown separately.",
        "Schedule: topological order with cycle detection, CPM longest path, then day-by-day resource levelling with calendars, leave and shared-pool bookings.",
      ])}
    </div>
  );
}
