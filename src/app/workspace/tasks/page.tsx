import { HandCoins, Wrench } from "lucide-react";
import Link from "next/link";
import { StatTile } from "@/components/stat-tile";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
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
import { cancelHandover, startHandover } from "@/modules/money/actions";
import { moneyMessage } from "@/modules/money/labels";
import { loadHandovers } from "@/modules/money/queries";
import { formatDateTime } from "@/modules/sales/session";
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
  const { supabase, employee, permissions } = await requireAnyPermission(
    "repairs.read_assigned",
  );
  const handsOver = permissions.has("finance.start_handover");
  const [jobs, staff, parts, custody, pending] = await Promise.all([
    loadJobs(supabase, { statuses: openStatuses }),
    loadStaff(supabase),
    loadParts(supabase, { statuses: ["issued"], technician: employee.id }),
    supabase.rpc("my_custody_balance"),
    handsOver
      ? loadHandovers(supabase, {
          status: "pending",
          technician: employee.id,
          limit: 1,
        })
      : [],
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
  const status = (await searchParams).status;
  const message = maintenanceMessage(status) ?? moneyMessage(status);
  const cash = Number(custody.data ?? 0);
  const waiting = pending[0];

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
      {handsOver && waiting && (
        <section
          aria-labelledby="handover"
          className="mb-8 max-w-md rounded-2xl border border-accent/30 bg-accent-soft p-5"
        >
          <h2 id="handover" className="text-lg font-bold">
            {`سلّمت ${formatMoney(waiting.amount_declared)} للكاشير`}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {`مستني الكاشير يعد ويأكد · ${formatDateTime(waiting.created_at)}`}
          </p>
          <form action={cancelHandover} className="mt-3">
            <input type="hidden" name="handover_id" value={waiting.id} />
            <SubmitButton variant="danger" pendingText="جاري الإلغاء…">
              إلغاء التسليم
            </SubmitButton>
          </form>
        </section>
      )}
      {handsOver && !waiting && cash > 0 && (
        <section aria-labelledby="handover" className="mb-8 max-w-md">
          <h2 id="handover" className="mb-3 text-lg font-bold">
            سلّم فلوس
          </h2>
          <form
            action={startHandover}
            className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
          >
            <input type="hidden" name="key" value={crypto.randomUUID()} />
            <label className="grid gap-1">
              <span className="font-bold">المبلغ اللي هتسلمه (جنيه)</span>
              <Input
                name="amount"
                inputMode="decimal"
                required
                defaultValue={String(cash)}
              />
            </label>
            <label className="grid gap-1">
              <span className="font-bold">ملاحظة (اختياري)</span>
              <Input name="note" maxLength={500} />
            </label>
            <SubmitButton className="w-full" pendingText="جاري الإرسال…">
              سلّم للكاشير
            </SubmitButton>
          </form>
        </section>
      )}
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
