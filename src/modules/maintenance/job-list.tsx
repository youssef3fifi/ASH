import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/modules/inventory/labels";
import { jobLabel, jobStatus, visitWindow } from "./labels";
import type { Job, StaffMember } from "./queries";
import { nameOf } from "./queries";

/** Jobs as tappable cards: number, status, customer, device and technician. */
export function JobList({
  jobs,
  staff,
  empty,
  showMoney = false,
}: {
  jobs: Job[];
  staff: Map<string, StaffMember>;
  empty: string;
  showMoney?: boolean;
}) {
  if (jobs.length === 0)
    return (
      <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
        {empty}
      </p>
    );
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {jobs.map((job) => {
        const status = jobStatus[job.status];
        return (
          <li key={job.id}>
            <Link
              href={`/workspace/maintenance/jobs/${job.id}`}
              className="flex h-full items-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{jobLabel(job.number)}</span>
                  {status && <Badge tone={status.tone}>{status.label}</Badge>}
                </div>
                <p className="truncate">
                  {job.device_type}
                  {job.brand ? ` · ${job.brand}` : ""}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {job.customer?.name ?? "—"}
                  {job.customer?.phone ? ` · ${job.customer.phone}` : ""}
                </p>
                {job.kind === "home" && (
                  <p className="text-sm text-muted-foreground">
                    {visitWindow(
                      job.appointment_date,
                      job.window_start,
                      job.window_end,
                    )}
                  </p>
                )}
                <p className="text-sm text-muted-foreground">
                  الفني: {nameOf(staff, job.main_technician_id)}
                  {showMoney && job.quoted_price !== null
                    ? ` · المتفق عليه ${formatMoney(job.quoted_price)}`
                    : ""}
                </p>
              </div>
              <ChevronLeft
                aria-hidden
                className="mt-1 size-5 shrink-0 text-muted-foreground"
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Filter chips kept in `?view=`. */
export function ViewChips({
  views,
  active,
  basePath,
}: {
  views: { value: string; label: string }[];
  active: string;
  basePath: string;
}) {
  return (
    <nav aria-label="عرض" className="mb-4 flex flex-wrap gap-2">
      {views.map((view, index) => (
        <Link
          key={view.value}
          href={index === 0 ? basePath : `${basePath}?view=${view.value}`}
          aria-current={view.value === active ? "page" : undefined}
          className={
            view.value === active
              ? "inline-flex min-h-10 items-center rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground"
              : "inline-flex min-h-10 items-center rounded-full border border-border bg-card px-4 text-sm font-bold text-muted-foreground hover:text-foreground"
          }
        >
          {view.label}
        </Link>
      ))}
    </nav>
  );
}
