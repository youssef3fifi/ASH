import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoreDetails } from "@/components/more-details";
import { cn } from "@/lib/utils";
import {
  rangePresetLabels,
  rangePresets,
  rangeQuery,
  type DateRange,
} from "./range";

/**
 * The period buttons (today, yesterday, this week, this month) and a closed
 * «فترة تانية» box for two dates. `keep` is the rest of the page address
 * (filters) so changing the period keeps them.
 */
export function RangePicker({
  basePath,
  range,
  keep = "",
  hidden = {},
}: {
  basePath: string;
  range: DateRange;
  keep?: string;
  hidden?: Record<string, string>;
}) {
  const link = (query: string) =>
    `${basePath}?${[query, keep].filter(Boolean).join("&")}`;
  return (
    <div className="mb-5 grid gap-3 print:hidden">
      <nav
        aria-label="الفترة"
        className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"
      >
        <ul className="flex w-max gap-1 rounded-xl border border-border bg-card p-1 shadow-sm">
          {rangePresets
            .filter((preset) => preset !== "custom")
            .map((preset) => (
              <li key={preset}>
                <Link
                  href={link(rangeQuery({ preset, from: "", to: "" }))}
                  aria-current={range.preset === preset ? "page" : undefined}
                  scroll={false}
                  className={cn(
                    "inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-bold whitespace-nowrap transition-colors",
                    range.preset === preset
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-surface hover:text-foreground",
                  )}
                >
                  {rangePresetLabels[preset]}
                </Link>
              </li>
            ))}
        </ul>
      </nav>
      <MoreDetails
        title={rangePresetLabels.custom}
        open={range.preset === "custom"}
        className="max-w-xl"
      >
        <form
          method="get"
          action={basePath}
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <input type="hidden" name="range" value="custom" />
          {Object.entries(hidden).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <label className="grid gap-1 text-sm font-bold">
            من يوم
            <Input type="date" name="from" defaultValue={range.from} required />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            لحد يوم
            <Input type="date" name="to" defaultValue={range.to} required />
          </label>
          <button className={buttonClass("primary")}>اعرض</button>
        </form>
      </MoreDetails>
    </div>
  );
}
