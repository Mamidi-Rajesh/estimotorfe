import type { AcceptanceCriterion, AutomationKind, ComplexityDrivers, Project, SourceSystem, Story, StoryFeatures } from "@/domain/types";

/**
 * Transparent requirement extraction. NOT AI: deterministic keyword rules whose evidence
 * (matched text) is shown to the user. Every suggestion is editable before it is accepted.
 */

export interface Evidence {
  field: keyof StoryFeatures | "ambiguity";
  value: string;
  matches: string[];
}

export interface Ambiguity {
  severity: "High" | "Medium" | "Low";
  message: string;
  evidence: string;
  question: string;
}

export interface DraftStory {
  sourceId: string;
  type: Story["type"];
  parentSourceId?: string;
  title: string;
  description: string;
  acceptanceCriteria: AcceptanceCriterion[];
  features: StoryFeatures;
  evidence: Evidence[];
  ambiguities: Ambiguity[];
}

let acSeq = 0;
const acId = (): string => `ac-${Date.now().toString(36)}-${(acSeq++).toString(36)}`;

export function parseAcceptanceText(text: string, fallbackPrefix = "AC"): AcceptanceCriterion[] {
  const out: AcceptanceCriterion[] = [];
  const lines = text.split(/\r?\n|;(?=\s*(?:AC|Given|Scenario))/i).map((l) => l.trim()).filter(Boolean);
  let cur: AcceptanceCriterion | null = null;
  let n = 0;
  const startNew = (sourceId: string, textValue: string): AcceptanceCriterion => {
    n++;
    const ac: AcceptanceCriterion = { id: acId(), sourceId: sourceId || `${fallbackPrefix}-${n}`, text: textValue, format: "FREE" };
    out.push(ac);
    return ac;
  };
  for (const raw of lines) {
    const line = raw.replace(/^[-*•]\s*/, "");
    const idMatch = /^(AC[\s\-_]?\d+|Scenario\s*\d*)\s*[:.)\-]\s*(.*)$/i.exec(line);
    const gwt = /^(given|when|then|and|but)\b\s*(.*)$/i.exec(line);
    if (idMatch) {
      cur = startNew(idMatch[1]!.replace(/\s+/g, "-").toUpperCase(), idMatch[2] ?? "");
      const inline = /^given\s+(.*?)(?:\s+when\s+(.*?))?(?:\s+then\s+(.*))?$/i.exec(idMatch[2] ?? "");
      if (inline) {
        cur.format = "GWT";
        cur.given = inline[1];
        cur.when = inline[2];
        cur.then = inline[3];
      }
      continue;
    }
    if (gwt) {
      const kw = gwt[1]!.toLowerCase();
      const body = gwt[2] ?? "";
      if (!cur || (kw === "given" && (cur.when || cur.then))) cur = startNew("", "");
      cur.format = "GWT";
      if (kw === "given") cur.given = body;
      else if (kw === "when") cur.when = body;
      else if (kw === "then") cur.then = body;
      else if (cur.then) cur.then += `; ${body}`;
      else if (cur.when) cur.when += `; ${body}`;
      else cur.given = `${cur.given ?? ""}; ${body}`;
      cur.text = [cur.given && `Given ${cur.given}`, cur.when && `When ${cur.when}`, cur.then && `Then ${cur.then}`].filter(Boolean).join(" ");
      continue;
    }
    if (/^\d+[.)]\s+/.test(raw) || /^[-*•]\s+/.test(raw) || !cur) {
      cur = startNew("", line.replace(/^\d+[.)]\s+/, ""));
    } else {
      cur.text += ` ${line}`;
    }
  }
  return out.filter((a) => a.text.trim().length > 0);
}

const KNOWN_SYSTEMS = ["ServiceNow", "Workday", "SAP", "SharePoint", "Dataverse", "SQL", "Outlook", "Teams", "Salesforce", "Oracle"];

function allMatches(text: string, re: RegExp): string[] {
  const out: string[] = [];
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m: RegExpExecArray | null;
  while ((m = g.exec(text)) !== null) {
    out.push(m[0]);
    if (out.length > 20) break;
  }
  return out;
}

export function inferFeatures(text: string, systems: SourceSystem[]): { features: StoryFeatures; evidence: Evidence[] } {
  const t = text;
  const evidence: Evidence[] = [];
  const screensM = allMatches(t, /\b(screen|page|form|dashboard|view|wizard|step)s?\b/i);
  const screens = Math.min(8, Math.max(screensM.length ? 1 : 0, new Set(screensM.map((s) => s.toLowerCase())).size));
  evidence.push({ field: "screens", value: String(screens), matches: screensM });

  let fields = 0;
  const fieldList = /fields?\s*(?:include|:|are)\s*([^.\n]+)/i.exec(t);
  const fieldMatches: string[] = [];
  if (fieldList) {
    fields = fieldList[1]!.split(/,|\band\b/).map((s) => s.trim()).filter(Boolean).length;
    fieldMatches.push(fieldList[0]);
  } else {
    const fm = allMatches(t, /\b\d+\s+fields?\b/i);
    if (fm.length) fields = Number(/\d+/.exec(fm[0]!)?.[0] ?? 0);
    fieldMatches.push(...fm);
  }
  evidence.push({ field: "fields", value: String(fields), matches: fieldMatches });

  const clientM = allMatches(t, /\b(validat\w*|required|mandatory|must be|cannot be|format|at least|no more than|greater than|less than|before|after)\b/i);
  evidence.push({ field: "clientRules", value: String(clientM.length), matches: clientM });
  const serverM = allMatches(t, /\b(duplicate|unique|audit\w*|must not exceed|budget|policy|limit|authoritative|server[- ]side|segregation)\b/i);
  evidence.push({ field: "serverRules", value: String(serverM.length), matches: serverM });
  const submitM = allMatches(t, /\b(submit|save|create|update|request|register)\w*\b/i);
  evidence.push({ field: "submit", value: String(submitM.length > 0), matches: submitM });

  const approval = allMatches(t, /\b(approv\w*|sign[- ]off)\b/i);
  const notify = allMatches(t, /\b(notif\w*|e-?mail\w*|alert\w*|teams message|remind\w*)\b/i);
  const sched = allMatches(t, /\b(daily|nightly|weekly|monthly|every \w+|scheduled|recurring|batch)\b/i);
  const sysMatches = KNOWN_SYSTEMS.filter((s) => new RegExp(`\\b${s}\\b`, "i").test(t));
  let automation: AutomationKind = "none";
  if (approval.length && sysMatches.length >= 2) automation = "orchestration";
  else if (approval.length) automation = "approval";
  else if (sched.length) automation = "scheduled";
  else if (notify.length) automation = "notify";
  evidence.push({ field: "automation", value: automation, matches: [...approval, ...sched, ...notify] });

  const integrationIds = systems.filter((s) => new RegExp(`\\b${s.kind}\\b|\\b${escapeRe(s.name)}\\b`, "i").test(t)).map((s) => s.id);
  evidence.push({ field: "integrationIds", value: integrationIds.length ? `${integrationIds.length} known system(s)` : "0", matches: sysMatches });
  const reportsM = allMatches(t, /\b(report|chart|analytics|kpi|trend)s?\b/i);
  evidence.push({ field: "reports", value: String(Math.min(4, reportsM.length)), matches: reportsM });

  return {
    features: {
      screens,
      fields,
      clientRules: Math.min(15, clientM.length),
      serverRules: Math.min(10, serverM.length),
      submit: submitM.length > 0,
      automation,
      integrationIds,
      newEntities: 0,
      reports: Math.min(4, reportsM.length),
    },
    evidence,
  };
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const VAGUE = /\b(etc\.?|tbd|tbc|as needed|appropriate|user[- ]friendly|fast|quickly|easy|some|various|flexible|intuitive|robust|seamless|asap|and\/or)\b/gi;

export function detectAmbiguities(title: string, description: string, acs: AcceptanceCriterion[]): Ambiguity[] {
  const out: Ambiguity[] = [];
  const all = `${title}\n${description}\n${acs.map((a) => a.text).join("\n")}`;
  if (acs.length === 0)
    out.push({ severity: "High", message: "No acceptance criteria", evidence: title, question: `What are the testable acceptance criteria for "${title}"?` });
  if (/\bas an?\b/i.test(description) && !/\bso that\b/i.test(description))
    out.push({ severity: "Low", message: "Story has no business outcome ('so that')", evidence: description.slice(0, 80), question: `What business outcome does "${title}" deliver?` });
  const vague = [...new Set((all.match(VAGUE) ?? []).map((v) => v.toLowerCase()))];
  if (vague.length)
    out.push({ severity: "Medium", message: `Vague terms: ${vague.join(", ")}`, evidence: vague.join(", "), question: `Please quantify or define: ${vague.join(", ")} (in "${title}").` });
  if (/\brequired\b/i.test(all) && /\boptional\b/i.test(all))
    out.push({ severity: "High", message: "Possible contradiction: both 'required' and 'optional' appear", evidence: "required / optional", question: `Which fields are mandatory vs optional in "${title}"?` });
  if (/\?/.test(all)) out.push({ severity: "Medium", message: "Open question in source text", evidence: (all.match(/[^.\n]*\?/) ?? [""])[0]!.trim(), question: (all.match(/[^.\n]*\?/) ?? [""])[0]!.trim() });
  for (const ac of acs)
    if (ac.format === "GWT" && (!ac.when || !ac.then))
      out.push({ severity: "Medium", message: `${ac.sourceId}: incomplete Given/When/Then`, evidence: ac.text.slice(0, 80), question: `Complete ${ac.sourceId} of "${title}" with the missing When/Then.` });
  return out;
}

export function ambiguityLevel(a: Ambiguity[]): ComplexityDrivers["ambiguity"] {
  if (a.some((x) => x.severity === "High")) return 2;
  if (a.length > 0) return 1;
  return 0;
}

const HEADER = /^(epic|feature|user story|story|pbi)\s*(?:#|id)?\s*([A-Za-z]*-?\d+)?\s*[:\-–]\s*(.*)$/i;

/** Parse pasted ADO-style text (Epics/Features/Stories with AC) into draft stories. */
export function parseRequirementsText(text: string, project: Project): DraftStory[] {
  const lines = text.split(/\r?\n/);
  const drafts: { type: Story["type"]; sourceId: string; parent?: string; title: string; desc: string[]; ac: string[] }[] = [];
  let cur: (typeof drafts)[number] | null = null;
  let inAc = false;
  let parentEpic: string | undefined;
  let parentFeature: string | undefined;
  let seq = 1;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const h = HEADER.exec(line);
    const asA = /^as an?\s.+\bi want\b/i.test(line);
    if (h || (asA && (!cur || inAc || cur.desc.length > 0))) {
      const kind = h ? h[1]!.toLowerCase() : "story";
      const type: Story["type"] = kind === "epic" ? "Epic" : kind === "feature" ? "Feature" : "Story";
      const sourceId = h?.[2] ?? `NEW-${String(seq++).padStart(3, "0")}`;
      const title = h ? h[3]!.trim() : line.replace(/^as an?\s/i, "As a ").slice(0, 90);
      cur = { type, sourceId, parent: type === "Story" ? parentFeature ?? parentEpic : type === "Feature" ? parentEpic : undefined, title, desc: h ? [] : [line], ac: [] };
      drafts.push(cur);
      if (type === "Epic") {
        parentEpic = sourceId;
        parentFeature = undefined;
      }
      if (type === "Feature") parentFeature = sourceId;
      inAc = false;
      continue;
    }
    if (!cur) {
      cur = { type: "Story", sourceId: `NEW-${String(seq++).padStart(3, "0")}`, title: line.slice(0, 90), desc: [], ac: [] };
      drafts.push(cur);
      continue;
    }
    if (/^(acceptance criteria|ac)\s*:?\s*$/i.test(line)) {
      inAc = true;
      continue;
    }
    if (inAc || /^(AC[\s\-_]?\d+|given|when|then|and)\b/i.test(line)) {
      inAc = true;
      cur.ac.push(line);
    } else cur.desc.push(line);
  }
  return drafts.map((d) => {
    const acs = parseAcceptanceText(d.ac.join("\n"));
    const description = d.desc.join("\n");
    const inferred = inferFeatures(`${d.title}\n${description}\n${d.ac.join("\n")}`, project.intake.systems);
    return {
      sourceId: d.sourceId,
      type: d.type,
      parentSourceId: d.parent,
      title: d.title,
      description,
      acceptanceCriteria: acs,
      features: inferred.features,
      evidence: inferred.evidence,
      ambiguities: d.type === "Story" ? detectAmbiguities(d.title, description, acs) : [],
    };
  });
}

/* ---------------- CSV/JSON import with mapping ---------------- */

export const IMPORT_FIELDS = ["sourceId", "type", "title", "description", "acceptanceCriteria", "parentSourceId", "priority"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
export type ColumnMapping = Partial<Record<ImportField, number>>;

export interface ImportRow {
  index: number;
  status: "ok" | "invalid" | "duplicate";
  errors: string[];
  draft?: DraftStory;
  priority?: Story["priority"];
}

const GUESS: Record<ImportField, RegExp> = {
  sourceId: /^(id|work item id|system\.id|source ?id)$/i,
  type: /^(type|work item type|system\.workitemtype)$/i,
  title: /^(title|name|system\.title|summary)$/i,
  description: /^(description|system\.description|details)$/i,
  acceptanceCriteria: /acceptance|^ac$/i,
  parentSourceId: /parent/i,
  priority: /priority|moscow/i,
};

export function guessMapping(headers: string[]): ColumnMapping {
  const m: ColumnMapping = {};
  headers.forEach((h, i) => {
    for (const f of IMPORT_FIELDS) if (m[f] === undefined && GUESS[f].test(h.trim())) m[f] = i;
  });
  return m;
}

export function stripHtml(s: string): string {
  return s
    .replace(/<\s*(br|\/p|\/div|\/li)\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

const normTitle = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function mapImportRows(rows: string[][], mapping: ColumnMapping, project: Project): ImportRow[] {
  const existingIds = new Set(project.stories.map((s) => s.sourceId.toLowerCase()));
  const existingTitles = new Set(project.stories.map((s) => normTitle(s.title)));
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const cell = (r: string[], f: ImportField): string => {
    const i = mapping[f];
    return i === undefined ? "" : stripHtml(r[i] ?? "");
  };
  return rows.map((r, index) => {
    const errors: string[] = [];
    const title = cell(r, "title");
    const sourceId = cell(r, "sourceId") || `IMP-${index + 1}`;
    const typeRaw = cell(r, "type").toLowerCase();
    const type: Story["type"] = typeRaw.includes("epic") ? "Epic" : typeRaw.includes("feature") ? "Feature" : "Story";
    if (!title) errors.push("Missing title");
    if (title.length > 300) errors.push("Title longer than 300 characters");
    if (typeRaw && !/(epic|feature|story|user story|pbi|product backlog item)/.test(typeRaw)) errors.push(`Unknown type "${typeRaw}"`);
    const prRaw = cell(r, "priority").toLowerCase();
    const priority: Story["priority"] = /must|1|high/.test(prRaw) ? "Must" : /could|3|low/.test(prRaw) ? "Could" : /won/.test(prRaw) ? "Won't" : "Should";
    if (errors.length) return { index, status: "invalid", errors };
    const key = sourceId.toLowerCase();
    const nt = normTitle(title);
    if (existingIds.has(key) || seenIds.has(key)) return { index, status: "duplicate", errors: [`ID ${sourceId} already exists`] };
    if (existingTitles.has(nt) || seenTitles.has(nt)) return { index, status: "duplicate", errors: [`Same title as an existing item`] };
    seenIds.add(key);
    seenTitles.add(nt);
    const description = cell(r, "description");
    const acText = cell(r, "acceptanceCriteria");
    const acs = parseAcceptanceText(acText);
    const inferred = inferFeatures(`${title}\n${description}\n${acText}`, project.intake.systems);
    return {
      index,
      status: "ok",
      errors: [],
      priority,
      draft: {
        sourceId,
        type,
        parentSourceId: cell(r, "parentSourceId") || undefined,
        title,
        description,
        acceptanceCriteria: acs,
        features: inferred.features,
        evidence: inferred.evidence,
        ambiguities: type === "Story" ? detectAmbiguities(title, description, acs) : [],
      },
    };
  });
}

/** Accepts an array of flat objects or an ADO-like { value|workItems: [{ id, fields }] } export. */
export function jsonToRows(json: unknown): { headers: string[]; rows: string[][] } {
  const list: unknown[] = Array.isArray(json)
    ? json
    : json && typeof json === "object"
      ? ((json as Record<string, unknown>).workItems as unknown[]) ?? ((json as Record<string, unknown>).value as unknown[]) ?? []
      : [];
  const flat = list.filter((x): x is Record<string, unknown> => !!x && typeof x === "object").map((o) => {
    const f = (o.fields && typeof o.fields === "object" ? o.fields : {}) as Record<string, unknown>;
    const parentRel = typeof f["System.Parent"] === "number" || typeof f["System.Parent"] === "string" ? String(f["System.Parent"]) : "";
    return {
      id: String(o.id ?? f["System.Id"] ?? ""),
      type: String(o.type ?? f["System.WorkItemType"] ?? ""),
      title: String(o.title ?? f["System.Title"] ?? ""),
      description: String(o.description ?? f["System.Description"] ?? ""),
      acceptanceCriteria: Array.isArray(o.acceptanceCriteria) ? (o.acceptanceCriteria as unknown[]).map(String).join("\n") : String(o.acceptanceCriteria ?? f["Microsoft.VSTS.Common.AcceptanceCriteria"] ?? ""),
      parent: String(o.parent ?? parentRel ?? ""),
      priority: String(o.priority ?? f["Microsoft.VSTS.Common.Priority"] ?? ""),
    };
  });
  const headers = ["id", "type", "title", "description", "acceptanceCriteria", "parent", "priority"];
  return { headers, rows: flat.map((o) => headers.map((h) => (o as Record<string, string>)[h] ?? "")) };
}
