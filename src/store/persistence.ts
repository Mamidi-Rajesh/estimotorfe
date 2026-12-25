import { z } from "zod";
import type { AppState, Project } from "@/domain/types";
import { SCHEMA_VERSION, newProject, seedState } from "@/data/seed";

/**
 * Demo-only browser persistence. localStorage is NOT secure tenant storage:
 * never put real enterprise, personal or financial data here.
 */
export const STORAGE_KEY = "mpse.state";
const BACKUP_PREFIX = "mpse.corrupt.";

const omp = z.object({ o: z.number().finite().min(0), m: z.number().finite().min(0), p: z.number().finite().min(0) });
const role = z.enum(["PM", "BA", "ARCH", "UX", "DEV", "QA", "DEVOPS", "SUPPORT", "BUSINESS"]);
const phase = z.enum(["DISCOVERY", "ARCHITECTURE", "DESIGN", "BUILD", "TEST", "ALM", "KT", "HYPERCARE", "PM"]);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const storySchema = z
  .object({
    id: z.string().min(1),
    sourceId: z.string(),
    type: z.enum(["Epic", "Feature", "Story"]),
    title: z.string(),
    acceptanceCriteria: z.array(z.object({ id: z.string(), sourceId: z.string(), text: z.string(), format: z.enum(["GWT", "FREE"]) }).passthrough()),
    features: z
      .object({
        screens: z.number().min(0),
        fields: z.number().min(0),
        clientRules: z.number().min(0),
        serverRules: z.number().min(0),
        submit: z.boolean(),
        automation: z.enum(["none", "notify", "approval", "scheduled", "orchestration"]),
        integrationIds: z.array(z.string()),
        newEntities: z.number().min(0),
        reports: z.number().min(0),
      })
      .passthrough(),
    drivers: z.record(z.number().min(0).max(2)),
    inScope: z.boolean(),
  })
  .passthrough();

const projectSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    status: z.enum(["Draft", "In review", "Approved", "Archived"]),
    intake: z.object({ systems: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()), stakeholders: z.array(z.any()), entities: z.array(z.any()) }).passthrough(),
    stories: z.array(storySchema),
    manualTasks: z.array(z.object({ key: z.string(), name: z.string(), phase, role, omp, predecessorKeys: z.array(z.string()), maxAssignees: z.number().min(1) }).passthrough()),
    taskOverrides: z.record(z.object({ omp, reason: z.string(), at: z.string() })),
    excludedTaskKeys: z.array(z.string()),
    estimate: z.object({ managementContingencyPct: z.number().min(0).max(100), defectBufferPct: z.number().min(0).max(100), pmPct: z.number().min(0).max(100) }).passthrough(),
    raid: z.array(z.object({ id: z.string(), type: z.string(), title: z.string() }).passthrough()),
    deliverables: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()),
    cost: z.object({ currency: z.string(), roleRates: z.record(z.number().min(0)), lines: z.array(z.any()), usage: z.object({ users: z.number().min(0) }).passthrough() }).passthrough(),
    plan: z.object({ startDate: isoDate, team: z.array(z.object({ resourceId: z.string(), allocationPct: z.number().min(0).max(100) })), holidays: z.array(z.object({ date: isoDate, label: z.string() })) }).passthrough(),
  })
  .passthrough();

const resourceSchema = z
  .object({
    id: z.string().min(1),
    name: z.string(),
    role,
    availabilityPct: z.number().min(0).max(100),
    hoursPerDay: z.number().min(0).max(24),
    rate: z.number().min(0),
    leave: z.array(z.object({ from: isoDate, to: isoDate }).passthrough()),
  })
  .passthrough();

export const stateSchema = z
  .object({
    schemaVersion: z.number().int(),
    projects: z.array(projectSchema),
    resources: z.array(resourceSchema),
    settings: z.object({ catalog: z.array(z.object({ id: z.string(), hours: z.record(omp) }).passthrough()), historical: z.array(z.any()) }).passthrough(),
    activeProjectId: z.string().nullable(),
  })
  .passthrough();

/** Fill any fields missing from older saves with current defaults (migration-safe). */
function normaliseProject(raw: Project): Project {
  const d = newProject(raw.id, raw.name);
  return {
    ...d,
    ...raw,
    intake: { ...d.intake, ...raw.intake },
    estimate: { ...d.estimate, ...raw.estimate },
    hypercare: { ...d.hypercare, ...raw.hypercare },
    architecture: { ...d.architecture, ...raw.architecture },
    cost: { ...d.cost, ...raw.cost, usage: { ...d.cost.usage, ...raw.cost?.usage }, roleRates: { ...d.cost.roleRates, ...raw.cost?.roleRates } },
    plan: { ...d.plan, ...raw.plan },
    approval: { ...d.approval, ...raw.approval },
    scenarios: raw.scenarios ?? [],
    versions: raw.versions ?? [],
    audit: raw.audit ?? [],
    deliverables: (raw.deliverables ?? d.deliverables).map((x) => ({ ...x, taskKeys: x.taskKeys ?? [] })),
  };
}

type Migration = (data: Record<string, unknown>) => Record<string, unknown>;
/** Ordered migrations: key = version migrated FROM. */
const MIGRATIONS: Record<number, Migration> = {
  0: (data) => ({ ...data, schemaVersion: 1, activeProjectId: (data.activeProjectId as string | undefined) ?? null }),
};

export function migrate(data: Record<string, unknown>): Record<string, unknown> {
  let cur = { ...data };
  let v = typeof cur.schemaVersion === "number" ? cur.schemaVersion : 0;
  if (v > SCHEMA_VERSION) throw new Error(`Saved data uses schema v${v}, newer than this app (v${SCHEMA_VERSION}).`);
  while (v < SCHEMA_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`No migration from schema v${v}.`);
    cur = m(cur);
    v = cur.schemaVersion as number;
  }
  return cur;
}

export function validateState(input: unknown): { ok: true; state: AppState } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "File does not contain a JSON object." };
  let data: Record<string, unknown>;
  try {
    const env = input as Record<string, unknown>;
    data = migrate((env.data && typeof env.data === "object" ? env.data : env) as Record<string, unknown>);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const parsed = stateSchema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: `Invalid data at ${first?.path.join(".") || "root"}: ${first?.message ?? "unknown"}` };
  }
  const st = parsed.data as unknown as AppState;
  const seed = seedState();
  return {
    ok: true,
    state: {
      ...st,
      schemaVersion: SCHEMA_VERSION,
      projects: st.projects.map(normaliseProject),
      settings: { ...seed.settings, ...st.settings },
    },
  };
}

export interface LoadResult {
  state: AppState;
  notice: string | null;
}

export function loadState(storage: Storage | undefined = globalThis.localStorage): LoadResult {
  if (!storage) return { state: seedState(), notice: null };
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { state: seedState(), notice: "Browser storage is unavailable; changes will not persist in this session." };
  }
  if (!raw) return { state: seedState(), notice: null };
  try {
    const res = validateState(JSON.parse(raw));
    if (res.ok) return { state: res.state, notice: null };
    throw new Error(res.error);
  } catch (e) {
    const key = `${BACKUP_PREFIX}${Date.now()}`;
    try {
      storage.setItem(key, raw);
    } catch {
      /* backup best effort */
    }
    return { state: seedState(), notice: `Saved data could not be read (${(e as Error).message}). A backup was kept under "${key}" and demo data was loaded.` };
  }
}

export function saveState(state: AppState, storage: Storage | undefined = globalThis.localStorage): string | null {
  if (!storage) return "Storage unavailable";
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ app: "mpse", schemaVersion: SCHEMA_VERSION, savedAt: new Date().toISOString(), data: state }));
    return null;
  } catch (e) {
    return (e as Error).name === "QuotaExceededError" ? "Browser storage is full. Export your data, then delete old versions." : (e as Error).message;
  }
}

export function exportEnvelope(state: AppState): string {
  return JSON.stringify({ app: "mpse", schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), note: "Synthetic demo data. Local export only.", data: state }, null, 2);
}

export function clearStored(storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
