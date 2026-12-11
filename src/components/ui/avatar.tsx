import { cn } from "@/lib/utils";

const palettes = [
  "bg-primary-soft text-primary",
  "bg-accent-soft text-accent-foreground",
  "bg-info-soft text-info",
  "bg-success-soft text-success",
];

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join(" ");
}

export function Avatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const palette =
    palettes[
      Array.from(name).reduce((sum, char) => sum + char.codePointAt(0)!, 0) %
        palettes.length
    ];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-base font-bold",
        palette,
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
