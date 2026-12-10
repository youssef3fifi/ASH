import { Bell, CheckCheck, ChevronLeft } from "lucide-react";
import { PageTabs, pickTab } from "@/components/page-tabs";
import { MoreDetails } from "@/components/more-details";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { formatQuantity } from "@/modules/inventory/labels";
import {
  markAllNotificationsRead,
  openNotification,
  saveCostAlertPercent,
} from "@/modules/notifications/actions";
import {
  notificationMessage,
  notificationText,
  notificationTitle,
} from "@/modules/notifications/labels";
import {
  loadCostAlertPercent,
  loadNotifications,
} from "@/modules/notifications/queries";
import { formatDateTime } from "@/modules/sales/session";

export const metadata = { title: "التنبيهات" };

/** The employee's own notifications; opening one marks it read. */
export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; status?: string }>;
}) {
  const { supabase, employee } = await requireEmployee();
  const query = await searchParams;
  const tab = pickTab(query.tab, ["new", "all"]);
  const permissions = await grantedPermissions(supabase, employee);
  const setsCostAlert =
    permissions.has("purchasing.manage") || permissions.has("finance.manage");
  const [notifications, percent] = await Promise.all([
    loadNotifications(supabase, { unreadOnly: tab === "new" }),
    setsCostAlert ? loadCostAlertPercent(supabase) : null,
  ]);
  const message = notificationMessage(query.status);
  const unread = notifications.filter((entry) => !entry.read_at).length;

  return (
    <WorkspaceShell
      title="التنبيهات"
      description="اضغط على التنبيه يفتحلك الحاجة اللي بيتكلم عنها."
      icon={Bell}
      actions={
        unread > 0 && (
          <form action={markAllNotificationsRead}>
            <SubmitButton variant="secondary" pendingText="جاري…">
              <CheckCheck aria-hidden />
              علّم الكل مقروء
            </SubmitButton>
          </form>
        )
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-5 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <PageTabs
        tabs={[
          { value: "new", label: "الجديدة" },
          { value: "all", label: "الكل" },
        ]}
        active={tab}
        basePath="/workspace/notifications"
        label="التنبيهات"
      />
      {notifications.length === 0 ? (
        <p className="max-w-xl rounded-2xl border border-dashed border-border bg-card p-6 text-center text-muted-foreground">
          {tab === "new" ? "مفيش تنبيهات جديدة." : "مفيش تنبيهات لسه."}
        </p>
      ) : (
        <ul className="grid max-w-2xl gap-2">
          {notifications.map((entry) => (
            <li key={entry.id}>
              <form action={openNotification}>
                <input type="hidden" name="id" value={entry.id} />
                <button
                  className={cn(
                    "flex w-full items-start gap-3 rounded-2xl border p-4 text-start shadow-sm transition hover:border-primary/40",
                    entry.read_at
                      ? "border-border bg-card"
                      : "border-primary/30 bg-primary-soft",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1.5 size-2.5 shrink-0 rounded-full",
                      entry.read_at ? "bg-transparent" : "bg-primary",
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">
                      {notificationTitle(entry.kind)}
                      {!entry.read_at && (
                        <span className="sr-only"> (جديد)</span>
                      )}
                    </span>
                    <span className="block text-sm">
                      {notificationText(entry.kind, entry.detail ?? {})}
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {formatDateTime(entry.created_at)}
                    </span>
                  </span>
                  <ChevronLeft
                    aria-hidden
                    className="mt-1 size-5 shrink-0 text-muted-foreground"
                  />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {notifications.length >= 100 && (
        <p className="mt-3 text-sm text-muted-foreground">
          {`ظاهر آخر ${formatQuantity(100)} تنبيه.`}
        </p>
      )}
      {percent !== null && (
        <MoreDetails
          title="إعداد تنبيه زيادة سعر الشراء"
          className="mt-8 max-w-xl"
        >
          <form action={saveCostAlertPercent} className="grid gap-3">
            <label className="grid gap-1 font-bold">
              نبّهني لما سعر الشراء يزيد أكتر من (٪)
              <Input
                name="percent"
                inputMode="decimal"
                defaultValue={String(percent)}
                required
                className="max-w-40"
              />
            </label>
            <p className="text-sm text-muted-foreground">
              بنقارن سعر الصنف في فاتورة الشراء الجديدة بآخر سعر اشتريناه بيه.
            </p>
            <SubmitButton className="w-fit">احفظ</SubmitButton>
          </form>
        </MoreDetails>
      )}
    </WorkspaceShell>
  );
}
