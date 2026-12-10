import Link from "next/link";
import type { ReactNode } from "react";
import { MoreDetails } from "@/components/more-details";
import { StatTile } from "@/components/stat-tile";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { SerialField } from "@/modules/sales/serial-picker";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import {
  confirmPartReturn,
  issuePart,
  rejectPart,
} from "@/modules/maintenance/actions";
import { jobLabel, maintenanceMessage } from "@/modules/maintenance/labels";
import {
  loadJobs,
  loadParts,
  loadStaff,
  nameOf,
  partName,
  type Part,
} from "@/modules/maintenance/queries";
import { partInHand } from "@/modules/maintenance/rules";
import { requireAnyPermission } from "@/modules/sales/session";

const back = "/workspace/maintenance/parts";

function Section({
  title,
  empty,
  parts,
  render,
}: {
  title: string;
  empty: string;
  parts: Part[];
  render: (part: Part) => ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">
        {title} ({formatQuantity(parts.length)})
      </h2>
      {parts.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-5 text-center text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {parts.map((part) => (
            <li
              key={part.id}
              className="space-y-2 rounded-2xl border border-border bg-card p-4 shadow-sm"
            >
              {render(part)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function PartsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, permissions } = await requireAnyPermission(
    "inventory.issue_parts",
    "repairs.read_all",
  );
  // New on every render, so after each issue the serial pickers reload what
  // is still in stock instead of offering the serial that just went out.
  const renderId = crypto.randomUUID();
  const [parts, staff, custody] = await Promise.all([
    loadParts(supabase, { statuses: ["requested", "issued"] }),
    loadStaff(supabase),
    permissions.has("finance.manage") ||
    permissions.has("finance.receive_custody")
      ? supabase.rpc("custody_balances")
      : null,
  ]);
  const jobs = await loadJobs(supabase, {
    ids: [...new Set(parts.map((part) => part.job_id))],
  });
  const jobNumber = new Map(jobs.map((job) => [job.id, job.number]));
  const canIssue = permissions.has("inventory.issue_parts");
  const message = maintenanceMessage((await searchParams).status);
  const requested = parts.filter((part) => part.status === "requested");
  const returns = parts.filter((part) => Number(part.return_pending) > 0);
  const inHands = parts.filter(
    (part) => part.status === "issued" && partInHand(part) > 0,
  );
  const holders = (
    (custody?.data ?? []) as {
      technician_id: string;
      technician_name: string;
      balance: number;
    }[]
  ).filter((row) => Number(row.balance) !== 0);

  const heading = (part: Part) => (
    <>
      <p className="font-bold">{partName(part)}</p>
      <p className="text-sm text-muted-foreground">
        {nameOf(staff, part.technician_id)} ·{" "}
        <Link
          href={`/workspace/maintenance/jobs/${part.job_id}?tab=parts`}
          className="text-primary underline"
        >
          {jobLabel(jobNumber.get(part.job_id) ?? 0)}
        </Link>
      </p>
    </>
  );

  return (
    <WorkspaceShell
      title="القطع مع الفنيين"
      description="الصرف من المخزن واستلام المرتجع بعد التأكد منه."
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      {holders.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-3 text-lg font-bold">كاش مع الفنيين</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {holders.map((row) => (
              <StatTile
                key={row.technician_id}
                label={row.technician_name}
                value={formatMoney(row.balance)}
              />
            ))}
          </div>
        </section>
      )}
      <div className="space-y-8">
        <Section
          title="طلبات مستنية صرف"
          empty="مفيش طلبات."
          parts={requested}
          render={(part) => (
            <>
              {heading(part)}
              <p className="text-sm">
                الكمية: {formatQuantity(part.quantity_requested)}
                {part.note ? ` · ${part.note}` : ""}
              </p>
              {canIssue && (
                <>
                  <form action={issuePart} className="space-y-2">
                    <input type="hidden" name="part_id" value={part.id} />
                    <input type="hidden" name="back" value={back} />
                    <input
                      type="hidden"
                      name="key"
                      value={crypto.randomUUID()}
                    />
                    {part.product?.serialized && (
                      <SerialField
                        key={renderId}
                        name="serials"
                        productId={part.product_id}
                        count={Number(part.quantity_requested)}
                      />
                    )}
                    <SubmitButton className="w-full">صرف</SubmitButton>
                  </form>
                  <MoreDetails title="رفض">
                    <form action={rejectPart} className="space-y-2">
                      <input type="hidden" name="part_id" value={part.id} />
                      <input type="hidden" name="back" value={back} />
                      <Input
                        name="reason"
                        required
                        maxLength={500}
                        aria-label="سبب الرفض"
                        placeholder="السبب"
                      />
                      <SubmitButton variant="danger" className="w-full">
                        رفض الطلب
                      </SubmitButton>
                    </form>
                  </MoreDetails>
                </>
              )}
            </>
          )}
        />
        <Section
          title="مرتجع مستني تأكيد"
          empty="مفيش مرتجع."
          parts={returns}
          render={(part) => (
            <>
              {heading(part)}
              {canIssue && (
                <form
                  action={confirmPartReturn}
                  className="flex flex-wrap items-end gap-2"
                >
                  <input type="hidden" name="part_id" value={part.id} />
                  <input type="hidden" name="back" value={back} />
                  <input type="hidden" name="key" value={crypto.randomUUID()} />
                  <label className="grid gap-1">
                    <span className="text-sm font-bold">استلمت كام؟</span>
                    <Input
                      name="amount"
                      inputMode="decimal"
                      required
                      className="w-28"
                      defaultValue={String(Number(part.return_pending))}
                    />
                  </label>
                  <SubmitButton variant="secondary">تأكيد</SubmitButton>
                </form>
              )}
            </>
          )}
        />
        <Section
          title="قطع لسه مع الفنيين"
          empty="مفيش."
          parts={inHands}
          render={(part) => (
            <>
              {heading(part)}
              <p className="text-sm">
                معاه {formatQuantity(partInHand(part))} من{" "}
                {formatQuantity(part.quantity_issued)}
              </p>
            </>
          )}
        />
      </div>
    </WorkspaceShell>
  );
}
