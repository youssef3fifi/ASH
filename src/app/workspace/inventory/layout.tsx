import type { ReactNode } from "react";
import { SectionTabs } from "@/components/section-tabs";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";

export default async function InventoryLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { supabase, employee } = await requireEmployee();
  const permissions = await grantedPermissions(supabase, employee);
  const canManage = permissions.has("inventory.manage");
  const tabs = [
    { href: "/workspace/inventory", label: "الأصناف" },
    ...(permissions.has("inventory.adjust") || employee.role === "admin"
      ? [{ href: "/workspace/inventory/counts", label: "الجرد" }]
      : []),
    ...(permissions.has("inventory.print_labels")
      ? [{ href: "/workspace/inventory/labels", label: "طباعة الباركود" }]
      : []),
    ...(canManage
      ? [
          { href: "/workspace/inventory/opening", label: "رصيد أول المدة" },
          { href: "/workspace/inventory/settings", label: "الإعدادات" },
        ]
      : []),
  ];
  return (
    <>
      <SectionTabs tabs={tabs} label="أقسام المخزون" />
      {children}
    </>
  );
}
