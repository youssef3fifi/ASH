"use client";

import { KeyRound, LockKeyhole, Printer } from "lucide-react";
import { useActionState } from "react";
import { Field } from "@/components/auth-form";
import { PasswordInput } from "@/components/password-input";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import {
  issueAdministratorRecoveryCodes,
  type RecoveryCodesState,
} from "./recovery-code-actions";

const initial: RecoveryCodesState = { status: "idle" };

export function RecoveryCodesForm() {
  const [state, action] = useActionState(
    issueAdministratorRecoveryCodes,
    initial,
  );
  if (state.status === "issued") {
    return (
      <section className="grid gap-4">
        <StatusMessage tone="success">
          دي أكواد الاسترجاع الجديدة. الأكواد القديمة اتلغت. اطبعها أو اكتبها
          واحفظها في مكان آمن، لأنها مش هتظهر تاني. كل كود يشتغل مرة واحدة بس.
        </StatusMessage>
        <ol
          dir="ltr"
          className="grid gap-2 rounded-2xl border border-border bg-card p-4 font-mono text-lg sm:grid-cols-2"
        >
          {state.codes.map((code) => (
            <li
              key={code}
              className="rounded-lg bg-primary-soft px-3 py-2 text-center"
            >
              {code}
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => window.print()}
          className={buttonClass("secondary", "min-h-11 w-fit")}
        >
          <Printer aria-hidden />
          طباعة الأكواد
        </button>
      </section>
    );
  }
  return (
    <form action={action} className="grid max-w-md gap-4">
      {state.status === "error" && (
        <StatusMessage tone="error">{state.message}</StatusMessage>
      )}
      <Field
        id="current-password"
        label="كلمة المرور الحالية"
        icon={LockKeyhole}
        hint="للتأكيد إنك صاحب الحساب. الأكواد الجديدة هتلغي أي أكواد قديمة."
      >
        <PasswordInput
          id="current-password"
          name="current_password"
          dir="ltr"
          autoComplete="current-password"
          className="pr-10"
          maxLength={256}
          required
        />
      </Field>
      <SubmitButton className="min-h-12 w-fit" pendingText="جاري الإصدار…">
        <KeyRound aria-hidden />
        إصدار أكواد جديدة
      </SubmitButton>
    </form>
  );
}
