import type { ISODate, Role } from "@/domain/types";
import { fmtShort } from "@/lib/dates";
import { ROLE_COLOR } from "@/lib/roles";
import { cn } from "@/lib/utils";

export interface HeatRow {
  id: string;
  label: string;
  role: Role;
  sub?: string;
}

/** Utilisation heatmap: rows × weeks; each cell shows used/capacity with colour bands and a text value. */
export function Heatmap({ rows, weeks, cell, label, mode = "pct" }: { rows: HeatRow[]; weeks: ISODate[]; cell: (rowId: string, week: ISODate) => { used: number; cap: number }; label: string; mode?: "pct" | "hours" }) {
  const color = (u: number, c: number): string => {
    if (c <= 0) return u > 0 ? "bg-destructive text-white" : "bg-muted/40 text-muted-foreground";
    const r = u / c;
    if (r > 1.001) return "bg-destructive text-white";
    if (r >= 0.9) return "bg-[#24365F] text-white";
    if (r >= 0.6) return "bg-[#5563D6] text-white";
    if (r >= 0.3) return "bg-[#AEB8FF] text-navy";
    if (r > 0) return "bg-[#E3E7FF] text-navy";
    return "bg-card text-muted-foreground";
  };
  return (
    <div>
      <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded-md border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <table className="border-collapse text-[11px]">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-[2] min-w-[170px] border-b border-r bg-muted px-2 py-1.5 text-left font-semibold text-muted-foreground">Resource</th>
              {weeks.map((w) => (
                <th key={w} scope="col" className="min-w-[46px] border-b bg-muted px-1 py-1.5 text-center font-medium text-muted-foreground">{fmtShort(w)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="sticky left-0 z-[1] border-b border-r bg-card px-2 py-1 text-left font-normal">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: ROLE_COLOR[r.role] }} aria-hidden />
                    <span className="truncate">{r.label}</span>
                  </span>
                  {r.sub && <span className="block truncate text-[10px] text-muted-foreground">{r.sub}</span>}
                </th>
                {weeks.map((w) => {
                  const { used, cap } = cell(r.id, w);
                  const pct = cap > 0 ? Math.round((used / cap) * 100) : used > 0 ? 999 : 0;
                  const text = mode === "hours" ? (used > 0 ? used.toFixed(0) : "") : used > 0 ? `${pct > 998 ? "!" : pct}` : "";
                  return (
                    <td key={w} className={cn("border-b border-r border-card px-1 py-1 text-center tabular-nums", color(used, cap))} title={`${r.label}, week of ${w}: ${used.toFixed(1)} h of ${cap.toFixed(1)} h capacity`}>
                      {text}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground" aria-hidden>
        <span>{mode === "pct" ? "% of available capacity:" : "Hours assigned:"}</span>
        {[["bg-[#E3E7FF]", "<30%"], ["bg-[#AEB8FF]", "30–59%"], ["bg-[#5563D6]", "60–89%"], ["bg-[#24365F]", "90–100%"], ["bg-destructive", "over-allocated / no capacity"]].map(([c, l]) => (
          <span key={l} className="inline-flex items-center gap-1"><span className={cn("inline-block size-3 rounded-sm", c)} />{l}</span>
        ))}
      </div>
    </div>
  );
}
