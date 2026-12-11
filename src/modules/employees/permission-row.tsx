"use client";

import { CircleCheck, CircleX, RotateCcw } from "lucide-react";
import { useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Choice = "default" | "true" | "false";

const selectedStyle: Record<Choice, string> = {
  default:
    "has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm",
  true: "has-checked:bg-success has-checked:text-success-foreground has-checked:shadow-sm",
  false:
    "has-checked:bg-destructive has-checked:text-destructive-foreground has-checked:shadow-sm",
};

export function PermissionRow({
  action,
  employeeId,
  code,
  label,
  inherited,
  initial,
}: {
  action: (form: FormData) => Promise<void>;
  employeeId: string;
  code: string;
  label: string;
  inherited: boolean;
  initial: Choice;
}) {
  const [selected, setSelected] = useState<Choice>(initial);
  const dirty = selected !== initial;
  const allowed = selected === "default" ? inherited : selected === "true";
  const labelId = `${employeeId}-${code}`;
  const choices: { value: Choice; text: string }[] = [
    { value: "default", text: `حسب الدور · ${inherited ? "مسموح" : "ممنوع"}` },
    { value: "true", text: "سماح" },
    { value: "false", text: "منع" },
  ];

  return (
    <form
      action={action}
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 transition-colors",
        dirty ? "bg-accent-soft/60" : "bg-card",
      )}
    >
      <input type="hidden" name="employee" value={employeeId} />
      <input type="hidden" name="permission" value={code} />
      {allowed ? (
        <CircleCheck
          aria-label="مسموح"
          className="size-5 shrink-0 text-success"
        />
      ) : (
        <CircleX
          aria-label="ممنوع"
          className="size-5 shrink-0 text-muted-foreground"
        />
      )}
      <span
        id={labelId}
        className="flex min-w-40 flex-1 flex-wrap items-center gap-2 text-sm font-semibold"
      >
        {label}
        {initial !== "default" && !dirty && <Badge tone="accent">مخصصة</Badge>}
      </span>
      <fieldset
        aria-labelledby={labelId}
        className="inline-flex rounded-lg bg-surface p-1"
      >
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              "cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold text-muted-foreground transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ring",
              selectedStyle[choice.value],
            )}
          >
            <input
              type="radio"
              name="allowed"
              value={choice.value}
              checked={selected === choice.value}
              onChange={() => setSelected(choice.value)}
              className="sr-only"
            />
            {choice.text}
          </label>
        ))}
      </fieldset>
      {dirty && (
        <span className="flex items-center gap-1">
          <SubmitButton className="min-h-9 px-3 text-sm" pendingText="حفظ…">
            حفظ
          </SubmitButton>
          <button
            type="button"
            onClick={() => setSelected(initial)}
            aria-label="تراجع عن التغيير"
            className={buttonClass("ghost", "min-h-9 px-2")}
          >
            <RotateCcw aria-hidden />
          </button>
        </span>
      )}
    </form>
  );
}
