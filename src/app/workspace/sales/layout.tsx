import type { ReactNode } from "react";
import { SectionTabs } from "@/components/section-tabs";
import { requireAnyPermission, salesReadCodes } from "@/modules/sales/session";

export default async function SalesLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { permissions } = await requireAnyPermission(...salesReadCodes);
  const tabs = [
    { href: "/workspace/sales", label: "الفواتير" },
    ...(permissions.has("shifts.manage_own")
      ? [{ href: "/workspace/sales/shift", label: "ورديتي" }]
      : []),
  ];
  return (
    <>
      <SectionTabs tabs={tabs} label="أقسام البيع" />
      {children}
    </>
  );
}
