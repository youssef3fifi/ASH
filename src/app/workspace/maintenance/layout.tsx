import type { ReactNode } from "react";
import { SectionTabs } from "@/components/section-tabs";
import { requireAnyPermission } from "@/modules/sales/session";

/**
 * The repair section. Technicians open their own jobs here too, without the
 * section tabs; their list is «مهامي».
 */
export default async function MaintenanceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { permissions } = await requireAnyPermission(
    "repairs.read_all",
    "repairs.read_assigned",
    "inventory.issue_parts",
  );
  const tabs = permissions.has("repairs.read_all")
    ? [
        { href: "/workspace/maintenance", label: "الورشة" },
        { href: "/workspace/maintenance/home-visits", label: "الزيارات" },
        ...(permissions.has("repairs.intake")
          ? [{ href: "/workspace/maintenance/new", label: "طلب جديد" }]
          : []),
        { href: "/workspace/maintenance/parts", label: "القطع مع الفنيين" },
        ...(permissions.has("finance.manage")
          ? [{ href: "/workspace/maintenance/settings", label: "الإعدادات" }]
          : []),
      ]
    : [];
  return (
    <>
      <SectionTabs tabs={tabs} label="أقسام الصيانة" />
      {children}
    </>
  );
}
