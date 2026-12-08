import { ClipboardList, Plus } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { orderStatus, purchasingMessage } from "@/modules/purchasing/labels";
import { requireData } from "@/modules/purchasing/queries";
import {
  formatDateTime,
  requirePurchasing,
} from "@/modules/purchasing/session";

export default async function PurchaseOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, user } = await requirePurchasing();
  const params = await searchParams;
  const orders = requireData(
    await supabase
      .from("purchase_orders")
      .select("id, number, status, created_at, suppliers(name)")
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<
        {
          id: string;
          number: string;
          status: string;
          created_at: string;
          suppliers: { name: string } | null;
        }[]
      >(),
    "purchase orders",
  );
  const message = purchasingMessage(params.status);

  return (
    <WorkspaceShell
      title="أوامر الشراء"
      description="اختياري: اطلب البضاعة من المورد، واستلمها على دفعة أو أكتر، وكل دفعة بفاتورتها."
      icon={ClipboardList}
      user={user}
      back={{ href: "/workspace/purchasing", label: "العودة للمشتريات" }}
      actions={
        <Link
          href="/workspace/purchasing/orders/new"
          className={buttonClass("primary")}
        >
          <Plus aria-hidden />
          أمر شراء جديد
        </Link>
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full min-w-[32rem] text-sm">
          <thead className="bg-surface text-muted-foreground">
            <tr>
              <th className="p-3 text-start font-bold">الأمر</th>
              <th className="p-3 text-start font-bold">المورد</th>
              <th className="p-3 text-start font-bold">التاريخ</th>
              <th className="p-3 text-start font-bold">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id} className="border-t border-border">
                <td className="p-3">
                  <Link
                    href={`/workspace/purchasing/orders/${order.id}`}
                    className="font-bold text-primary hover:underline"
                    dir="ltr"
                  >
                    {order.number}
                  </Link>
                </td>
                <td className="p-3">{order.suppliers?.name}</td>
                <td className="p-3">{formatDateTime(order.created_at)}</td>
                <td className="p-3">
                  <Badge tone={orderStatus[order.status]?.tone}>
                    {orderStatus[order.status]?.label}
                  </Badge>
                </td>
              </tr>
            ))}
            {!orders.length && (
              <tr>
                <td
                  colSpan={4}
                  className="p-6 text-center text-muted-foreground"
                >
                  مفيش أوامر شراء.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </WorkspaceShell>
  );
}
