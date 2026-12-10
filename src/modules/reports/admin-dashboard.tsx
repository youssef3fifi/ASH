import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  BarChart3,
  Boxes,
  CalendarClock,
  CircleCheck,
  ClipboardPlus,
  HandCoins,
  MessageSquareWarning,
  PackageCheck,
  PiggyBank,
  Receipt,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  TriangleAlert,
  Truck,
  Wallet,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReactNode } from "react";
import { StatTile } from "@/components/stat-tile";
import { StatusMessage } from "@/components/ui/status-message";
import { cn } from "@/lib/utils";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { customerReadCodes, debtReadCodes } from "@/modules/maintenance/access";
import { accountLabels } from "@/modules/sales/labels";
import { canOpenReport, reportDefinition } from "./definitions";
import { reportMessages } from "./labels";
import { loadDashboard, type Dashboard } from "./queries";
import { RangePicker } from "./range-picker";
import { rangeLabel, rangeQuery, type DateRange } from "./range";

type Card = {
  key: string;
  label: string;
  value: string;
  href?: string;
  icon: typeof Wallet;
  tone?: "neutral" | "danger" | "success";
};

type SummaryLine = Omit<Card, "key">;

const summaryTones = {
  neutral: "text-foreground",
  danger: "text-destructive",
  success: "text-success",
} as const;

/** One line of the work summary as a card; opens its report when it has one. */
function SummaryCard({ line }: { line: SummaryLine }) {
  const Icon = line.icon;
  const body = (
    <>
      <span className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Icon aria-hidden className="size-4 shrink-0" />
        {line.label}
      </span>
      <span
        className={cn(
          "mt-1 block text-lg font-extrabold tabular-nums",
          summaryTones[line.tone ?? "neutral"],
        )}
      >
        {line.value}
      </span>
    </>
  );
  const className =
    "flex h-full flex-col items-center justify-center rounded-2xl border border-border bg-card p-4 text-center shadow-sm";
  return line.href ? (
    <Link
      href={line.href}
      className={cn(
        className,
        "transition hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring",
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/**
 * The admin's home: the shop's money, stock and maintenance for the chosen
 * Cairo days, each number opening the records behind it. Cost and profit
 * cards only appear with those permissions (the database blanks them too).
 */
export async function AdminDashboard({
  supabase,
  permissions,
  range,
}: {
  supabase: SupabaseClient;
  permissions: ReadonlySet<string>;
  range: DateRange;
}) {
  const data = await loadDashboard(supabase, range);
  return <DashboardView data={data} permissions={permissions} range={range} />;
}

/** The dashboard for figures already loaded (also used by the dev preview). */
export function DashboardView({
  data,
  permissions,
  range,
  basePath = "/workspace",
}: {
  data: Dashboard;
  permissions: ReadonlySet<string>;
  range: DateRange;
  basePath?: string;
}) {
  const period = rangeQuery(range);
  const report = (key: string, extra = "") => {
    const definition = reportDefinition(key);
    return definition && canOpenReport(definition, permissions)
      ? `/workspace/reports/${key}?${[period, extra].filter(Boolean).join("&")}`
      : undefined;
  };
  const page = (href: string, ...codes: string[]) =>
    codes.length === 0 || codes.some((code) => permissions.has(code))
      ? href
      : undefined;
  const money = (value: number | null | undefined) => formatMoney(value ?? 0);
  const count = (value: number | null | undefined) =>
    formatQuantity(value ?? 0);

  const moneyCards: Card[] = [
    {
      key: "revenue",
      label: "الإيراد",
      value: money(data.revenue),
      href: report("revenue"),
      icon: TrendingUp,
    },
    ...(data.gross_profit !== null
      ? [
          {
            key: "gross",
            label: "مجمل الربح",
            value: money(data.gross_profit),
            href: report("gross_profit"),
            icon: PiggyBank,
            tone:
              data.gross_profit < 0
                ? ("danger" as const)
                : ("success" as const),
          },
        ]
      : []),
    ...(data.net_profit !== null
      ? [
          {
            key: "net",
            label: "صافي الربح",
            value: money(data.net_profit),
            href: report("net_profit"),
            icon: PiggyBank,
            tone:
              data.net_profit < 0 ? ("danger" as const) : ("success" as const),
          },
        ]
      : []),
    {
      key: "expenses",
      label: "المصروفات",
      value: money(data.expenses),
      href: report("expenses"),
      icon: Receipt,
    },
    {
      key: "balance",
      label: "الرصيد الموحد",
      value: money(data.balance),
      href: page("/workspace/funds", "finance.manage"),
      icon: Banknote,
    },
    {
      key: "receivables",
      label: "فلوس على العملاء",
      value: money(data.receivables),
      href:
        report("receivables", "all_dates=true") ??
        page("/workspace/customers/debts", ...debtReadCodes),
      icon: HandCoins,
      tone: data.receivables > 0 ? "danger" : "neutral",
    },
    {
      key: "payables",
      label: "علينا للموردين",
      value: money(data.payables),
      href:
        report("payables") ??
        page("/workspace/purchasing/suppliers", "purchasing.manage"),
      icon: Truck,
      tone: data.payables > 0 ? "danger" : "neutral",
    },
  ];
  const stockCards: Card[] = [
    ...(data.stock_value !== null
      ? [
          {
            key: "stock",
            label: "قيمة المخزون",
            value: money(data.stock_value),
            href: report("valuation"),
            icon: Boxes,
          },
        ]
      : []),
    {
      key: "low",
      label: "أصناف قربت تخلص",
      value: count(data.low_stock),
      href: report("low_stock") ?? "/workspace/inventory?view=low",
      icon: TriangleAlert,
      tone: data.low_stock > 0 ? "danger" : "neutral",
    },
  ];
  const serviceCards: Card[] = [
    {
      key: "active",
      label: "صيانة شغالة",
      value: count(data.active_jobs),
      href: page("/workspace/maintenance", "repairs.read_all"),
      icon: Wrench,
    },
    {
      key: "completed",
      label: "صيانة خلصت",
      value: count(data.completed_jobs),
      href: report("maintenance"),
      icon: CircleCheck,
      tone: "success",
    },
    {
      key: "ready",
      label: "جاهزة للتسليم",
      value: count(data.ready),
      href: page("/workspace/maintenance?view=ready", "repairs.read_all"),
      icon: PackageCheck,
    },
    {
      key: "visits",
      label: "زيارات منزلية",
      value: count(data.home_visits),
      href: report("home_service"),
      icon: CalendarClock,
    },
    {
      key: "custody",
      label: "عهدة فلوس مع الفنيين",
      value: money(data.custody),
      href: report("custody"),
      icon: Wallet,
    },
    {
      key: "parts",
      label: "قطع مع الفنيين",
      value: count(data.parts_out),
      href: report("parts_custody"),
      icon: Boxes,
    },
    {
      key: "complaints",
      label: "شكاوى مفتوحة",
      value: count(data.open_complaints),
      href: page("/workspace/customers/complaints", ...customerReadCodes),
      icon: MessageSquareWarning,
      tone: data.open_complaints > 0 ? "danger" : "neutral",
    },
  ];

  const tiles = (cards: Card[]): ReactNode =>
    cards.map((card) => (
      <StatTile
        key={card.key}
        label={card.label}
        value={card.value}
        href={card.href}
        icon={card.icon}
        tone={card.tone}
      />
    ));
  const summary = data.summary;
  const lines: SummaryLine[] = [
    {
      label: "فواتير بيع",
      value: `${count(summary.sales_count)} — ${money(summary.sales_total)}`,
      href: report("sales"),
      icon: ShoppingBag,
    },
    {
      label: "فواتير صيانة",
      value: `${count(summary.repair_count)} — ${money(summary.repair_total)}`,
      href: report("revenue"),
      icon: Wrench,
    },
    {
      label: "مرتجعات",
      value: `${count(summary.returns_count)} — ${money(summary.refunds)}`,
      href: report("returns"),
      icon: RotateCcw,
    },
    {
      label: "أجهزة استلمناها",
      value: count(summary.new_jobs),
      href: report("maintenance"),
      icon: ClipboardPlus,
    },
    {
      label: "أجهزة اتسلمت للعميل",
      value: count(summary.delivered),
      icon: PackageCheck,
    },
    {
      label: "تحصيل ديون صيانة",
      value: money(summary.debt_collected),
      href: report("receivables", "all_dates=true"),
      icon: HandCoins,
    },
    {
      label: "مصروفات",
      value: `${count(summary.expenses_count)} — ${money(data.expenses)}`,
      href: report("expenses"),
      icon: Receipt,
    },
    {
      label: "فلوس دخلت",
      value: money(summary.money_in),
      icon: ArrowDownToLine,
      tone: "success",
    },
    {
      label: "فلوس خرجت",
      value: money(summary.money_out),
      icon: ArrowUpFromLine,
      tone: "danger",
    },
  ];

  return (
    <>
      <RangePicker basePath={basePath} range={range} />
      {range.invalid && (
        <StatusMessage tone="error" className="mb-5 max-w-xl">
          {reportMessages.bad_range.text}
        </StatusMessage>
      )}
      <section aria-labelledby="dash-money" className="mb-8">
        <h2 id="dash-money" className="mb-3 text-lg font-bold">
          الفلوس — {rangeLabel(range)}
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles(moneyCards)}
        </div>
        <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
          {Object.entries(data.accounts ?? {}).map(([account, amount]) => (
            <div key={account} className="flex gap-1.5">
              <dt>{accountLabels[account] ?? account}:</dt>
              <dd className="font-bold text-foreground">{money(amount)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="dash-work" className="mb-8">
        <h2 id="dash-work" className="mb-3 text-lg font-bold">
          المخزون والصيانة
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles([...stockCards, ...serviceCards])}
        </div>
      </section>
      <section
        aria-labelledby="dash-summary"
        className="mx-auto mb-8 w-full max-w-4xl"
      >
        <h2 id="dash-summary" className="mb-3 text-center text-lg font-bold">
          ملخص الشغل
        </h2>
        <ul className="flex flex-wrap justify-center gap-3">
          {lines.map((line) => (
            <li
              key={line.label}
              className="w-full min-[420px]:w-[calc(50%-0.375rem)] md:w-[calc((100%-1.5rem)/3)]"
            >
              <SummaryCard line={line} />
            </li>
          ))}
        </ul>
        {(report("sales") || report("revenue")) && (
          <div className="mt-4 text-center">
            <Link
              href="/workspace/reports"
              className="inline-flex items-center gap-2 font-bold text-primary hover:underline"
            >
              <BarChart3 aria-hidden className="size-4" />
              كل التقارير
            </Link>
          </div>
        )}
      </section>
    </>
  );
}
