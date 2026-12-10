import { HandCoins } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { formatMoney } from "@/modules/inventory/labels";
import { cancelHandover, confirmHandover } from "@/modules/money/actions";
import {
  handoverLabel,
  handoverStatus,
  moneyMessage,
} from "@/modules/money/labels";
import { loadHandovers } from "@/modules/money/queries";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

/** The cashier counts the cash a technician brings and confirms it. */
export default async function HandoversPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase } = await requireAnyPermission(
    "finance.receive_custody",
    "finance.manage",
  );
  const [pending, recent] = await Promise.all([
    loadHandovers(supabase, { status: "pending" }),
    loadHandovers(supabase, { limit: 10 }),
  ]);
  const closed = recent.filter((entry) => entry.status !== "pending");
  const message = moneyMessage((await searchParams).status);

  return (
    <WorkspaceShell
      title="استلام فلوس من فني"
      description="عِد الفلوس واكتب اللي استلمته فعلاً. الباقي بيفضل على الفني."
      icon={HandCoins}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      {pending.length === 0 ? (
        <p className="mb-8 max-w-md rounded-2xl border border-border bg-card p-5 text-muted-foreground">
          مفيش فني مستني يسلّم دلوقتي.
        </p>
      ) : (
        <ul className="mb-8 grid max-w-3xl gap-4 md:grid-cols-2">
          {pending.map((entry) => (
            <li
              key={entry.id}
              className="rounded-2xl border border-border bg-card p-5 shadow-sm"
            >
              <p className="text-lg font-bold">{entry.technician_name}</p>
              <p className="text-sm text-muted-foreground">
                {`${handoverLabel(entry.number)} · ${formatDateTime(entry.created_at)}`}
              </p>
              <p className="mt-2">
                {"كتب إنه هيسلّم "}
                <strong>{formatMoney(entry.amount_declared)}</strong>
              </p>
              {entry.note && (
                <p className="text-sm text-muted-foreground">{entry.note}</p>
              )}
              <form action={confirmHandover} className="mt-4 space-y-3">
                <input type="hidden" name="handover_id" value={entry.id} />
                <input type="hidden" name="key" value={crypto.randomUUID()} />
                <label className="grid gap-1">
                  <span className="font-bold">استلمت كام؟ (جنيه)</span>
                  <Input
                    name="received"
                    inputMode="decimal"
                    required
                    defaultValue={String(Number(entry.amount_declared))}
                  />
                </label>
                <label className="grid gap-1">
                  <span className="font-bold">ملاحظة (اختياري)</span>
                  <Input name="note" maxLength={500} />
                </label>
                <SubmitButton className="w-full" pendingText="جاري التأكيد…">
                  تأكيد الاستلام
                </SubmitButton>
              </form>
              <form action={cancelHandover} className="mt-2">
                <input type="hidden" name="handover_id" value={entry.id} />
                <input
                  type="hidden"
                  name="back"
                  value="/workspace/money/handovers"
                />
                <SubmitButton
                  variant="ghost"
                  className="w-full"
                  pendingText="جاري الإلغاء…"
                >
                  الفني مسلّمش حاجة
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
      {closed.length > 0 && (
        <section className="max-w-3xl">
          <h2 className="mb-3 text-lg font-bold">آخر التسليمات</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">
            {closed.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <span>
                  <span className="font-bold">{entry.technician_name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {formatDateTime(entry.closed_at)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {entry.amount_received !== null && (
                    <span className="font-bold">
                      {formatMoney(entry.amount_received)}
                    </span>
                  )}
                  <Badge tone={handoverStatus[entry.status]?.tone}>
                    {handoverStatus[entry.status]?.label ?? entry.status}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </WorkspaceShell>
  );
}
