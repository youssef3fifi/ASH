import { Snowflake } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandMark({
  inverted = false,
  className,
}: {
  inverted?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        aria-hidden
        className={cn(
          "inline-flex size-10 items-center justify-center rounded-xl shadow-sm",
          inverted
            ? "bg-white/15 text-white ring-1 ring-white/25"
            : "brand-gradient text-white",
        )}
      >
        <Snowflake className="size-5" />
      </span>
      <span className="flex flex-col leading-tight">
        <bdi
          className={cn(
            "text-xl font-extrabold tracking-wider",
            inverted ? "text-white" : "text-primary",
          )}
        >
          ASH
        </bdi>
        <span
          className={cn(
            "text-xs",
            inverted ? "text-white/75" : "text-muted-foreground",
          )}
        >
          قطع غيار وصيانة
        </span>
      </span>
    </span>
  );
}
