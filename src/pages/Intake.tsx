import * as React from "react";
import { Plus, Trash2, Wand2, Save, Paperclip, ArrowRight, ArrowLeft } from "lucide-react";
import { useActive, useStore } from "@/store/AppStore";
import { useNavigate } from "@/components/layout/navigate";
import { PageHeader, NoProject, Callout } from "@/components/shared/common";
import { useToast } from "@/components/shared/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input, NumberInput, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { TableWrap, Th, Td } from "@/components/ui/misc";
import type { DataEntity, Intake as IntakeT, Level, Project, SourceSystem, Stakeholder, Tristate } from "@/domain/types";
import { newProject } from "@/data/seed";
import { makeVersion } from "@/lib/versions";
import { uid } from "@/lib/utils";

type TextKey = { [K in keyof IntakeT]: IntakeT[K] extends string ? K : never }[keyof IntakeT];
const LEVELS: Level[] = ["Low", "Medium", "High"];
const TRI: Tristate[] = ["Yes", "No", "Unknown"];

export function Intake() {
  const { project, update, est, cost } = useActive();
  const toast = useToast();
  const [wizard, setWizard] = React.useState(false);
  if (!project) {
    return (
      <div>
        <PageHeader title="New project / intake" actions={<Button onClick={() => setWizard(true)}><Wand2 /> New estimate wizard</Button>} />
        <NoProject />
        <NewEstimateWizard open={wizard} onOpenChange={setWizard} />
      </div>
    );
  }
  const i = project.intake;
  const set = (patch: Partial<IntakeT>, msg?: string): void => update((p) => ({ ...p, intake: { ...p.intake, ...patch } }), msg ? { area: "Intake", message: msg } : undefined);
  const setP = (patch: Partial<Project>): void => update((p) => ({ ...p, ...patch }));

  const text = (key: TextKey, label: string, opts: { area?: boolean; hint?: string; placeholder?: string } = {}) => (
    <Field label={label} hint={opts.hint}>
      {(a) =>
        opts.area ? (
          <Textarea {...a} value={i[key] as string} placeholder={opts.placeholder ?? "Unknown — leave blank rather than guess"} onChange={(e) => set({ [key]: e.target.value } as Partial<IntakeT>)} />
        ) : (
          <Input {...a} value={i[key] as string} placeholder={opts.placeholder ?? "Unknown"} onChange={(e) => set({ [key]: e.target.value } as Partial<IntakeT>)} />
        )
      }
    </Field>
  );
  const level = (key: "criticality" | "uiFlexibility" | "processComplexity" | "relationalData" | "proDevSkills" | "makerSkills", label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(a) => (
        <Select {...a} value={i[key]} onChange={(e) => set({ [key]: e.target.value as Level }, `${label} set to ${e.target.value}`)}>
          {LEVELS.map((l) => <option key={l}>{l}</option>)}
        </Select>
      )}
    </Field>
  );
  const tri = (key: "externalUsers" | "offlineRequired", label: string) => (
    <Field label={label}>
      {(a) => (
        <Select {...a} value={i[key]} onChange={(e) => set({ [key]: e.target.value as Tristate }, `${label}: ${e.target.value}`)}>
          {TRI.map((l) => <option key={l}>{l}</option>)}
        </Select>
      )}
    </Field>
  );

  const unknowns = [i.userCount == null && "user count", i.concurrentUsers == null && "concurrency", !i.businessProblem && "business problem", !i.successMetrics && "success metrics", i.entities.some((e) => e.records == null) && "entity volumes", i.systems.some((s) => s.connector === "Unknown") && "connector tier"].filter(Boolean) as string[];

  return (
    <div>
      <PageHeader
        title="Project intake & discovery"
        eyebrow={`${project.code} · ${project.name}`}
        description="Capture what is known. Unknowns stay unknown — they lower confidence instead of being invented."
        actions={
          <>
            <Button variant="outline" onClick={() => setWizard(true)}><Wand2 /> New estimate wizard</Button>
            <Button
              onClick={() => {
                update((p) => ({ ...p, versions: [makeVersion(p, est, cost, `Intake snapshot ${p.versions.length + 1}`), ...p.versions].slice(0, 20) }), { area: "Versions", message: "Saved version from intake" });
                toast("Version saved");
              }}
            >
              <Save /> Save version
            </Button>
          </>
        }
      />
      {unknowns.length > 0 && (
        <Callout tone="warning" title="Known unknowns" className="mb-4">
          Still unknown: {unknowns.join(", ")}. These reduce the confidence score until confirmed.
        </Callout>
      )}
      <Tabs defaultValue="details">
        <TabsList aria-label="Intake sections">
          <TabsTrigger value="details">Project</TabsTrigger>
          <TabsTrigger value="business">Business context</TabsTrigger>
          <TabsTrigger value="users">Users & stakeholders</TabsTrigger>
          <TabsTrigger value="data">Data & systems</TabsTrigger>
          <TabsTrigger value="nfr">NFRs & constraints</TabsTrigger>
          <TabsTrigger value="files">Attachments</TabsTrigger>
        </TabsList>

        <TabsContent value="details">
          <Card>
            <CardContent className="grid gap-4 pt-4 md:grid-cols-2 xl:grid-cols-4">
              <Field label="Project name">{(a) => <Input {...a} value={project.name} onChange={(e) => setP({ name: e.target.value || project.name })} />}</Field>
              <Field label="Code">{(a) => <Input {...a} value={project.code} onChange={(e) => setP({ code: e.target.value })} />}</Field>
              <Field label="Status">
                {(a) => (
                  <Select {...a} value={project.status} onChange={(e) => update((p) => ({ ...p, status: e.target.value as Project["status"] }), { area: "Project", message: `Status → ${e.target.value}` })}>
                    {["Draft", "In review", "Approved", "Archived"].map((s) => <option key={s}>{s}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Portfolio priority" hint="1 = scheduled first against the shared pool">
                {(a) => <NumberInput {...a} value={project.plan.priority} min={1} max={99} onCommit={(v) => update((p) => ({ ...p, plan: { ...p.plan, priority: v ?? 5 } }))} />}
              </Field>
              <Field label="Description" className="md:col-span-2 xl:col-span-4">{(a) => <Textarea {...a} value={project.description} onChange={(e) => setP({ description: e.target.value })} />}</Field>
              {level("criticality", "Business criticality")}
              <Field label="Desired launch date">{(a) => <Input {...a} type="date" value={i.desiredLaunch} onChange={(e) => set({ desiredLaunch: e.target.value })} />}</Field>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="business">
          <Card>
            <CardContent className="grid gap-4 pt-4 md:grid-cols-2">
              {text("businessProblem", "Business problem", { area: true })}
              {text("outcomes", "Desired outcomes", { area: true })}
              {text("scope", "In scope", { area: true })}
              {text("outOfScope", "Out of scope", { area: true })}
              {text("asIs", "AS-IS process", { area: true })}
              {text("toBe", "TO-BE process", { area: true })}
              {text("successMetrics", "Success metrics", { area: true, hint: "Measurable targets, e.g. turnaround time" })}
              {text("businessRules", "Business rules", { area: true })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users" className="space-y-4">
          <Card>
            <CardContent className="grid gap-4 pt-4 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="Total users" hint="Blank = unknown">{(a) => <NumberInput {...a} allowNull value={i.userCount} min={0} placeholder="Unknown" onCommit={(v) => set({ userCount: v }, "User count updated")} />}</Field>
              <Field label="Peak concurrent users" hint="Blank = unknown">{(a) => <NumberInput {...a} allowNull value={i.concurrentUsers} min={0} placeholder="Unknown" onCommit={(v) => set({ concurrentUsers: v })} />}</Field>
              {tri("externalUsers", "External users in scope?")}
              {tri("offlineRequired", "Offline required?")}
              {text("geographies", "Geographies")}
              {text("timeZones", "Time zones")}
              {text("devices", "Devices")}
            </CardContent>
          </Card>
          <StakeholderTable list={i.stakeholders} onChange={(stakeholders) => set({ stakeholders })} />
        </TabsContent>

        <TabsContent value="data" className="space-y-4">
          <EntityTable list={i.entities} onChange={(entities) => set({ entities })} />
          <SystemTable list={i.systems} onChange={(systems) => set({ systems }, "Systems updated")} />
        </TabsContent>

        <TabsContent value="nfr">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Solution profile</CardTitle>
                <CardDescription>Drives the architecture decision matrix. Every score shows the rule behind it.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {level("uiFlexibility", "UI flexibility need")}
              {level("processComplexity", "Process / CRUD complexity")}
              {level("relationalData", "Relational data & security")}
              {level("makerSkills", "Team low-code capability")}
              {level("proDevSkills", "Team React/TypeScript capability")}
            </CardContent>
          </Card>
          <Card className="mt-4">
            <CardContent className="grid gap-4 pt-4 md:grid-cols-2">
              {text("security", "Security requirements", { area: true })}
              {text("accessibility", "Accessibility requirements", { area: true })}
              {text("compliance", "Compliance requirements", { area: true })}
              {text("availabilitySla", "Availability & SLA", { area: true })}
              {text("technicalConstraints", "Technical constraints", { area: true })}
              {text("existingAssets", "Existing assets & licenses", { area: true })}
              {text("dependencyTeams", "Dependency teams", { area: true })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="files">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Attachments (metadata only)</CardTitle>
                <CardDescription>Only file name, size and type are recorded. File contents are never read, uploaded or stored.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
                <Paperclip className="size-4" aria-hidden /> Add file reference
                <input
                  type="file"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    const files = [...(e.target.files ?? [])].map((f) => ({ id: uid("att"), name: f.name, size: f.size, type: f.type || "unknown", addedAt: new Date().toISOString() }));
                    set({ attachments: [...i.attachments, ...files] }, `Added ${files.length} attachment reference(s)`);
                    e.target.value = "";
                  }}
                />
              </label>
              {i.attachments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No attachment references yet.</p>
              ) : (
                <ul className="divide-y rounded-md border">
                  {i.attachments.map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span className="min-w-0 truncate">{f.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{(f.size / 1024).toFixed(1)} KB · {f.type}</span>
                      <Button variant="ghost" size="iconSm" aria-label={`Remove ${f.name}`} onClick={() => set({ attachments: i.attachments.filter((x) => x.id !== f.id) })}><Trash2 /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <NewEstimateWizard open={wizard} onOpenChange={setWizard} />
    </div>
  );
}

function StakeholderTable({ list, onChange }: { list: Stakeholder[]; onChange: (l: Stakeholder[]) => void }) {
  const upd = (id: string, patch: Partial<Stakeholder>): void => onChange(list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Stakeholders & personas</CardTitle>
          <CardDescription>Synthetic role labels only — no personal names. Interview effort scales with this list.</CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={() => onChange([...list, { id: uid("sh"), name: "New persona", role: "", interest: "" }])}><Plus /> Add</Button>
      </CardHeader>
      <CardContent>
        <TableWrap label="Stakeholders">
          <table className="w-full min-w-[560px] border-collapse">
            <thead><tr><Th>Persona / group</Th><Th>Role</Th><Th>Interest</Th><Th className="w-10"><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id}>
                  <Td><Input aria-label="Persona" value={s.name} onChange={(e) => upd(s.id, { name: e.target.value })} /></Td>
                  <Td><Input aria-label="Role" value={s.role} onChange={(e) => upd(s.id, { role: e.target.value })} /></Td>
                  <Td><Input aria-label="Interest" value={s.interest} onChange={(e) => upd(s.id, { interest: e.target.value })} /></Td>
                  <Td><Button variant="ghost" size="iconSm" aria-label={`Remove ${s.name}`} onClick={() => onChange(list.filter((x) => x.id !== s.id))}><Trash2 /></Button></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </CardContent>
    </Card>
  );
}

function EntityTable({ list, onChange }: { list: DataEntity[]; onChange: (l: DataEntity[]) => void }) {
  const upd = (id: string, patch: Partial<DataEntity>): void => onChange(list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Data entities</CardTitle>
          <CardDescription>Volume, retention and sensitivity drive data-store scoring and storage estimates. Blank = unknown.</CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={() => onChange([...list, { id: uid("en"), name: "New entity", records: null, growthPerYear: null, retentionYears: null, sensitivity: "Unknown", owner: "" }])}><Plus /> Add</Button>
      </CardHeader>
      <CardContent>
        <TableWrap label="Data entities">
          <table className="w-full min-w-[820px] border-collapse">
            <thead><tr><Th>Entity</Th><Th>Records</Th><Th>Growth / yr</Th><Th>Retention (yrs)</Th><Th>Sensitivity</Th><Th>Owner</Th><Th className="w-10"><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id}>
                  <Td><Input aria-label="Entity name" value={s.name} onChange={(e) => upd(s.id, { name: e.target.value })} /></Td>
                  <Td><NumberInput aria-label="Records" allowNull placeholder="Unknown" value={s.records} min={0} onCommit={(v) => upd(s.id, { records: v })} /></Td>
                  <Td><NumberInput aria-label="Growth per year" allowNull placeholder="Unknown" value={s.growthPerYear} min={0} onCommit={(v) => upd(s.id, { growthPerYear: v })} /></Td>
                  <Td><NumberInput aria-label="Retention years" allowNull placeholder="Unknown" value={s.retentionYears} min={0} onCommit={(v) => upd(s.id, { retentionYears: v })} /></Td>
                  <Td>
                    <Select aria-label="Sensitivity" value={s.sensitivity} onChange={(e) => upd(s.id, { sensitivity: e.target.value as DataEntity["sensitivity"] })}>
                      {["Public", "Internal", "Confidential", "Restricted", "Unknown"].map((x) => <option key={x}>{x}</option>)}
                    </Select>
                  </Td>
                  <Td><Input aria-label="Owner" value={s.owner} onChange={(e) => upd(s.id, { owner: e.target.value })} /></Td>
                  <Td><Button variant="ghost" size="iconSm" aria-label={`Remove ${s.name}`} onClick={() => onChange(list.filter((x) => x.id !== s.id))}><Trash2 /></Button></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </CardContent>
    </Card>
  );
}

function SystemTable({ list, onChange }: { list: SourceSystem[]; onChange: (l: SourceSystem[]) => void }) {
  const upd = (id: string, patch: Partial<SourceSystem>): void => onChange(list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Source systems & integrations</CardTitle>
          <CardDescription>Mock systems only. Owner team, connector tier, auth and sandbox availability feed integration tasks, blockers and licensing.</CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={() => onChange([...list, { id: uid("sys"), name: "New system", kind: "Other", ownerTeam: "", connector: "Unknown", direction: "Inbound", novelty: 1, sandboxAvailable: "Unknown", authModel: "", notes: "" }])}><Plus /> Add</Button>
      </CardHeader>
      <CardContent>
        <TableWrap label="Source systems">
          <table className="w-full min-w-[1080px] border-collapse">
            <thead><tr><Th>System</Th><Th>Kind</Th><Th>Owner team</Th><Th>Connector</Th><Th>Direction</Th><Th>Novelty</Th><Th>Sandbox</Th><Th>Auth / identity</Th><Th className="w-10"><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id}>
                  <Td><Input aria-label="System name" value={s.name} onChange={(e) => upd(s.id, { name: e.target.value })} /></Td>
                  <Td>
                    <Select aria-label="Kind" value={s.kind} onChange={(e) => upd(s.id, { kind: e.target.value as SourceSystem["kind"] })}>
                      {["ServiceNow", "Workday", "SAP", "SharePoint", "Dataverse", "SQL", "CustomAPI", "Other"].map((x) => <option key={x}>{x}</option>)}
                    </Select>
                  </Td>
                  <Td><Input aria-label="Owner team" value={s.ownerTeam} onChange={(e) => upd(s.id, { ownerTeam: e.target.value })} /></Td>
                  <Td>
                    <Select aria-label="Connector tier" value={s.connector} onChange={(e) => upd(s.id, { connector: e.target.value as SourceSystem["connector"] })}>
                      {["Standard", "Premium", "Custom", "Unknown"].map((x) => <option key={x}>{x}</option>)}
                    </Select>
                  </Td>
                  <Td>
                    <Select aria-label="Direction" value={s.direction} onChange={(e) => upd(s.id, { direction: e.target.value as SourceSystem["direction"] })}>
                      {["Inbound", "Outbound", "Bidirectional"].map((x) => <option key={x}>{x}</option>)}
                    </Select>
                  </Td>
                  <Td>
                    <Select aria-label="Novelty to team" value={s.novelty} onChange={(e) => upd(s.id, { novelty: Number(e.target.value) as 0 | 1 | 2 })}>
                      <option value={0}>Known pattern</option>
                      <option value={1}>Some experience</option>
                      <option value={2}>New to team</option>
                    </Select>
                  </Td>
                  <Td>
                    <Select aria-label="Sandbox available" value={s.sandboxAvailable} onChange={(e) => upd(s.id, { sandboxAvailable: e.target.value as Tristate })}>
                      {TRI.map((x) => <option key={x}>{x}</option>)}
                    </Select>
                  </Td>
                  <Td><Input aria-label="Auth model" value={s.authModel} placeholder="Unknown" onChange={(e) => upd(s.id, { authModel: e.target.value })} /></Td>
                  <Td><Button variant="ghost" size="iconSm" aria-label={`Remove ${s.name}`} onClick={() => onChange(list.filter((x) => x.id !== s.id))}><Trash2 /></Button></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <p className="mt-2 text-xs text-muted-foreground">Never enter credentials or secrets. Identity notes should describe the approach (e.g. "service principal, to confirm"), not values.</p>
      </CardContent>
    </Card>
  );
}

/* ---------------- Wizard ---------------- */

export function NewEstimateWizard({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { addProject } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = React.useState(0);
  const [d, setD] = React.useState({ name: "", code: "", problem: "", criticality: "Medium" as Level, users: "", ui: "Medium" as Level, process: "Medium" as Level, relational: "Medium" as Level, maker: "Medium" as Level, pro: "Medium" as Level, external: "No" as Tristate, start: "2027-01-15" });
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (open) {
      setStep(0);
      setErr(null);
    }
  }, [open]);
  const steps = ["Basics", "Problem & scale", "Solution profile", "Review"];
  const next = (): void => {
    if (step === 0 && !d.name.trim()) return setErr("Enter a project name.");
    if (step === 1 && d.users && !(Number(d.users) >= 0)) return setErr("Users must be a number or blank.");
    setErr(null);
    setStep((s) => Math.min(3, s + 1));
  };
  const create = (): void => {
    const id = uid("p");
    const p = newProject(id, d.name.trim());
    p.code = d.code.trim() || p.code;
    p.intake = { ...p.intake, businessProblem: d.problem, criticality: d.criticality, userCount: d.users === "" ? null : Number(d.users), uiFlexibility: d.ui, processComplexity: d.process, relationalData: d.relational, makerSkills: d.maker, proDevSkills: d.pro, externalUsers: d.external };
    p.plan = { ...p.plan, startDate: d.start || "2027-01-15" };
    addProject(p);
    onOpenChange(false);
    toast(`Project "${p.name}" created`);
    navigate("requirements");
  };
  const sel = (label: string, value: string, onChange: (v: string) => void, options: string[]) => (
    <Field label={label}>{(a) => <Select {...a} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</Select>}</Field>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogTitle>New estimate</DialogTitle>
        <DialogDescription>Create a project shell. You will add stories and acceptance criteria next.</DialogDescription>
        <ol className="mt-4 flex flex-wrap gap-2" aria-label="Wizard steps">
          {steps.map((s, idx) => (
            <li key={s}>
              <Badge variant={idx === step ? "navy" : idx < step ? "default" : "muted"} aria-current={idx === step ? "step" : undefined}>
                {idx + 1}. {s}
              </Badge>
            </li>
          ))}
        </ol>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {step === 0 && (
            <>
              <Field label="Project name" error={err}>{(a) => <Input {...a} autoFocus value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />}</Field>
              <Field label="Code (optional)">{(a) => <Input {...a} value={d.code} onChange={(e) => setD({ ...d, code: e.target.value })} />}</Field>
              <Field label="Planned start date" hint="Example: January 15, 2027">{(a) => <Input {...a} type="date" value={d.start} onChange={(e) => setD({ ...d, start: e.target.value })} />}</Field>
            </>
          )}
          {step === 1 && (
            <>
              <Field label="Business problem" className="sm:col-span-2">{(a) => <Textarea {...a} value={d.problem} onChange={(e) => setD({ ...d, problem: e.target.value })} placeholder="What is broken today, for whom?" />}</Field>
              {sel("Business criticality", d.criticality, (v) => setD({ ...d, criticality: v as Level }), LEVELS)}
              <Field label="Total users" hint="Leave blank if unknown" error={err}>{(a) => <Input {...a} inputMode="numeric" value={d.users} onChange={(e) => setD({ ...d, users: e.target.value })} />}</Field>
              {sel("External users in scope?", d.external, (v) => setD({ ...d, external: v as Tristate }), TRI)}
            </>
          )}
          {step === 2 && (
            <>
              {sel("UI flexibility need", d.ui, (v) => setD({ ...d, ui: v as Level }), LEVELS)}
              {sel("Process / CRUD complexity", d.process, (v) => setD({ ...d, process: v as Level }), LEVELS)}
              {sel("Relational data & security", d.relational, (v) => setD({ ...d, relational: v as Level }), LEVELS)}
              {sel("Team low-code capability", d.maker, (v) => setD({ ...d, maker: v as Level }), LEVELS)}
              {sel("Team React/TypeScript capability", d.pro, (v) => setD({ ...d, pro: v as Level }), LEVELS)}
            </>
          )}
          {step === 3 && (
            <div className="sm:col-span-2 space-y-2 text-sm">
              <p><b>{d.name}</b> {d.code && `(${d.code})`} — starts {d.start}</p>
              <p className="text-muted-foreground">{d.problem || "Business problem not captured yet (stays unknown)."}</p>
              <p>Criticality {d.criticality} · users {d.users || "unknown"} · external users {d.external}</p>
              <p>Profile: UI {d.ui}, process {d.process}, relational {d.relational}, low-code {d.maker}, pro-code {d.pro}</p>
              <Callout>No team is assigned yet; add people in the planner after estimating.</Callout>
            </div>
          )}
        </div>
        <DialogFooter>
          {step > 0 && <Button variant="outline" onClick={() => setStep(step - 1)}><ArrowLeft /> Back</Button>}
          {step < 3 ? <Button onClick={next}>Next <ArrowRight /></Button> : <Button onClick={create}>Create project</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
