import { MoreDetails } from "@/components/more-details";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney } from "@/modules/inventory/labels";
import { reviewDiscrepancy } from "@/modules/sales/actions";
import {
  discrepancyStatus,
  salesMessage,
  shiftLabel,
  stageLabels,
} from "@/modules/sales/labels";
import { employeeNames } from "@/modules/sales/queries";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

type Discrepancy = {
  id: string;
  stage: string;
  expected: number;
  counted: number;
  difference: number;
  status: string;
  created_at: string;
  review_note: string | null;
  reviewed_by: string | null;
  cash_shifts: { number: number; cashier_id: string } | null;
};

export default async function CountsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase } = await requireAnyPermission("finance.manage");
  const message = salesMessage((await searchParams).status);
  const result = await supabase
    .from("cash_discrepancies")
    .select(
      "id, stage, expected, counted, difference, status, created_at, review_note, reviewed_by, cash_shifts(number, cashier_id)",
    )
    .order("status", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100)
    .returns<Discrepancy[]>();
  if (result.error) throw new Error("Unable to load discrepancies");
  const rows = [...(result.data ?? [])].sort(
    (a, b) => Number(b.status === "pending") - Number(a.status === "pending"),
  );
  const names = await employeeNames(
    supabase,
    rows.flatMap((row) => [
      row.cash_shifts?.cashier_id ?? null,
      row.reviewed_by,
    ]),
  );

  return (
    <WorkspaceShell
      title="فروق عد الدرج"
      description="لما العد يختلف عن المتوقع عند فتح أو قفل وردية."
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
          مفيش فروق.
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const status = discrepancyStatus[row.status];
            const difference = Number(row.difference);
            return (
              <li
                key={row.id}
                className="rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">
                    {row.cash_shifts ? shiftLabel(row.cash_shifts.number) : ""}{" "}
                    · {names.get(row.cash_shifts?.cashier_id ?? "") ?? "—"} ·{" "}
                    {stageLabels[row.stage]}
                  </p>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatDateTime(row.created_at)} · المتوقع{" "}
                  {formatMoney(row.expected)} · المعدود{" "}
                  {formatMoney(row.counted)}
                </p>
                <p
                  className={`mt-1 text-lg font-extrabold ${difference < 0 ? "text-destructive" : "text-success"}`}
                >
                  {difference < 0 ? "عجز" : "زيادة"}{" "}
                  {formatMoney(Math.abs(difference))}
                </p>
                {row.status !== "pending" ? (
                  <p className="text-sm">
                    {names.get(row.reviewed_by ?? "") ?? ""}
                    {row.review_note && `: ${row.review_note}`}
                  </p>
                ) : (
                  <MoreDetails title="مراجعة" className="mt-3">
                    <form action={reviewDiscrepancy} className="space-y-3">
                      <input
                        type="hidden"
                        name="discrepancy_id"
                        value={row.id}
                      />
                      <input
                        type="hidden"
                        name="key"
                        value={crypto.randomUUID()}
                      />
                      <label className="grid gap-1">
                        <span className="font-bold">ملاحظة</span>
                        <Input name="note" maxLength={500} />
                      </label>
                      <p className="text-sm text-muted-foreground">
                        «تسوية» بتعدّل رصيد الدرج بالفرق. «قفل بدون تسوية» محتاج
                        ملاحظة.
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <button
                          type="submit"
                          name="decision"
                          value="settle"
                          className={buttonClass("primary")}
                        >
                          تسوية الدرج
                        </button>
                        <button
                          type="submit"
                          name="decision"
                          value="dismiss"
                          className={buttonClass("secondary")}
                        >
                          قفل بدون تسوية
                        </button>
                      </div>
                    </form>
                  </MoreDetails>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </WorkspaceShell>
  );
}
