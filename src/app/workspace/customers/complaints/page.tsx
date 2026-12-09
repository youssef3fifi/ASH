import Link from "next/link";
import { pickTab } from "@/components/page-tabs";
import { Badge } from "@/components/ui/badge";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { customerReadCodes } from "@/modules/maintenance/access";
import { ComplaintUpdate } from "@/modules/maintenance/customer-rows";
import { ViewChips } from "@/modules/maintenance/job-list";
import {
  complaintLabel,
  complaintStatus,
  maintenanceMessage,
} from "@/modules/maintenance/labels";
import { loadComplaints } from "@/modules/maintenance/queries";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

export default async function ComplaintsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; status?: string }>;
}) {
  const { supabase, permissions } = await requireAnyPermission(
    ...customerReadCodes,
  );
  const query = await searchParams;
  const view = pickTab(query.view, ["open", "all"]);
  const complaints = await loadComplaints(supabase, { open: view === "open" });
  const canEdit =
    permissions.has("customers.manage") ||
    permissions.has("sales.checkout") ||
    permissions.has("repairs.intake");
  const back = `/workspace/customers/complaints${view === "open" ? "" : "?view=all"}`;
  const message = maintenanceMessage(query.status);
  return (
    <WorkspaceShell title="الشكاوى" description="سجل الشكوى من صفحة العميل.">
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <ViewChips
        views={[
          { value: "open", label: "مفتوحة" },
          { value: "all", label: "الكل" },
        ]}
        active={view}
        basePath="/workspace/customers/complaints"
      />
      {complaints.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
          مفيش شكاوى.
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {complaints.map((complaint) => {
            const state = complaintStatus[complaint.status];
            return (
              <li
                key={complaint.id}
                className="space-y-2 rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">
                    {complaintLabel(complaint.number)}
                  </span>
                  <Badge tone={state.tone}>{state.label}</Badge>
                </div>
                <Link
                  href={`/workspace/customers/${complaint.customer_id}?tab=complaints`}
                  className="text-sm text-primary underline"
                >
                  {complaint.customer?.name ?? "—"}
                </Link>
                <p>{complaint.details}</p>
                <p className="text-sm text-muted-foreground">
                  {formatDateTime(complaint.created_at)}
                </p>
                {complaint.resolution && (
                  <p className="text-sm">الحل: {complaint.resolution}</p>
                )}
                {complaint.status !== "resolved" && canEdit && (
                  <ComplaintUpdate id={complaint.id} back={back} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </WorkspaceShell>
  );
}
