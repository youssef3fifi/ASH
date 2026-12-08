"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { validateOpeningBalance } from "@/modules/shifts/opening-balance";
import { openShift, type ActionState } from "./actions";
import { salesMessage } from "./labels";

/** The cashier counts the shared drawer and opens a shift. */
export function OpenShiftForm() {
  const [state, action] = useActionState<ActionState, FormData>(
    openShift,
    undefined,
  );
  const [key] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);
  const message = salesMessage(state?.status);

  return (
    <form
      action={action}
      noValidate
      onSubmit={(event) => {
        const input = event.currentTarget.elements.namedItem(
          "opening_balance",
        ) as HTMLInputElement;
        const problem = validateOpeningBalance(input.value);
        setError(problem);
        if (problem) {
          event.preventDefault();
          input.focus();
        }
      }}
      className="max-w-md space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
    >
      <input type="hidden" name="key" value={key} />
      <div className="space-y-2">
        <label className="block font-bold" htmlFor="opening-balance">
          الفلوس اللي في الدرج دلوقتي
        </label>
        <Input
          id="opening-balance"
          name="opening_balance"
          dir="ltr"
          inputMode="decimal"
          autoFocus
          autoComplete="off"
          aria-invalid={error !== null}
          aria-describedby={error ? "balance-error" : "balance-hint"}
          onChange={() => setError(null)}
          placeholder="٠"
          className="text-right text-lg font-bold"
        />
        {error ? (
          <p
            id="balance-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {error}
          </p>
        ) : (
          <p id="balance-hint" className="text-sm text-muted-foreground">
            عِد الدرج المشترك واكتب المبلغ.
          </p>
        )}
      </div>
      {message && (
        <StatusMessage tone={message.tone}>{message.text}</StatusMessage>
      )}
      <SubmitButton pendingText="جاري الفتح…" className="min-h-12 w-full">
        فتح وردية
      </SubmitButton>
    </form>
  );
}
