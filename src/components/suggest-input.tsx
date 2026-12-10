"use client";

import {
  useId,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { Input } from "./ui/input";

export type Suggestion = {
  key: string;
  label: string;
  hint?: string;
  /** Picking it opens this page directly. */
  href?: string;
};

/**
 * A text box that shows matching suggestions under it while typing. Arrow
 * keys move through them, Enter or a tap picks one. The parent decides what
 * matches (usually with fuzzyFilter from src/lib/search.ts).
 */
export function SuggestInput({
  value,
  onValueChange,
  suggestions,
  onPick,
  onEnter,
  icon,
  trailing,
  className,
  inputClassName,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
  suggestions: Suggestion[];
  onPick: (suggestion: Suggestion) => void;
  /** Enter with no suggestion highlighted. */
  onEnter?: () => void;
  icon?: ReactNode;
  /** Shown at the end of the box, e.g. a clear button. */
  trailing?: ReactNode;
  inputClassName?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const shown = open ? suggestions : [];

  function pick(suggestion: Suggestion) {
    setOpen(false);
    setHighlight(-1);
    onPick(suggestion);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setHighlight((current) => Math.min(current + 1, suggestions.length - 1));
    } else if (event.key === "ArrowUp" && shown.length > 0) {
      event.preventDefault();
      setHighlight((current) => Math.max(current - 1, -1));
    } else if (event.key === "Enter") {
      if (highlight >= 0 && shown[highlight]) {
        event.preventDefault();
        pick(shown[highlight]);
      } else if (onEnter) {
        event.preventDefault();
        setOpen(false);
        onEnter();
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setHighlight(-1);
    }
  }

  return (
    <div className={cn("relative", className)}>
      {icon}
      <Input
        {...props}
        value={value}
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        onChange={(event) => {
          onValueChange(event.target.value);
          setOpen(true);
          setHighlight(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        className={inputClassName}
      />
      {trailing}
      {shown.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-card shadow-lg"
        >
          {shown.map((suggestion, index) => (
            <li
              key={suggestion.key}
              role="option"
              aria-selected={index === highlight}
            >
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(suggestion)}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-2 px-3 text-start hover:bg-surface",
                  index === highlight && "bg-primary-soft",
                )}
              >
                <span className="truncate font-bold">{suggestion.label}</span>
                {suggestion.hint && (
                  <span
                    dir="ltr"
                    className="shrink-0 text-xs text-muted-foreground"
                  >
                    {suggestion.hint}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
