import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { App } from "@/App";
import { NAV } from "@/components/layout/nav";
import { STORAGE_KEY, loadState, saveState, validateState, exportEnvelope } from "@/store/persistence";
import { seedState } from "@/data/seed";
import { DEFAULT_CATALOG } from "@/data/catalog";
import { estimateProject } from "@/engine/estimation";
import { planProject } from "@/engine/wbs";
import { computeCost } from "@/engine/cost";
import { calendarCSV, estimateSummaryCSV, raidCSV, resourcePlanCSV, traceabilityCSV, wbsCSV } from "@/lib/exports";
import { parseCSV } from "@/lib/csv";

function memStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

describe("localStorage persistence & recovery", () => {
  it("round-trips state through save/load", () => {
    const s = memStorage();
    const st = seedState();
    expect(saveState(st, s)).toBeNull();
    const back = loadState(s);
    expect(back.notice).toBeNull();
    expect(back.state.projects.map((p) => p.id)).toEqual(st.projects.map((p) => p.id));
  });
  it("backs up corrupt data and falls back to the demo seed", () => {
    const s = memStorage();
    s.setItem(STORAGE_KEY, "{not json");
    const res = loadState(s);
    expect(res.notice).toMatch(/could not be read/);
    expect(res.state.projects.length).toBeGreaterThan(0);
    const backups = Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k) => k && k !== STORAGE_KEY);
    expect(backups.length).toBe(1);
    expect(s.getItem(backups[0]!)).toBe("{not json");
  });
  it("rejects data from a newer schema and invalid shapes", () => {
    expect(validateState({ schemaVersion: 99, projects: [] }).ok).toBe(false);
    expect(validateState("nope").ok).toBe(false);
    expect(validateState({ schemaVersion: 1, projects: "x" }).ok).toBe(false);
  });
  it("accepts its own export envelope", () => {
    const res = validateState(JSON.parse(exportEnvelope(seedState())));
    expect(res.ok).toBe(true);
  });
  it("migrates schema v0 data", () => {
    const st = seedState() as unknown as Record<string, unknown>;
    const v0 = { ...st, schemaVersion: undefined, activeProjectId: undefined };
    const res = validateState(v0);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.state.schemaVersion).toBe(1);
  });
});

describe("export builders", () => {
  const st = seedState();
  const p = st.projects.find((x) => x.id === "p-onb")!;
  const est = estimateProject(p, DEFAULT_CATALOG);
  const sched = planProject(p, est, st.resources);
  it("produce parseable CSV with consistent column counts", () => {
    for (const csv of [estimateSummaryCSV(p, est, computeCost(p, est), sched), wbsCSV(est, sched), resourcePlanCSV(sched, st.resources), calendarCSV(p, est, sched), raidCSV(p), traceabilityCSV(p, est)]) {
      const rows = parseCSV(csv.replace(/^\uFEFF/, "")).filter((r) => r.length > 1 || r[0] !== "");
      expect(rows.length).toBeGreaterThan(1);
      const w = rows[0]!.length;
      expect(rows.every((r) => r.length === w)).toBe(true);
    }
  });
  it("resource plan hours equal scheduled hours", () => {
    const rows = parseCSV(resourcePlanCSV(sched, st.resources).replace(/^\uFEFF/, "")).slice(1).filter((r) => r.length === 4);
    const total = rows.reduce((s, r) => s + Number(r[3]), 0);
    expect(Math.abs(total - sched.hours)).toBeLessThanOrEqual(rows.length * 0.005 + 1e-6);
  });
  it("neutralises formula injection in user text", () => {
    const evil = structuredClone(p);
    evil.raid = [{ ...evil.raid[0]!, title: "=HYPERLINK(\"http://x\")" }];
    expect(raidCSV(evil)).toContain("'=HYPERLINK");
  });
});

describe("catalog edits", () => {
  it("an invalid O/M/P band falls back to the default instead of corrupting totals", () => {
    const st = seedState();
    const p = st.projects.find((x) => x.id === "p-fac")!;
    const good = estimateProject(p, DEFAULT_CATALOG).totals.expected;
    const broken = DEFAULT_CATALOG.map((c) => ({ ...c, hours: { ...c.hours, Simple: { o: 50, m: 1, p: 0 }, Medium: { o: 50, m: 1, p: 0 }, Complex: { o: 50, m: 1, p: 0 } } }));
    expect(estimateProject(p, broken).totals.expected).toBeCloseTo(good, 6);
  });
});

describe("app shell renders every page (smoke + accessibility basics)", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });
  for (const item of NAV) {
    it(`renders ${item.label}`, async () => {
      window.location.hash = `/${item.id}`;
      render(<App />);
      const h1 = await screen.findAllByRole("heading", { level: 1 });
      expect(h1.length).toBeGreaterThan(0);
      // every button has an accessible name
      for (const b of screen.queryAllByRole("button")) {
        const name = b.getAttribute("aria-label") ?? b.textContent ?? "";
        expect(name.trim().length, b.outerHTML.slice(0, 120)).toBeGreaterThan(0);
      }
      // every visible form control is labelled
      for (const el of Array.from(document.querySelectorAll("input:not([type=hidden]):not(.sr-only), select, textarea"))) {
        const id = el.getAttribute("id");
        const labelled = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || (id && document.querySelector(`label[for="${id}"]`)) || el.closest("label");
        expect(labelled, el.outerHTML.slice(0, 160)).toBeTruthy();
      }
    });
  }
  it("has a skip link to main content", () => {
    window.location.hash = "/dashboard";
    render(<App />);
    expect(screen.getByText(/skip to (main )?content/i)).toHaveAttribute("href", "#main");
  });
  it("planner shows a finish date for the 1,000-hour sample", async () => {
    window.location.hash = "/planner";
    render(<App />);
    await waitFor(() => expect(screen.getByText("Earliest finish")).toBeInTheDocument());
    expect(screen.queryByText("Not schedulable")).toBeNull();
  });
  it("reset requires typing RESET", async () => {
    window.location.hash = "/settings";
    render(<App />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /data/i }));
    fireEvent.click(screen.getByRole("tab", { name: /data/i }));
    const btn = await screen.findByRole("button", { name: /reset to demo data/i });
    fireEvent.click(btn);
    const confirm = await screen.findByRole("button", { name: /reset everything/i });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/type reset/i), { target: { value: "RESET" } });
    expect(confirm).toBeEnabled();
  });
});
