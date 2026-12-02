"use client";

import { useRef, useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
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
          className="text-right"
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
      <button
        className="min-h-12 rounded-md bg-primary px-5 font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        type="submit"
      >
        تحقق من الرصيد
      </button>
      {valid && (
        <p role="status" className="text-sm text-primary">
          المبلغ صحيح. دي معاينة.
        </p>
      )}
    </form>
  );
}
