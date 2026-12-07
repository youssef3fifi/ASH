"use client";

import { UserRoundCheck, UserRoundX } from "lucide-react";
import { useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/components/ui/button";

export function StatusToggle({
  action,
  employeeId,
  name,
  active,
}: {
  action: (form: FormData) => Promise<void>;
  employeeId: string;
  name: string;
  active: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <form
      action={action}
      className={
        confirming
          ? "flex basis-full flex-wrap items-center justify-end gap-2 rounded-xl bg-destructive-soft/60 p-3"
          : "flex flex-wrap items-center gap-2"
      }
    >
      <input type="hidden" name="employee" value={employeeId} />
      <input type="hidden" name="active" value={String(!active)} />
      {!active ? (
        <SubmitButton
          variant="secondary"
          className="min-h-10 text-sm"
          pendingText="جاري التفعيل…"
        >
          <UserRoundCheck aria-hidden />
          إعادة تفعيل الحساب
        </SubmitButton>
      ) : confirming ? (
        <>
          <span className="text-sm font-semibold text-destructive" role="alert">
            إيقاف حساب {name}؟ مش هيقدر يدخل لحد ما تفعّله تاني.
          </span>
          <SubmitButton
            variant="destructive"
            className="min-h-10 text-sm"
            pendingText="جاري الإيقاف…"
          >
            تأكيد الإيقاف
          </SubmitButton>
          <button
            type="button"
            className={buttonClass("ghost", "min-h-10 text-sm")}
            onClick={() => setConfirming(false)}
          >
            إلغاء
          </button>
        </>
      ) : (
        <button
          type="button"
          className={buttonClass("danger", "min-h-10 text-sm")}
          onClick={() => setConfirming(true)}
        >
          <UserRoundX aria-hidden />
          إيقاف الحساب
        </button>
      )}
    </form>
  );
}
