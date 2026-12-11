"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { isDarkTheme, setTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

/**
 * Switches between the light and dark look; the choice stays on this device.
 * `icon` sits in the menu bar, `row` in the side menu with its words.
 */
export function ThemeToggle({
  variant = "icon",
  className,
}: {
  variant?: "icon" | "row";
  className?: string;
}) {
  const dark = useSyncExternalStore(subscribe, isDarkTheme, () => false);
  const label = dark ? "تشغيل الوضع الفاتح" : "تشغيل الوضع الغامق";
  const icons = (
    <>
      <Moon aria-hidden className="size-5 dark:hidden" />
      <Sun aria-hidden className="hidden size-5 dark:block" />
    </>
  );
  if (variant === "row") {
    return (
      <button
        type="button"
        onClick={() => setTheme(dark ? "light" : "dark")}
        className={cn(
          "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 font-bold text-muted-foreground hover:bg-surface",
          className,
        )}
      >
        {icons}
        {dark ? "الوضع الفاتح" : "الوضع الغامق"}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-primary-soft hover:text-primary [&_svg]:size-6",
        className,
      )}
    >
      {icons}
    </button>
  );
}
