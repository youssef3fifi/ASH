import { Plus } from "lucide-react";
import Link from "next/link";
import { pickTab } from "@/components/page-tabs";
import { buttonClass } from "@/components/ui/button";
import { WorkspaceShell } from "@/components/workspace-shell";
import { JobList, ViewChips } from "@/modules/maintenance/job-list";
import { loadJobs, loadStaff } from "@/modules/maintenance/queries";
import { requireAnyPermission } from "@/modules/sales/session";

const views = [
  { value: "open", label: "مفتوحة" },
  { value: "done", label: "خلصت" },
  { value: "cancelled", label: "ملغية" },
];

const statusesByView: Record<string, string[]> = {
  open: ["booked", "in_progress"],
  done: ["completed"],
  cancelled: ["cancelled"],
};

export default async function HomeVisitsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { supabase, permissions } =
    await requireAnyPermission("repairs.read_all");
  const view = pickTab((await searchParams).view, Object.keys(statusesByView));
  const [jobs, staff] = await Promise.all([
    loadJobs(supabase, { kind: "home", statuses: statusesByView[view] }),
    loadStaff(supabase),
  ]);
  return (
    <WorkspaceShell
      title="الزيارات المنزلية"
      description="مرتبة بميعاد الزيارة."
      actions={
        permissions.has("repairs.intake") && (
          <Link
            href="/workspace/maintenance/new?kind=home"
            className={buttonClass("primary")}
          >
            <Plus aria-hidden />
            حجز زيارة
          </Link>
        )
      }
    >
      <ViewChips
        views={views}
        active={view}
        basePath="/workspace/maintenance/home-visits"
      />
      <JobList jobs={jobs} staff={staff} empty="مفيش زيارات هنا." />
    </WorkspaceShell>
  );
}
