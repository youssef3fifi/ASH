import type { ReactNode } from "react";
import { SectionTabs } from "@/components/section-tabs";
import { requireAnyPermission } from "@/modules/sales/session";

const tabs = [
  { href: "/workspace/funds", label: "الخزنة" },
  { href: "/workspace/funds/owner", label: "فلوس صاحب المحل" },
  { href: "/workspace/funds/counts", label: "فروق العد" },
  { href: "/workspace/funds/exceptions", label: "أسعار أقل من الحد" },
  { href: "/workspace/funds/settings", label: "الإعدادات" },
];

export default async function FundsLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAnyPermission("finance.manage");
  return (
    <>
      <SectionTabs tabs={tabs} label="أقسام الخزنة" />
      {children}
    </>
  );
}
