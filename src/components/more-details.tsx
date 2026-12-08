import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Optional fields or rarely used actions, closed until the employee asks for
 * them. Fields inside still submit with their form when it is closed.
 */
export function MoreDetails({
  title = "تفاصيل أكثر",
  open = false,
  className,
  children,
}: {
  title?: string;
  open?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details
      open={open}
      className={cn("group rounded-xl border border-border bg-card", className)}
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 font-bold text-primary [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          aria-hidden
          className="size-5 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="border-t border-border p-4">{children}</div>
    </details>
  );
}
