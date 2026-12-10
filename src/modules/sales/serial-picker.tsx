"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { availableSerials } from "./actions";

/** Serial numbers kept as one newline-separated string by the forms. */
export function splitSerials(text: string) {
  return text
    .split(/[\n,،]+/)
    .map((serial) => serial.trim())
    .filter(Boolean);
}

/**
 * Serials in stock for one item, as tappable chips. The oldest ones are
 * filled in automatically to match the quantity, so nothing is typed; a tap
 * swaps one in or out. `held` are serials this document already holds (when
 * an invoice is revised), shown first.
 */
export function SerialPicker({
  productId,
  count,
  value,
  onChange,
  onCountChange,
  held = [],
}: {
  productId: string;
  /** How many serials the line needs. */
  count: number;
  value: string[];
  onChange: (serials: string[]) => void;
  /** Called when a tap changes how many are picked. */
  onCountChange?: (count: number) => void;
  held?: string[];
}) {
  const [loaded, setLoaded] = useState<{
    id: string;
    serials: string[];
  } | null>(null);

  useEffect(() => {
    let current = true;
    availableSerials(productId)
      .then((serials) => {
        if (current) setLoaded({ id: productId, serials });
      })
      .catch(() => {
        if (current) setLoaded({ id: productId, serials: [] });
      });
    return () => {
      current = false;
    };
  }, [productId]);

  // Stable order (held, then oldest in stock, then anything else picked), so
  // a tap never reshuffles the chips.
  const options = useMemo(() => {
    const seen = new Set<string>();
    return [...held, ...(loaded?.serials ?? []), ...value].filter((serial) => {
      const key = serial.toUpperCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [held, value, loaded]);

  // Fill (or trim) to the quantity with the oldest serials in stock.
  const wanted = Number.isInteger(count) && count > 0 ? count : 0;
  useEffect(() => {
    if (!loaded) return;
    if (value.length > wanted) {
      onChange(value.slice(0, wanted));
    } else if (value.length < wanted) {
      const chosen = new Set(value.map((serial) => serial.toUpperCase()));
      const extra = options
        .filter((serial) => !chosen.has(serial.toUpperCase()))
        .slice(0, wanted - value.length);
      if (extra.length > 0) onChange([...value, ...extra]);
    }
    // Only when the quantity changes or the list arrives, so a tap sticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, loaded]);

  function toggle(serial: string) {
    const key = serial.toUpperCase();
    const picked = value.some((entry) => entry.toUpperCase() === key);
    let next = picked
      ? value.filter((entry) => entry.toUpperCase() !== key)
      : [...value, serial];
    // With a fixed quantity, picking another one swaps out the oldest pick.
    if (!onCountChange && !picked && wanted > 0 && next.length > wanted)
      next = next.slice(next.length - wanted);
    onChange(next);
    onCountChange?.(next.length);
  }

  if (!loaded)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
        بيجيب السيريالات اللي في المخزن…
      </p>
    );
  if (options.length === 0)
    return (
      <p className="text-sm font-bold text-destructive">
        مفيش سيريالات متاحة في المخزن للصنف ده.
      </p>
    );

  const short = wanted > options.length;
  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-bold text-muted-foreground">
        السيريال ({value.length} من {wanted}) · اضغط لتبديل
      </span>
      <div className="flex flex-wrap gap-1.5" dir="ltr">
        {options.map((serial) => {
          const picked = value.some(
            (entry) => entry.toUpperCase() === serial.toUpperCase(),
          );
          return (
            <button
              key={serial}
              type="button"
              aria-pressed={picked}
              onClick={() => toggle(serial)}
              className={cn(
                "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 font-mono text-sm",
                picked
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:bg-surface",
              )}
            >
              {picked && <Check aria-hidden className="size-3.5" />}
              {serial}
            </button>
          );
        })}
      </div>
      {short && (
        <p className="text-sm font-bold text-destructive">
          المتاح {options.length} بس، والكمية {wanted}.
        </p>
      )}
    </div>
  );
}

/** For plain forms: the picker plus a hidden field with the chosen serials. */
export function SerialField({
  name,
  productId,
  count,
}: {
  name: string;
  productId: string;
  count: number;
}) {
  const [value, setValue] = useState<string[]>([]);
  return (
    <>
      <input type="hidden" name={name} value={value.join("\n")} />
      <SerialPicker
        productId={productId}
        count={count}
        value={value}
        onChange={setValue}
      />
    </>
  );
}
