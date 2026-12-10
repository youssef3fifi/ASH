import Link from "next/link";
import { cn } from "@/lib/utils";

/** Tabs inside one detail page, kept in the `?tab=` part of the address. */
export function PageTabs({
  tabs,
  active,
  basePath,
  label,
  hrefFor,
}: {
  tabs: { value: string; label: string }[];
  active: string;
  basePath: string;
  label: string;
  /** The address of a tab, when it is not `?tab=` on `basePath`. */
  hrefFor?: (value: string) => string;
}) {
  if (tabs.length < 2) return null;
  return (
    <nav
      aria-label={label}
      className="mb-5 border-b border-border print:hidden"
    >
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {tabs.map((tab, index) => (
          <li key={tab.value}>
            <Link
              href={
                hrefFor
                  ? hrefFor(tab.value)
                  : index === 0
                    ? basePath
                    : `${basePath}?tab=${tab.value}`
              }
              aria-current={tab.value === active ? "page" : undefined}
              scroll={false}
              className={cn(
                "inline-flex min-h-11 items-center border-b-2 px-4 font-bold whitespace-nowrap transition-colors",
                tab.value === active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The requested tab when it is one of the allowed ones, else the first. */
export function pickTab(requested: string | undefined, allowed: string[]) {
  return requested && allowed.includes(requested) ? requested : allowed[0];
}
