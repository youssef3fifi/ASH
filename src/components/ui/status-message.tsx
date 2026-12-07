import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatusTone = "success" | "error" | "info";

const styles: Record<StatusTone, string> = {
  success: "border-success/25 bg-success-soft text-success",
  error: "border-destructive/25 bg-destructive-soft text-destructive",
  info: "border-info/25 bg-info-soft text-info",
};

const icons = { success: CircleCheck, error: CircleAlert, info: Info };

export function StatusMessage({
  tone,
  children,
  className,
}: {
  tone: StatusTone;
  children: string;
  className?: string;
}) {
  const Icon = icons[tone];
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm font-semibold",
        styles[tone],
        className,
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <p role="status">{children}</p>
    </div>
  );
}
