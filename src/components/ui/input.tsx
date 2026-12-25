import * as React from "react";
import { cn } from "@/lib/utils";

const base =
  "w-full rounded-md border border-input bg-card px-2.5 text-sm shadow-[inset_0_1px_0_rgba(20,33,61,.03)] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-[invalid=true]:border-destructive";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(base, "h-9", className)} {...p} />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(base, "min-h-[72px] py-2 leading-relaxed", className)} {...p} />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cn(base, "h-9 pr-7", className)} {...p}>
    {children}
  </select>
));
Select.displayName = "Select";

/** Number input that keeps a local draft so users can type freely; commits finite values. */
export function NumberInput({
  value,
  onCommit,
  min,
  max,
  step,
  className,
  allowNull,
  ...rest
}: {
  value: number | null;
  onCommit: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  allowNull?: boolean;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "min" | "max" | "step">) {
  const [draft, setDraft] = React.useState(value === null ? "" : String(value));
  React.useEffect(() => setDraft(value === null ? "" : String(value)), [value]);
  const commit = (): void => {
    if (draft.trim() === "" && allowNull) return onCommit(null);
    const n = Number(draft);
    if (!Number.isFinite(n)) return setDraft(value === null ? "" : String(value));
    const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    onCommit(c);
    setDraft(String(c));
  };
  return (
    <Input
      inputMode="decimal"
      type="number"
      value={draft}
      min={min}
      max={max}
      step={step}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
      className={cn("tabular-nums", className)}
      {...rest}
    />
  );
}
