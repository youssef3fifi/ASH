import {
  Barcode,
  ClipboardCheck,
  ClipboardList,
  FilePlus2,
  HandCoins,
  Banknote,
  PackagePlus,
  ReceiptText,
  ScanBarcode,
  Search,
  TriangleAlert,
  Truck,
  UsersRound,
} from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { NavTile } from "@/components/nav-tile";
import { StatTile } from "@/components/stat-tile";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { BUSINESS_TIME_ZONE } from "@/lib/business-date";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { loadStockLevels } from "@/modules/inventory/queries";
import { loadSuppliers } from "@/modules/purchasing/queries";
import { OpenShiftForm } from "@/modules/sales/open-shift-form";
import { salesMessage, shiftLabel } from "@/modules/sales/labels";
import { loadOpenShift } from "@/modules/sales/queries";

type Tile = {
  href: string;
  title: string;
  text: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  tone: string;
};

async function lowStockCount(
  supabase: Awaited<ReturnType<typeof requireEmployee>>["supabase"],
) {
  const [levels, products] = await Promise.all([
    loadStockLevels(supabase),
    supabase
      .from("products")
      .select("id, low_stock_threshold")
      .eq("active", true)
      .not("low_stock_threshold", "is", null)
      .returns<{ id: string; low_stock_threshold: number }[]>(),
  ]);
  if (products.error) throw new Error("Unable to load products");
  return (products.data ?? []).filter(
    (product) =>
      Number(levels.get(product.id)?.available ?? 0) <=
      Number(product.low_stock_threshold),
  ).length;
}

async function purchasingNumbers(
  supabase: Awaited<ReturnType<typeof requireEmployee>>["supabase"],
) {
  const [{ balances }, unpaid, openOrders] = await Promise.all([
    loadSuppliers(supabase),
    supabase
      .from("purchase_invoices")
      .select("id", { count: "exact", head: true })
      .eq("status", "unpaid"),
    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "open"),
  ]);
  return {
    owed: [...balances.values()].reduce(
      (sum, entry) => sum + Number(entry.payable),
      0,
    ),
    unpaid: unpaid.count ?? 0,
    openOrders: openOrders.count ?? 0,
  };
}

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase, employee } = await requireEmployee();
  const message = salesMessage((await searchParams).status);
  const permissions = await grantedPermissions(supabase, employee);
  const canPurchase = permissions.has("purchasing.manage");
  const canManage = permissions.has("inventory.manage");
  const canAdjust =
    permissions.has("inventory.adjust") || employee.role === "admin";
  const canSell = permissions.has("sales.checkout");
  const readsSales =
    permissions.has("sales.read_own") || permissions.has("sales.read_others");
  const [low, purchasing, shift] = await Promise.all([
    lowStockCount(supabase),
    canPurchase ? purchasingNumbers(supabase) : null,
    permissions.has("shifts.manage_own")
      ? loadOpenShift(supabase, employee.id)
      : null,
  ]);
  const needsShift = permissions.has("shifts.manage_own") && !shift;
  const today = new Intl.DateTimeFormat("ar-EG", {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: "full",
  }).format(new Date());

  const tiles: Tile[] = [
    ...(canSell && shift
      ? [
          {
            href: "/workspace/pos",
            title: "بيع جديد",
            text: shiftLabel(shift.number),
            icon: ScanBarcode,
            tone: "bg-primary-soft text-primary",
          },
        ]
      : []),
    ...(readsSales
      ? [
          {
            href: "/workspace/sales",
            title: permissions.has("sales.read_others")
              ? "فواتير البيع"
              : "فواتيري",
            text: "طباعة وتعديل الفواتير.",
            icon: ReceiptText,
            tone: "bg-success-soft text-success",
          },
        ]
      : []),
    ...(permissions.has("finance.manage")
      ? [
          {
            href: "/workspace/funds",
            title: "الخزنة",
            text: "الأرصدة وفروق العد.",
            icon: Banknote,
            tone: "bg-accent-soft text-[#8a5a12]",
          },
        ]
      : []),
    {
      href: "/workspace/inventory",
      title: "ابحث عن صنف",
      text: "الرصيد والسعر بالاسم أو الباركود.",
      icon: Search,
      tone: "bg-info-soft text-info",
    },
    ...(canPurchase
      ? [
          {
            href: "/workspace/purchasing/invoices/new",
            title: "فاتورة شراء جديدة",
            text: "استلام بضاعة من مورد.",
            icon: FilePlus2,
            tone: "bg-primary-soft text-primary",
          },
          {
            href: "/workspace/purchasing/suppliers",
            title: "الموردين",
            text: "الحسابات والدفع.",
            icon: Truck,
            tone: "bg-accent-soft text-[#8a5a12]",
          },
        ]
      : []),
    ...(canManage
      ? [
          {
            href: "/workspace/inventory/products/new",
            title: "صنف جديد",
            text: "إضافة صنف وسعره.",
            icon: PackagePlus,
            tone: "bg-success-soft text-success",
          },
        ]
      : []),
    ...(canAdjust
      ? [
          {
            href: "/workspace/inventory/counts",
            title: "الجرد",
            text: "عدّ البضاعة على الرف.",
            icon: ClipboardCheck,
            tone: "bg-info-soft text-info",
          },
        ]
      : []),
    ...(permissions.has("inventory.print_labels")
      ? [
          {
            href: "/workspace/inventory/labels",
            title: "طباعة باركود",
            text: "ملصقات للأصناف.",
            icon: Barcode,
            tone: "bg-primary-soft text-primary",
          },
        ]
      : []),
    ...(employee.role === "admin"
      ? [
          {
            href: "/workspace/employees",
            title: "الموظفين",
            text: "الحسابات والصلاحيات.",
            icon: UsersRound,
            tone: "bg-accent-soft text-[#8a5a12]",
          },
        ]
      : []),
  ];

  return (
    <WorkspaceShell
      title={`أهلاً، ${employee.display_name}`}
      description={today}
    >
      {message && (
        <StatusMessage tone={message.tone} className="mb-6 max-w-xl">
          {message.text}
        </StatusMessage>
      )}
      {needsShift && (
        <section aria-labelledby="open-shift" className="mb-8">
          <h2 id="open-shift" className="mb-3 text-lg font-bold">
            فتح وردية
          </h2>
          <OpenShiftForm />
        </section>
      )}
      <section aria-label="أرقام النهارده" className="mb-8">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label="أصناف قربت تخلص"
            value={formatQuantity(low)}
            href="/workspace/inventory?view=low"
            icon={TriangleAlert}
            tone={low ? "danger" : "neutral"}
          />
          {purchasing && (
            <>
              <StatTile
                label="علينا للموردين"
                value={formatMoney(purchasing.owed)}
                href="/workspace/purchasing/suppliers"
                icon={HandCoins}
                tone={purchasing.owed > 0 ? "danger" : "neutral"}
              />
              <StatTile
                label="فواتير آجل"
                value={formatQuantity(purchasing.unpaid)}
                href="/workspace/purchasing?view=unpaid"
                icon={ReceiptText}
              />
              <StatTile
                label="أوامر شراء مفتوحة"
                value={formatQuantity(purchasing.openOrders)}
                href="/workspace/purchasing/orders"
                icon={ClipboardList}
              />
            </>
          )}
        </div>
      </section>

      <h2 className="mb-4 text-lg font-bold">عايز تعمل إيه؟</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map(({ href, title, text, icon, tone }) => (
          <li key={href}>
            <NavTile
              href={href}
              title={title}
              text={text}
              icon={icon}
              tone={tone}
            />
          </li>
        ))}
      </ul>
    </WorkspaceShell>
  );
}
