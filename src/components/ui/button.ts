import { cn } from "@/lib/utils";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0";

const variants = {
  primary:
    "bg-primary text-primary-foreground shadow-sm hover:bg-primary-strong",
  secondary:
    "border border-border bg-card text-primary hover:border-primary/40 hover:bg-primary-soft",
  ghost: "text-primary hover:bg-primary-soft",
  danger:
    "border border-destructive/25 bg-card text-destructive hover:bg-destructive-soft",
  destructive:
    "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
} as const;

export type ButtonVariant = keyof typeof variants;

export function buttonClass(
  variant: ButtonVariant = "primary",
  className?: string,
) {
  return cn(base, variants[variant], className);
}
