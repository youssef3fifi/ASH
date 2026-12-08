import type { ReactNode } from "react";
import { SectionTabs } from "@/components/section-tabs";
import { requirePurchasing } from "@/modules/purchasing/session";

const tabs = [
  { href: "/workspace/purchasing", label: "فواتير الشراء" },
  { href: "/workspace/purchasing/suppliers", label: "الموردين" },
  { href: "/workspace/purchasing/orders", label: "أوامر الشراء" },
  { href: "/workspace/purchasing/prices", label: "مقارنة الأسعار" },
];

export default async function PurchasingLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePurchasing();
  return (
    <>
      <SectionTabs tabs={tabs} label="أقسام المشتريات" />
      {children}
    </>
  );
}
