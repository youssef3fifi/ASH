"use client";

import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { findItems, type ProductOption } from "./actions";

/**
 * Searches active items by name or code and submits the chosen one's id as
 * `product_id`. With `allowText`, an item that is not in the catalog can be
 * written as `description` instead.
 */
export function ItemPicker({
  allowText = false,
  onPick,
}: {
  allowText?: boolean;
  onPick?: (item: ProductOption | null) => void;
}) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<ProductOption[]>([]);
  const [chosen, setChosen] = useState<ProductOption | null>(null);

  useEffect(() => {
    if (chosen) return;
    const handle = setTimeout(async () => {
      setResults(term.trim().length >= 2 ? await findItems(term) : []);
    }, 250);
    return () => clearTimeout(handle);
  }, [term, chosen]);

  if (chosen)
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-soft p-3">
        <input type="hidden" name="product_id" value={chosen.id} />
        <div className="min-w-0">
          <p className="truncate font-bold">{chosen.name}</p>
          <p dir="ltr" className="text-end text-xs text-muted-foreground">
            {chosen.sku}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setChosen(null);
            onPick?.(null);
          }}
          className={buttonClass("ghost", "min-h-10")}
        >
          <X aria-hidden />
          تغيير
        </button>
      </div>
    );

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          aria-hidden
          className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          name={allowText ? "description" : undefined}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder={
            allowText
              ? "اسم الصنف أو ابحث في الأصناف"
              : "ابحث باسم القطعة أو الكود"
          }
          aria-label="بحث عن صنف"
          maxLength={200}
          className="ps-10"
        />
      </div>
      {results.length > 0 && (
        <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-card">
          {results.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  setChosen(item);
                  onPick?.(item);
                }}
                className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-start hover:bg-surface"
              >
                <span className="font-bold">{item.name}</span>
                <span dir="ltr" className="text-xs text-muted-foreground">
                  {item.sku}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
