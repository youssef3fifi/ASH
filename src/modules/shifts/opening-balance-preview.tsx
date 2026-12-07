"use client";

import { useRef, useState, type FormEvent } from "react";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { validateOpeningBalance } from "./opening-balance";

export function OpeningBalancePreview() {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [valid, setValid] = useState(false);

  function checkBalance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = validateOpeningBalance(input.current?.value ?? "");
    setError(message);
    setValid(message === null);
    if (message) input.current?.focus();
  }

  return (
    <form noValidate onSubmit={checkBalance} className="space-y-4">
      <div className="space-y-2">
        <label className="block font-bold" htmlFor="opening-balance">
          رصيد بداية الوردية
        </label>
        <Input
          ref={input}
          id="opening-balance"
          dir="ltr"
          inputMode="decimal"
          required
          aria-invalid={error !== null}
          aria-describedby={error ? "balance-error" : undefined}
          onChange={() => {
            setError(null);
            setValid(false);
          }}
          placeholder="٠"
          className="text-right text-lg font-bold"
        />
        {error && (
          <p
            id="balance-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {error}
          </p>
        )}
      </div>
      <button className={buttonClass("primary", "min-h-12 px-5")} type="submit">
        تحقق من الرصيد
      </button>
      {valid && (
        <StatusMessage tone="success">المبلغ صحيح. دي معاينة.</StatusMessage>
      )}
    </form>
  );
}
