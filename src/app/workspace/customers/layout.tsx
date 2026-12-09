import type { ReactNode } from "react";
import { SectionTabs } from "@/components/section-tabs";
import { customerReadCodes, debtReadCodes } from "@/modules/maintenance/access";
import { requireAnyPermission } from "@/modules/sales/session";

export default async function CustomersLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { permissions } = await requireAnyPermission(...customerReadCodes);
  const seesDebts = debtReadCodes.some((code) => permissions.has(code));
  return (
    <>
      <SectionTabs
        label="أقسام العملاء"
        tabs={[
          { href: "/workspace/customers", label: "العملاء" },
          ...(seesDebts
            ? [
                {
                  href: "/workspace/customers/debts",
                  label: "فلوس على العملاء",
                },
              ]
            : []),
          { href: "/workspace/customers/complaints", label: "الشكاوى" },
          { href: "/workspace/customers/requests", label: "طلبات أصناف" },
        ]}
      />
      {children}
    </>
  );
}
