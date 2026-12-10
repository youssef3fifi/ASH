"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { availableSerials } from "./actions";
import { splitSerials } from "./cart";

export { splitSerials };

function upper(list: string[]) {
  return list.map((serial) => serial.toUpperCase()).join("\n");
}
function keySet(text: string) {
  return new Set(text ? text.split("\n") : []);
}

/**
 * Serials in stock for one item, as tappable chips. The oldest ones are
 * filled in automatically to match the quantity, so nothing is typed; a tap
 * swaps one in or out. `held` are serials this document already holds (when
 * an invoice is revised), shown first. `blocked` are serials of the same item
 * on the document's other lines: shown disabled and never auto-picked.
 * `claimed` (the earlier lines' share of them) are dropped from this line if
 * both picked the same one at once, so two lines never hold one serial.
 */
export function SerialPicker({
  productId,
  count,
  value,
  onChange,
  onCountChange,
  held = [],
  blocked = [],
  claimed = [],
}: {
  productId: string;
  /** How many serials the line needs. */
  count: number;
  value: string[];
  onChange: (serials: string[]) => void;
  /** Called when a tap changes how many are picked. */
  onCountChange?: (count: number) => void;
  held?: string[];
  blocked?: string[];
  claimed?: string[];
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

  const blockedKey = upper(blocked);
  const claimedKey = upper(claimed);
  const blockedSet = useMemo(() => keySet(blockedKey), [blockedKey]);

  // Fill (or trim) to the quantity with the oldest serials in stock that no
  // other line holds, and give up any an earlier line took first.
  const wanted = Number.isInteger(count) && count > 0 ? count : 0;
  useEffect(() => {
    if (!loaded) return;
    const taken = keySet(claimedKey);
    const kept = value
      .filter((serial) => !taken.has(serial.toUpperCase()))
      .slice(0, wanted);
    if (kept.length < wanted) {
      const chosen = new Set(kept.map((serial) => serial.toUpperCase()));
      kept.push(
        ...options
          .filter(
            (serial) =>
              !chosen.has(serial.toUpperCase()) &&
              !blockedSet.has(serial.toUpperCase()),
          )
          .slice(0, wanted - kept.length),
      );
    }
    if (
      kept.length !== value.length ||
      kept.some((serial, index) => serial !== value[index])
    )
      onChange(kept);
    // Only when the quantity, the list or the other lines change, so a tap
    // sticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, loaded, blockedKey, claimedKey]);

  function toggle(serial: string) {
    const key = serial.toUpperCase();
    if (blockedSet.has(key)) return;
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

  const free = options.filter(
    (serial) => !blockedSet.has(serial.toUpperCase()),
  ).length;
  const short = wanted > free;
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
          const elsewhere = !picked && blockedSet.has(serial.toUpperCase());
          return (
            <button
              key={serial}
              type="button"
              aria-pressed={picked}
              disabled={elsewhere}
              title={elsewhere ? "مختار في بند تاني" : undefined}
              onClick={() => toggle(serial)}
              className={cn(
                "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 font-mono text-sm",
                picked
                  ? "border-primary bg-primary text-primary-foreground"
                  : elsewhere
                    ? "cursor-not-allowed border-dashed border-border bg-surface text-muted-foreground line-through opacity-60"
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
          المتاح {free} بس، والكمية {wanted}.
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
