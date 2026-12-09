import { Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { pickTab } from "@/components/page-tabs";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { JobList, ViewChips } from "@/modules/maintenance/job-list";
import { maintenanceMessage } from "@/modules/maintenance/labels";
import { loadJobs, loadStaff } from "@/modules/maintenance/queries";
import { requireAnyPermission } from "@/modules/sales/session";

const views = [
  { value: "open", label: "شغالة" },
  { value: "ready", label: "جاهزة للتسليم" },
  { value: "delivered", label: "اتسلمت" },
  { value: "closed", label: "ملغية" },
];

const statusesByView: Record<string, string[]> = {
  open: ["received", "under_repair"],
  ready: ["repaired", "not_repaired"],
  delivered: ["delivered"],
  closed: ["cancelled"],
};

export default async function WorkshopPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; status?: string }>;
}) {
  const { supabase, permissions } = await requireAnyPermission(
    "repairs.read_all",
    "inventory.issue_parts",
  );
  if (!permissions.has("repairs.read_all"))
    redirect("/workspace/maintenance/parts");
  const query = await searchParams;
  const view = pickTab(query.view, Object.keys(statusesByView));
  const [jobs, staff] = await Promise.all([
    loadJobs(supabase, { kind: "workshop", statuses: statusesByView[view] }),
    loadStaff(supabase),
  ]);
  const message = maintenanceMessage(query.status);
  return (
    <WorkspaceShell
      title="الورشة"
      description="الأجهزة اللي عندنا في المحل."
      actions={
        permissions.has("repairs.intake") && (
          <Link
            href="/workspace/maintenance/new"
            className={buttonClass("primary")}
          >
            <Plus aria-hidden />
            استلام جهاز
          </Link>
        )
      }
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      <ViewChips
        views={views}
        active={view}
        basePath="/workspace/maintenance"
      />
      <JobList jobs={jobs} staff={staff} empty="مفيش أجهزة هنا." showMoney />
    </WorkspaceShell>
  );
}
