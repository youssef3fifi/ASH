import { HandCoins, Wrench } from "lucide-react";
import Link from "next/link";
import { StatTile } from "@/components/stat-tile";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { JobList } from "@/modules/maintenance/job-list";
import { jobLabel, maintenanceMessage } from "@/modules/maintenance/labels";
import {
  loadJobs,
  loadParts,
  loadStaff,
  partName,
} from "@/modules/maintenance/queries";
import { partInHand } from "@/modules/maintenance/rules";
import { requireAnyPermission } from "@/modules/sales/session";

const openStatuses = [
  "received",
  "under_repair",
  "repaired",
  "not_repaired",
  "booked",
  "in_progress",
];

/** The technician's phone screen: their jobs, the parts and cash they hold. */
export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, employee } = await requireAnyPermission(
    "repairs.read_assigned",
  );
  const [jobs, staff, parts, custody] = await Promise.all([
    loadJobs(supabase, { statuses: openStatuses }),
    loadStaff(supabase),
    loadParts(supabase, { statuses: ["issued"], technician: employee.id }),
    supabase.rpc("my_custody_balance"),
  ]);
  const visits = jobs
    .filter((job) => job.kind === "home")
    .sort((a, b) =>
      `${a.appointment_date}${a.window_start}`.localeCompare(
        `${b.appointment_date}${b.window_start}`,
      ),
    );
  const workshop = jobs.filter((job) => job.kind === "workshop");
  const holding = parts.filter((part) => partInHand(part) > 0);
  const jobNumbers = new Map(jobs.map((job) => [job.id, job.number]));
  const message = maintenanceMessage((await searchParams).status);
  const cash = Number(custody.data ?? 0);

  return (
    <WorkspaceShell title="مهامي" description="الأجهزة والزيارات اللي عليك.">
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3">
        <StatTile
          label="مهام مفتوحة"
          value={formatQuantity(jobs.length)}
          icon={Wrench}
        />
        <StatTile
          label="كاش معايا"
          value={formatMoney(cash)}
          icon={HandCoins}
          tone={cash > 0 ? "danger" : "neutral"}
        />
      </div>
      <div className="space-y-8">
        <section>
          <h2 className="mb-3 text-lg font-bold">الزيارات</h2>
          <JobList jobs={visits} staff={staff} empty="مفيش زيارات عليك." />
        </section>
        <section>
          <h2 className="mb-3 text-lg font-bold">الورشة</h2>
          <JobList jobs={workshop} staff={staff} empty="مفيش أجهزة عليك." />
        </section>
        {holding.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-bold">قطع معايا</h2>
            <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">
              {holding.map((part) => (
                <li key={part.id}>
                  <Link
                    href={`/workspace/maintenance/jobs/${part.job_id}?tab=parts`}
                    className="flex min-h-12 items-center justify-between gap-2 px-4 py-2"
                  >
                    <span className="font-bold">{partName(part)}</span>
                    <span className="text-sm text-muted-foreground">
                      {formatQuantity(partInHand(part))} ·{" "}
                      {jobNumbers.has(part.job_id)
                        ? jobLabel(jobNumbers.get(part.job_id) ?? 0)
                        : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </WorkspaceShell>
  );
}
