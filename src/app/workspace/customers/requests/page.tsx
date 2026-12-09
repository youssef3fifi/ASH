import { pickTab } from "@/components/page-tabs";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { customerReadCodes } from "@/modules/maintenance/access";
import { RequestRow } from "@/modules/maintenance/customer-rows";
import { ViewChips } from "@/modules/maintenance/job-list";
import { maintenanceMessage } from "@/modules/maintenance/labels";
import {
  arrivedProducts,
  loadProductRequests,
} from "@/modules/maintenance/queries";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function ProductRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; status?: string }>;
}) {
  const { supabase, permissions } = await requireAnyPermission(
    ...customerReadCodes,
  );
  const query = await searchParams;
  const view = pickTab(query.view, ["waiting", "all"]);
  const requests = await loadProductRequests(supabase, {
    waiting: view === "waiting",
  });
  const arrived = await arrivedProducts(supabase, requests);
  const canEdit =
    permissions.has("customers.manage") ||
    permissions.has("sales.checkout") ||
    permissions.has("repairs.intake");
  const back = `/workspace/customers/requests${view === "waiting" ? "" : "?view=all"}`;
  const message = maintenanceMessage(query.status);
  const sorted = [...requests].sort(
    (a, b) =>
      Number(Boolean(b.product_id && arrived.has(b.product_id))) -
      Number(Boolean(a.product_id && arrived.has(a.product_id))),
  );
  return (
    <WorkspaceShell
      title="طلبات أصناف"
      description="أصناف العملاء طلبوها ومكانتش موجودة. اللي وصل بيظهر الأول."
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <ViewChips
        views={[
          { value: "waiting", label: "مستنية" },
          { value: "all", label: "الكل" },
        ]}
        active={view}
        basePath="/workspace/customers/requests"
      />
      {sorted.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
          مفيش طلبات. سجل الطلب من صفحة العميل.
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {sorted.map((request) => (
            <li
              key={request.id}
              className="space-y-2 rounded-2xl border border-border bg-card p-4 shadow-sm"
            >
              <RequestRow
                request={request}
                arrived={Boolean(
                  request.product_id && arrived.has(request.product_id),
                )}
                back={back}
                canEdit={canEdit}
              />
            </li>
          ))}
        </ul>
      )}
    </WorkspaceShell>
  );
}
