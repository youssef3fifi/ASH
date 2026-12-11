import {
  BarChart3,
  Barcode,
  ClipboardCheck,
  ClipboardList,
  FilePlus2,
  HandCoins,
  Banknote,
  CalendarClock,
  ClipboardPlus,
  Contact,
  PackageCheck,
  PackagePlus,
  Receipt,
  ReceiptText,
  ScanBarcode,
  Search,
  TriangleAlert,
  Truck,
  UsersRound,
  Wallet,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { NavTile } from "@/components/nav-tile";
import { StatTile } from "@/components/stat-tile";
import { StatusMessage } from "@/components/ui/status-message";
import { WorkspaceShell } from "@/components/workspace-shell";
import { BUSINESS_TIME_ZONE } from "@/lib/business-date";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { loadStockLevels } from "@/modules/inventory/queries";
import { customerReadCodes, debtReadCodes } from "@/modules/maintenance/access";
import {
  arrivedProducts,
  loadCustomerDebts,
  loadProductRequests,
} from "@/modules/maintenance/queries";
import { moneyMessage } from "@/modules/money/labels";
import { pendingHandoverCount } from "@/modules/money/queries";
import { readsReports } from "@/modules/reports/access";
import { AdminDashboard } from "@/modules/reports/admin-dashboard";
import { resolveRange } from "@/modules/reports/range";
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

async function maintenanceNumbers(
  supabase: Awaited<ReturnType<typeof requireEmployee>>["supabase"],
  seesDebts: boolean,
) {
  const [ready, visits, debts] = await Promise.all([
    supabase
      .from("repair_jobs")
      .select("id", { count: "exact", head: true })
      .eq("kind", "workshop")
      .in("status", ["repaired", "not_repaired"]),
    supabase
      .from("repair_jobs")
      .select("id", { count: "exact", head: true })
      .eq("kind", "home")
      .in("status", ["booked", "in_progress"]),
    seesDebts ? loadCustomerDebts(supabase) : null,
  ]);
  return {
    ready: ready.count ?? 0,
    visits: visits.count ?? 0,
    owed: debts
      ? debts.reduce((sum, row) => sum + Number(row.balance), 0)
      : null,
  };
}

async function arrivedRequestCount(
  supabase: Awaited<ReturnType<typeof requireEmployee>>["supabase"],
) {
  const requests = await loadProductRequests(supabase, { waiting: true });
  const arrived = await arrivedProducts(supabase, requests);
  return requests.filter(
    (request) => request.product_id && arrived.has(request.product_id),
  ).length;
}

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    range?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const { supabase, employee } = await requireEmployee();
  const query = await searchParams;
  const status = query.status;
  const message = salesMessage(status) ?? moneyMessage(status);
  const permissions = await grantedPermissions(supabase, employee);
  const canPurchase = permissions.has("purchasing.manage");
  const canManage = permissions.has("inventory.manage");
  const canAdjust =
    permissions.has("inventory.adjust") || employee.role === "admin";
  const canSell = permissions.has("sales.checkout");
  const readsSales =
    permissions.has("sales.read_own") || permissions.has("sales.read_others");
  const readsRepairs = permissions.has("repairs.read_all");
  const readsCustomers = customerReadCodes.some((code) =>
    permissions.has(code),
  );
  const receivesCash = permissions.has("finance.receive_custody");
  // The admin dashboard replaces the four home numbers (Phase 8).
  const dashboard = permissions.has("reports.read");
  const [low, purchasing, shift, repairs, arrived, handovers] =
    await Promise.all([
      lowStockCount(supabase),
      canPurchase ? purchasingNumbers(supabase) : null,
      permissions.has("shifts.manage_own")
        ? loadOpenShift(supabase, employee.id)
        : null,
      readsRepairs
        ? maintenanceNumbers(
            supabase,
            debtReadCodes.some((code) => permissions.has(code)),
          )
        : null,
      readsCustomers ? arrivedRequestCount(supabase) : 0,
      receivesCash ? pendingHandoverCount(supabase) : 0,
    ]);
  const needsShift = permissions.has("shifts.manage_own") && !shift;
  const today = new Intl.DateTimeFormat("ar-EG", {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: "full",
  }).format(new Date());

  const tiles: Tile[] = [
    ...(permissions.has("repairs.read_assigned")
      ? [
          {
            href: "/workspace/tasks",
            title: "مهامي",
            text: "الأجهزة والزيارات اللي عليك.",
            icon: ClipboardList,
            tone: "bg-primary-soft text-primary",
          },
        ]
      : []),
    ...(permissions.has("repairs.intake")
      ? [
          {
            href: "/workspace/maintenance/new",
            title: "طلب صيانة",
            text: "استلام جهاز أو حجز زيارة.",
            icon: ClipboardPlus,
            tone: "bg-accent-soft text-accent-foreground",
          },
        ]
      : []),
    ...(readsRepairs
      ? [
          {
            href: "/workspace/maintenance",
            title: "الصيانة",
            text: "الورشة والزيارات والقطع.",
            icon: Wrench,
            tone: "bg-info-soft text-info",
          },
        ]
      : []),
    ...(readsCustomers
      ? [
          {
            href: "/workspace/customers",
            title: "العملاء",
            text: "الحساب والشكاوى والطلبات.",
            icon: Contact,
            tone: "bg-success-soft text-success",
          },
        ]
      : []),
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
    ...(permissions.has("finance.record_expense")
      ? [
          {
            href: "/workspace/money/expense",
            title: "مصروف جديد",
            text: "فلوس طلعت من الدرج.",
            icon: Receipt,
            tone: "bg-destructive-soft text-destructive",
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
            tone: "bg-accent-soft text-accent-foreground",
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
            tone: "bg-accent-soft text-accent-foreground",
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
    ...(readsReports(permissions)
      ? [
          {
            href: "/workspace/reports",
            title: "التقارير",
            text: "المبيعات والأرباح والمخزون والحسابات.",
            icon: BarChart3,
            tone: "bg-info-soft text-info",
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
            tone: "bg-accent-soft text-accent-foreground",
          },
        ]
      : []),
  ];

  // At most four numbers: repairs first, then stock and purchasing.
  const stats: ReactNode[] = [
    ...(repairs
      ? [
          <StatTile
            key="ready"
            label="جاهزة للتسليم"
            value={formatQuantity(repairs.ready)}
            href="/workspace/maintenance?view=ready"
            icon={PackageCheck}
          />,
          <StatTile
            key="visits"
            label="زيارات مفتوحة"
            value={formatQuantity(repairs.visits)}
            href="/workspace/maintenance/home-visits"
            icon={CalendarClock}
          />,
          ...(repairs.owed !== null
            ? [
                <StatTile
                  key="owed"
                  label="فلوس على العملاء"
                  value={formatMoney(repairs.owed)}
                  href="/workspace/customers/debts"
                  icon={HandCoins}
                  tone={repairs.owed > 0 ? "danger" : "neutral"}
                />,
              ]
            : []),
        ]
      : []),
    <StatTile
      key="low"
      label="أصناف قربت تخلص"
      value={formatQuantity(low)}
      href="/workspace/inventory?view=low"
      icon={TriangleAlert}
      tone={low ? "danger" : "neutral"}
    />,
    ...(purchasing
      ? [
          <StatTile
            key="suppliers"
            label="علينا للموردين"
            value={formatMoney(purchasing.owed)}
            href="/workspace/purchasing/suppliers"
            icon={HandCoins}
            tone={purchasing.owed > 0 ? "danger" : "neutral"}
          />,
          <StatTile
            key="unpaid"
            label="فواتير آجل"
            value={formatQuantity(purchasing.unpaid)}
            href="/workspace/purchasing?view=unpaid"
            icon={ReceiptText}
          />,
          <StatTile
            key="orders"
            label="أوامر شراء مفتوحة"
            value={formatQuantity(purchasing.openOrders)}
            href="/workspace/purchasing/orders"
            icon={ClipboardList}
          />,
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
      {arrived > 0 && (
        <Link
          href="/workspace/customers/requests"
          className="mb-6 flex max-w-xl items-center gap-2 rounded-lg border border-success/25 bg-success-soft px-3.5 py-3 text-sm font-semibold text-success"
        >
          <PackageCheck aria-hidden className="size-5 shrink-0" />
          {`${formatQuantity(arrived)} طلب صنف وصل المخزن. كلم العملاء.`}
        </Link>
      )}
      {handovers > 0 && (
        <Link
          href="/workspace/money/handovers"
          className="mb-6 flex max-w-xl items-center gap-2 rounded-lg border border-accent/30 bg-accent-soft px-3.5 py-3 text-sm font-semibold text-accent-foreground"
        >
          <Wallet aria-hidden className="size-5 shrink-0" />
          {`${formatQuantity(handovers)} تسليم فلوس من فني مستني تأكيدك.`}
        </Link>
      )}
      {dashboard ? (
        <AdminDashboard
          supabase={supabase}
          permissions={permissions}
          range={resolveRange(query)}
        />
      ) : (
        <section aria-label="أرقام النهارده" className="mb-8">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.slice(0, 4)}
          </div>
        </section>
      )}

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
