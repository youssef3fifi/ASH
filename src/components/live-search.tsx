"use client";

import { LoaderCircle, Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { suggest } from "@/lib/search";
import { cn } from "@/lib/utils";
import { SuggestInput, type Suggestion } from "./suggest-input";

/**
 * The search box of a list page. The list updates while typing (no search
 * button, no exact spelling needed) and names from the list are suggested
 * under the box. Other filters in the address stay as they are.
 */
export function LiveSearch({
  initial,
  options = [],
  loadOptions,
  placeholder,
  label,
  param = "q",
  inputMode,
  autoFocus,
  className,
}: {
  initial: string;
  /** Names already on the page, suggested while typing. */
  options?: string[];
  /** For lists too long to send to the browser: asks the server instead. */
  loadOptions?: (term: string) => Promise<Suggestion[]>;
  placeholder: string;
  label: string;
  param?: string;
  inputMode?: "numeric" | "search";
  autoFocus?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(initial);
  const [remote, setRemote] = useState<{
    term: string;
    items: Suggestion[];
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const applied = useRef(initial);

  function apply(next: string) {
    const term = next.trim();
    if (term === applied.current.trim()) return;
    applied.current = term;
    const params = new URLSearchParams(window.location.search);
    if (term) params.set(param, term);
    else params.delete(param);
    params.delete("status");
    const query = params.toString();
    startTransition(() =>
      router.replace(`${pathname}${query ? `?${query}` : ""}`, {
        scroll: false,
      }),
    );
  }

  // The list follows the box 300 ms after typing pauses.
  useEffect(() => {
    const timer = window.setTimeout(() => apply(value), 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const term = value.trim();
  useEffect(() => {
    if (!loadOptions || term.length < 2) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      try {
        const items = await loadOptions(term);
        if (current) setRemote({ term, items });
      } catch {
        // Suggestions are optional; the list still filters.
      }
    }, 200);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [loadOptions, term]);

  const suggestions: Suggestion[] = loadOptions
    ? remote?.term === term
      ? remote.items
      : []
    : term
      ? suggest(options, term).map((label) => ({ key: label, label }))
      : [];

  return (
    <form
      role="search"
      className={cn("mb-4 max-w-xl", className)}
      onSubmit={(event) => {
        event.preventDefault();
        apply(value);
      }}
    >
      <SuggestInput
        value={value}
        onValueChange={setValue}
        suggestions={suggestions}
        onPick={(suggestion) => {
          if (suggestion.href) {
            router.push(suggestion.href);
            return;
          }
          setValue(suggestion.label);
          apply(suggestion.label);
        }}
        onEnter={() => apply(value)}
        name={param}
        inputMode={inputMode}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={label}
        maxLength={80}
        inputClassName="ps-10 pe-10"
        trailing={
          value && (
            <button
              type="button"
              aria-label="مسح البحث"
              onClick={() => {
                setValue("");
                apply("");
              }}
              className="absolute end-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-surface"
            >
              <X aria-hidden className="size-4" />
            </button>
          )
        }
        icon={
          pending ? (
            <LoaderCircle
              aria-hidden
              className="absolute start-3 top-1/2 z-10 size-5 -translate-y-1/2 animate-spin text-muted-foreground"
            />
          ) : (
            <Search
              aria-hidden
              className="absolute start-3 top-1/2 z-10 size-5 -translate-y-1/2 text-muted-foreground"
            />
          )
        }
      />
    </form>
  );
}

/** A filter list that applies as soon as a choice is made (no search button). */
export function ParamSelect({
  param,
  value,
  label,
  choices,
  className,
}: {
  param: string;
  value: string;
  label: string;
  choices: { value: string; label: string }[];
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <select
      aria-label={label}
      defaultValue={value}
      onChange={(event) => {
        const params = new URLSearchParams(window.location.search);
        if (event.target.value) params.set(param, event.target.value);
        else params.delete(param);
        params.delete("status");
        const query = params.toString();
        router.replace(`${pathname}${query ? `?${query}` : ""}`, {
          scroll: false,
        });
      }}
      className={cn(
        "min-h-12 rounded-lg border border-input bg-card px-3 text-base transition-colors outline-none hover:border-primary/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25",
        className,
      )}
    >
      {choices.map((choice) => (
        <option key={choice.value} value={choice.value}>
          {choice.label}
        </option>
      ))}
    </select>
  );
}
