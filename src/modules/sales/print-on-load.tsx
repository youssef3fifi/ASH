"use client";

import { useEffect } from "react";

/** Opens the print dialog once the receipt has rendered. */
export function PrintOnLoad({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(timer);
  }, [enabled]);
  return null;
}

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="mt-4 min-h-11 w-full rounded-lg bg-foreground px-4 font-bold text-background print:hidden"
    >
      طباعة
    </button>
  );
}
