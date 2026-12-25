import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap border", {
  variants: {
    variant: {
      default: "bg-primary/10 text-primary border-primary/20",
      muted: "bg-muted text-muted-foreground border-transparent",
      success: "bg-success/10 text-success border-success/25",
      warning: "bg-warning/10 text-warning border-warning/30",
      danger: "bg-destructive/10 text-destructive border-destructive/25",
      outline: "bg-transparent text-foreground border-border",
      navy: "bg-navy text-white border-navy",
    },
  },
  defaultVariants: { variant: "default" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}
export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
