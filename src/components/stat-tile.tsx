import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "",
  danger: "text-destructive",
  success: "text-success",
} as const;

/** One number people act on, optionally linking to the list behind it. */
export function StatTile({
  label,
  value,
  href,
  icon: Icon,
  tone = "neutral",
}: {
  label: string;
  value: ReactNode;
  href?: string;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  tone?: keyof typeof tones;
}) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        {Icon && <Icon aria-hidden className="size-4" />}
        {label}
      </span>
      <span className={cn("mt-1 block text-2xl font-extrabold", tones[tone])}>
        {value}
      </span>
    </>
  );
  const className =
    "block rounded-2xl border border-border bg-card p-4 shadow-sm";
  return href ? (
    <Link
      href={href}
      className={cn(
        className,
        "transition hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring",
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
