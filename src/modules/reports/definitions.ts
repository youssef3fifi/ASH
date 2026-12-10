import { movementKindLabels } from "@/modules/inventory/labels";
import { jobLabel, jobStatus } from "@/modules/maintenance/labels";
import {
  invoiceStatus as purchaseStatus,
  ledgerKindLabels,
} from "@/modules/purchasing/labels";
import {
  fundKindLabels,
  invoiceStatus as saleStatus,
  paymentMethodLabels,
} from "@/modules/sales/labels";

// What each report shows. The database decides the rows (and blanks cost and
// profit figures the employee may not see); these definitions decide the
// Arabic headings, which columns appear and which ones add up. The screen,
// the Excel file and the print page all build from the same definition, so
// their totals match.

export type ReportKey =
  | "sales"
  | "returns"
  | "revenue"
  | "gross_profit"
  | "net_profit"
  | "expenses"
  | "inventory"
  | "valuation"
  | "low_stock"
  | "movements"
  | "damaged"
  | "purchases"
  | "maintenance"
  | "home_service"
  | "parts_custody"
  | "receivables"
  | "payables"
  | "supplier_statement"
  | "custody"
  | "commissions"
  | "employees";

export type ColumnKind =
  "text" | "money" | "quantity" | "count" | "percent" | "day" | "time";

export type Row = Record<string, unknown>;

export type Column = {
  key: string;
  label: string;
  kind: ColumnKind;
  /** Hidden from employees without the cost (or profit) permission. */
  gate?: "cost" | "profit";
  /** Added up in the totals row. */
  total?: boolean;
  /** Excel and print only; the screen keeps to a few columns. */
  exportOnly?: boolean;
  /** Arabic names for stored codes. */
  values?: Record<string, string>;
  /** Text built from the whole row, for the screen and the files. */
  text?: (row: Row) => string;
  /** The record behind the cell, opened from the screen. */
  link?: (row: Row) => string | null;
};

export type FilterName =
  | "employee"
  | "technician"
  | "supplier"
  | "product"
  | "status"
  | "method"
  | "kind"
  | "q"
  | "all_dates";

export type FilterOption = { value: string; label: string };

export type ReportFilter = {
  name: FilterName;
  label: string;
  /** Fixed choices; people, suppliers and items come from the database. */
  options?: FilterOption[];
};

export type ReportGroup = "sales" | "stock" | "service" | "money";

export const reportGroupLabels: Record<ReportGroup, string> = {
  sales: "المبيعات والأرباح",
  stock: "المخزون والمشتريات",
  service: "الصيانة",
  money: "الحسابات والموظفين",
};

export type ReportDefinition = {
  key: ReportKey;
  title: string;
  description: string;
  group: ReportGroup;
  /** Shows the current state; the dates do not change it. */
  snapshot?: boolean;
  /** The whole report needs this permission on top of its own. */
  needs?: "cost" | "profit";
  filters: ReportFilter[];
  columns: Column[];
  /** Opens the record behind a row. */
  rowLink?: (row: Row) => string | null;
};

const text = (value: unknown) =>
  value === null || value === undefined ? "" : String(value);
const id = (row: Row, key = "id") =>
  typeof row[key] === "string" ? (row[key] as string) : null;
const arabicNumber = new Intl.NumberFormat("ar-EG", { useGrouping: false });
const numbered = (label: string) => (row: Row) =>
  row.number === null || row.number === undefined
    ? "—"
    : `${label} ${arabicNumber.format(Number(row.number))}`;

const jobStatusLabels = Object.fromEntries(
  Object.entries(jobStatus).map(([code, entry]) => [code, entry.label]),
);
const saleStatusLabels = Object.fromEntries(
  Object.entries(saleStatus).map(([code, entry]) => [code, entry.label]),
);
const purchaseStatusLabels = Object.fromEntries(
  Object.entries(purchaseStatus).map(([code, entry]) => [code, entry.label]),
);
const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const bucketLabels: Record<string, string> = {
  available: "متاح",
  damaged: "تالف",
  custody: "مع فني",
};
const returnKindLabels: Record<string, string> = {
  return: "مرتجع",
  warranty_replaced: "ضمان: بديل",
  warranty_refunded: "ضمان: رجوع فلوس",
};
const commissionKindLabels: Record<string, string> = {
  earned: "عمولة مستحقة",
  paid: "عمولة اتصرفت",
};
const commissionSourceLabels: Record<string, string> = {
  sales_invoice: "فاتورة",
  repair_invoice: "صيانة",
};
const roleLabels: Record<string, string> = {
  admin: "المدير",
  cashier: "الكاشير",
  technician: "الفني",
};
const statementKindLabels: Record<string, string> = {
  opening: "رصيد أول الفترة",
  ...ledgerKindLabels,
};
const workshopStatus = ["received", "under_repair", "repaired"];
const homeStatus = ["booked", "in_progress", "completed"];
const pick = (codes: string[]) =>
  codes
    .concat(["delivered", "not_repaired", "cancelled"])
    .filter(
      (code, index, all) =>
        all.indexOf(code) === index && jobStatusLabels[code] !== undefined,
    );

const salesDay = (row: Row) =>
  `/workspace/reports/sales?range=custom&from=${text(row.day)}&to=${text(row.day)}`;

const definitions: ReportDefinition[] = [
  {
    key: "sales",
    title: "المبيعات",
    description: "فواتير البيع في الفترة.",
    group: "sales",
    filters: [
      { name: "employee", label: "الكاشير" },
      {
        name: "status",
        label: "الحالة",
        options: [
          { value: "final", label: "المدفوعة" },
          { value: "cancelled", label: "الملغية" },
          { value: "all", label: "الكل" },
        ],
      },
    ],
    rowLink: (row) => (id(row) ? `/workspace/sales/${id(row)}` : null),
    columns: [
      {
        key: "number",
        label: "الفاتورة",
        kind: "text",
        text: numbered("فاتورة"),
      },
      { key: "created_at", label: "الوقت", kind: "time" },
      { key: "cashier_name", label: "الكاشير", kind: "text" },
      { key: "customer_name", label: "العميل", kind: "text", exportOnly: true },
      {
        key: "status",
        label: "الحالة",
        kind: "text",
        values: saleStatusLabels,
        exportOnly: true,
      },
      {
        key: "discount",
        label: "الخصم",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      { key: "total", label: "الإجمالي", kind: "money", total: true },
      {
        key: "cost",
        label: "التكلفة",
        kind: "money",
        total: true,
        gate: "cost",
        exportOnly: true,
      },
      {
        key: "profit",
        label: "الربح",
        kind: "money",
        total: true,
        gate: "profit",
      },
    ],
  },
  {
    key: "returns",
    title: "المرتجعات والضمان",
    description: "مرتجعات البيع واستبدال الضمان في الفترة.",
    group: "sales",
    filters: [
      { name: "employee", label: "الموظف" },
      {
        name: "kind",
        label: "النوع",
        options: [
          { value: "return", label: "مرتجع" },
          { value: "warranty", label: "ضمان" },
        ],
      },
    ],
    rowLink: (row) =>
      id(row, "invoice_id")
        ? `/workspace/sales/${id(row, "invoice_id")}`
        : null,
    columns: [
      { key: "kind", label: "النوع", kind: "text", values: returnKindLabels },
      { key: "created_at", label: "الوقت", kind: "time" },
      {
        key: "invoice_number",
        label: "الفاتورة",
        kind: "text",
        text: (row) => numbered("فاتورة")({ number: row.invoice_number }),
      },
      {
        key: "created_by_name",
        label: "الموظف",
        kind: "text",
        exportOnly: true,
      },
      {
        key: "method",
        label: "طريقة الرد",
        kind: "text",
        values: paymentMethodLabels,
        exportOnly: true,
      },
      { key: "reason", label: "السبب", kind: "text", exportOnly: true },
      { key: "amount", label: "المبلغ المرتجع", kind: "money", total: true },
    ],
  },
  {
    key: "revenue",
    title: "الإيرادات",
    description: "المبيعات بعد المرتجعات وفواتير الصيانة، يوم بيوم.",
    group: "sales",
    rowLink: salesDay,
    filters: [],
    columns: [
      { key: "day", label: "اليوم", kind: "day" },
      {
        key: "sales",
        label: "المبيعات",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "refunds",
        label: "المرتجعات",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      { key: "net_sales", label: "صافي المبيعات", kind: "money", total: true },
      { key: "repair_revenue", label: "الصيانة", kind: "money", total: true },
      { key: "revenue", label: "الإيراد", kind: "money", total: true },
    ],
  },
  {
    key: "gross_profit",
    title: "مجمل الربح",
    description: "الإيراد ناقص تكلفة البضاعة وقطع الصيانة ومصاريفها.",
    group: "sales",
    needs: "profit",
    rowLink: salesDay,
    filters: [],
    columns: [
      { key: "day", label: "اليوم", kind: "day" },
      { key: "net_sales", label: "صافي المبيعات", kind: "money", total: true },
      { key: "sales_cost", label: "تكلفة البضاعة", kind: "money", total: true },
      {
        key: "repair_revenue",
        label: "الصيانة",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "repair_cost",
        label: "تكلفة قطع الصيانة",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "repair_expenses",
        label: "مصاريف الصيانة",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      { key: "gross_profit", label: "مجمل الربح", kind: "money", total: true },
    ],
  },
  {
    key: "net_profit",
    title: "صافي الربح",
    description: "مجمل الربح ناقص العمولات والمصروفات.",
    group: "sales",
    needs: "profit",
    rowLink: salesDay,
    filters: [],
    columns: [
      { key: "day", label: "اليوم", kind: "day" },
      {
        key: "revenue",
        label: "الإيراد",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "costs",
        label: "التكلفة",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      { key: "gross_profit", label: "مجمل الربح", kind: "money", total: true },
      { key: "commissions", label: "العمولات", kind: "money", total: true },
      { key: "other_expenses", label: "المصروفات", kind: "money", total: true },
      { key: "net_profit", label: "صافي الربح", kind: "money", total: true },
    ],
  },
  {
    key: "expenses",
    title: "المصروفات",
    description: "كل مصروف اتسجل في الفترة.",
    group: "sales",
    filters: [
      { name: "employee", label: "الموظف" },
      {
        name: "method",
        label: "طريقة الدفع",
        options: options(paymentMethodLabels),
      },
    ],
    rowLink: (row) =>
      id(row, "job_id")
        ? `/workspace/maintenance/jobs/${id(row, "job_id")}`
        : null,
    columns: [
      { key: "expense_date", label: "اليوم", kind: "day" },
      { key: "description", label: "البيان", kind: "text" },
      { key: "employee_name", label: "الموظف", kind: "text" },
      {
        key: "job_number",
        label: "طلب الصيانة",
        kind: "text",
        text: (row) => (row.job_number ? jobLabel(text(row.job_number)) : ""),
        exportOnly: true,
      },
      {
        key: "method",
        label: "طريقة الدفع",
        kind: "text",
        values: paymentMethodLabels,
        exportOnly: true,
      },
      {
        key: "recorded_by_name",
        label: "سجله",
        kind: "text",
        exportOnly: true,
      },
      { key: "amount", label: "المبلغ", kind: "money", total: true },
    ],
  },
  {
    key: "inventory",
    title: "المخزون",
    description: "رصيد كل صنف دلوقتي.",
    group: "stock",
    snapshot: true,
    filters: [{ name: "q", label: "اسم الصنف أو الكود" }],
    rowLink: (row) =>
      id(row) ? `/workspace/inventory/products/${id(row)}` : null,
    columns: [
      { key: "name", label: "الصنف", kind: "text" },
      { key: "sku", label: "الكود", kind: "text", exportOnly: true },
      { key: "unit_name", label: "الوحدة", kind: "text", exportOnly: true },
      { key: "available", label: "المتاح", kind: "quantity", total: true },
      { key: "damaged", label: "التالف", kind: "quantity", total: true },
      {
        key: "threshold",
        label: "الحد الأدنى",
        kind: "quantity",
        exportOnly: true,
      },
      {
        key: "stock_value",
        label: "قيمة المخزون",
        kind: "money",
        total: true,
        gate: "cost",
      },
    ],
  },
  {
    key: "valuation",
    title: "تقييم المخزون",
    description: "قيمة البضاعة بسعر الشراء دلوقتي.",
    group: "stock",
    snapshot: true,
    needs: "cost",
    filters: [],
    rowLink: (row) =>
      id(row) ? `/workspace/inventory/products/${id(row)}` : null,
    columns: [
      { key: "name", label: "الصنف", kind: "text" },
      { key: "sku", label: "الكود", kind: "text", exportOnly: true },
      { key: "available", label: "المتاح", kind: "quantity", total: true },
      { key: "average_cost", label: "متوسط التكلفة", kind: "money" },
      { key: "stock_value", label: "قيمة المتاح", kind: "money", total: true },
      {
        key: "damaged_value",
        label: "قيمة التالف",
        kind: "money",
        total: true,
      },
    ],
  },
  {
    key: "low_stock",
    title: "النواقص",
    description: "الأصناف اللي وصلت للحد الأدنى أو أقل.",
    group: "stock",
    snapshot: true,
    filters: [],
    rowLink: (row) =>
      id(row) ? `/workspace/inventory/products/${id(row)}` : null,
    columns: [
      { key: "name", label: "الصنف", kind: "text" },
      { key: "sku", label: "الكود", kind: "text", exportOnly: true },
      { key: "available", label: "المتاح", kind: "quantity" },
      { key: "threshold", label: "الحد الأدنى", kind: "quantity" },
      {
        key: "waiting_requests",
        label: "طلبات عملاء",
        kind: "count",
        total: true,
      },
    ],
  },
  {
    key: "movements",
    title: "حركة المخزون",
    description: "كل دخول وخروج للبضاعة في الفترة.",
    group: "stock",
    filters: [
      { name: "product", label: "الصنف" },
      {
        name: "kind",
        label: "نوع الحركة",
        options: options(movementKindLabels),
      },
    ],
    columns: [
      { key: "occurred_at", label: "الوقت", kind: "time" },
      { key: "product", label: "الصنف", kind: "text" },
      {
        key: "kind",
        label: "الحركة",
        kind: "text",
        values: movementKindLabels,
      },
      {
        key: "bucket",
        label: "المكان",
        kind: "text",
        values: bucketLabels,
        exportOnly: true,
      },
      { key: "quantity", label: "الكمية", kind: "quantity" },
      { key: "unit_name", label: "الوحدة", kind: "text", exportOnly: true },
      {
        key: "unit_cost",
        label: "تكلفة الوحدة",
        kind: "money",
        gate: "cost",
        exportOnly: true,
      },
      {
        key: "value",
        label: "القيمة",
        kind: "money",
        total: true,
        gate: "cost",
        exportOnly: true,
      },
      { key: "actor_name", label: "الموظف", kind: "text", exportOnly: true },
      { key: "note", label: "ملاحظة", kind: "text", exportOnly: true },
    ],
  },
  {
    key: "damaged",
    title: "التالف",
    description: "البضاعة اللي دخلت أو خرجت من التالف في الفترة.",
    group: "stock",
    filters: [{ name: "product", label: "الصنف" }],
    columns: [
      { key: "occurred_at", label: "الوقت", kind: "time" },
      { key: "product", label: "الصنف", kind: "text" },
      {
        key: "kind",
        label: "الحركة",
        kind: "text",
        values: movementKindLabels,
      },
      { key: "quantity", label: "الكمية", kind: "quantity", total: true },
      { key: "unit_name", label: "الوحدة", kind: "text", exportOnly: true },
      {
        key: "value",
        label: "القيمة",
        kind: "money",
        total: true,
        gate: "cost",
      },
      { key: "actor_name", label: "الموظف", kind: "text", exportOnly: true },
      { key: "note", label: "ملاحظة", kind: "text", exportOnly: true },
    ],
  },
  {
    key: "purchases",
    title: "المشتريات",
    description: "فواتير الشراء في الفترة.",
    group: "stock",
    filters: [
      { name: "supplier", label: "المورد" },
      {
        name: "status",
        label: "الدفع",
        options: options(purchaseStatusLabels),
      },
    ],
    rowLink: (row) =>
      id(row) ? `/workspace/purchasing/invoices/${id(row)}` : null,
    columns: [
      {
        key: "number",
        label: "الفاتورة",
        kind: "text",
        text: numbered("شراء"),
      },
      { key: "invoice_date", label: "اليوم", kind: "day" },
      { key: "supplier", label: "المورد", kind: "text" },
      {
        key: "supplier_invoice_number",
        label: "رقم فاتورة المورد",
        kind: "text",
        exportOnly: true,
      },
      {
        key: "status",
        label: "الدفع",
        kind: "text",
        values: purchaseStatusLabels,
      },
      {
        key: "items_total",
        label: "قيمة البضاعة",
        kind: "money",
        total: true,
        gate: "cost",
        exportOnly: true,
      },
      {
        key: "discount",
        label: "الخصم",
        kind: "money",
        total: true,
        gate: "cost",
        exportOnly: true,
      },
      {
        key: "freight",
        label: "النقل والشحن",
        kind: "money",
        total: true,
        gate: "cost",
        exportOnly: true,
      },
      {
        key: "total",
        label: "الإجمالي",
        kind: "money",
        total: true,
        gate: "cost",
      },
    ],
  },
  {
    key: "maintenance",
    title: "صيانة الورشة",
    description: "الأجهزة اللي اتستلمت في الفترة.",
    group: "service",
    filters: [
      { name: "technician", label: "الفني" },
      {
        name: "status",
        label: "الحالة",
        options: pick(workshopStatus).map((code) => ({
          value: code,
          label: jobStatusLabels[code],
        })),
      },
    ],
    rowLink: (row) =>
      id(row) ? `/workspace/maintenance/jobs/${id(row)}` : null,
    columns: [
      {
        key: "number",
        label: "الطلب",
        kind: "text",
        text: (row) => jobLabel(text(row.number)),
      },
      { key: "day", label: "الاستلام", kind: "day" },
      { key: "customer", label: "العميل", kind: "text" },
      { key: "phone", label: "الموبايل", kind: "text", exportOnly: true },
      { key: "device_type", label: "الجهاز", kind: "text", exportOnly: true },
      { key: "technician", label: "الفني", kind: "text", exportOnly: true },
      { key: "status", label: "الحالة", kind: "text", values: jobStatusLabels },
      {
        key: "invoiced",
        label: "الفواتير",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "balance",
        label: "الباقي على العميل",
        kind: "money",
        total: true,
      },
    ],
  },
  {
    key: "home_service",
    title: "الزيارات المنزلية",
    description: "الزيارات اللي ميعادها في الفترة.",
    group: "service",
    filters: [
      { name: "technician", label: "الفني" },
      {
        name: "status",
        label: "الحالة",
        options: pick(homeStatus).map((code) => ({
          value: code,
          label: jobStatusLabels[code],
        })),
      },
    ],
    rowLink: (row) =>
      id(row) ? `/workspace/maintenance/jobs/${id(row)}` : null,
    columns: [
      {
        key: "number",
        label: "الطلب",
        kind: "text",
        text: (row) => jobLabel(text(row.number)),
      },
      { key: "day", label: "الميعاد", kind: "day" },
      { key: "customer", label: "العميل", kind: "text" },
      { key: "phone", label: "الموبايل", kind: "text", exportOnly: true },
      { key: "address_text", label: "العنوان", kind: "text", exportOnly: true },
      { key: "technician", label: "الفني", kind: "text", exportOnly: true },
      { key: "status", label: "الحالة", kind: "text", values: jobStatusLabels },
      {
        key: "invoiced",
        label: "الفواتير",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "balance",
        label: "الباقي على العميل",
        kind: "money",
        total: true,
      },
    ],
  },
  {
    key: "parts_custody",
    title: "قطع مع الفنيين",
    description: "القطع اللي اتصرفت ولسه مع الفني أو ناقصة، دلوقتي.",
    group: "service",
    snapshot: true,
    filters: [{ name: "technician", label: "الفني" }],
    rowLink: (row) =>
      id(row, "job_id")
        ? `/workspace/maintenance/jobs/${id(row, "job_id")}?tab=parts`
        : null,
    columns: [
      { key: "technician", label: "الفني", kind: "text" },
      {
        key: "job_number",
        label: "الطلب",
        kind: "text",
        text: (row) => jobLabel(text(row.job_number)),
        exportOnly: true,
      },
      { key: "product", label: "القطعة", kind: "text" },
      { key: "issued", label: "اتصرف", kind: "quantity", exportOnly: true },
      { key: "consumed", label: "اتركب", kind: "quantity", exportOnly: true },
      { key: "returned", label: "رجع", kind: "quantity", exportOnly: true },
      {
        key: "with_technician",
        label: "مع الفني",
        kind: "quantity",
        total: true,
      },
      { key: "missing", label: "ناقص", kind: "quantity", total: true },
      {
        key: "value",
        label: "القيمة",
        kind: "money",
        total: true,
        gate: "cost",
        exportOnly: true,
      },
    ],
  },
  {
    key: "receivables",
    title: "فلوس على العملاء",
    description: "الباقي على فواتير الصيانة اللي اتعملت في الفترة.",
    group: "money",
    filters: [
      { name: "q", label: "اسم العميل أو الموبايل" },
      {
        name: "all_dates",
        label: "التاريخ",
        options: [
          { value: "", label: "فواتير الفترة بس" },
          { value: "true", label: "كل المديونيات لحد آخر يوم" },
        ],
      },
    ],
    rowLink: (row) =>
      id(row) ? `/workspace/maintenance/invoices/${id(row)}` : null,
    columns: [
      { key: "customer", label: "العميل", kind: "text" },
      { key: "phone", label: "الموبايل", kind: "text", exportOnly: true },
      { key: "created_at", label: "الفاتورة", kind: "time" },
      {
        key: "total",
        label: "الإجمالي",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "paid",
        label: "المدفوع",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      { key: "balance", label: "الباقي", kind: "money", total: true },
    ],
  },
  {
    key: "payables",
    title: "فلوس للموردين",
    description: "اللي علينا لكل مورد ورصيدنا عنده، دلوقتي.",
    group: "money",
    snapshot: true,
    filters: [],
    rowLink: (row) =>
      id(row) ? `/workspace/purchasing/suppliers/${id(row)}` : null,
    columns: [
      { key: "name", label: "المورد", kind: "text" },
      { key: "phone", label: "الموبايل", kind: "text", exportOnly: true },
      {
        key: "unpaid_invoices",
        label: "فواتير آجل",
        kind: "count",
        total: true,
      },
      { key: "payable", label: "علينا", kind: "money", total: true },
      { key: "credit", label: "لينا عنده", kind: "money", total: true },
    ],
  },
  {
    key: "supplier_statement",
    title: "كشف حساب مورد",
    description: "كل حركة على حساب المورد في الفترة.",
    group: "money",
    filters: [{ name: "supplier", label: "المورد" }],
    columns: [
      { key: "occurred_at", label: "الوقت", kind: "time" },
      {
        key: "kind",
        label: "الحركة",
        kind: "text",
        values: statementKindLabels,
      },
      { key: "note", label: "ملاحظة", kind: "text", exportOnly: true },
      { key: "payable_change", label: "علينا", kind: "money", total: true },
      {
        key: "credit_change",
        label: "لينا",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "money",
        label: "فلوس اتدفعت",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      { key: "payable_balance", label: "الرصيد", kind: "money" },
      {
        key: "credit_balance",
        label: "رصيدنا عنده",
        kind: "money",
        exportOnly: true,
      },
    ],
  },
  {
    key: "custody",
    title: "عهدة الفنيين",
    description: "الفلوس اللي دخلت وخرجت من عهدة الفنيين في الفترة.",
    group: "money",
    filters: [{ name: "technician", label: "الفني" }],
    columns: [
      { key: "occurred_at", label: "الوقت", kind: "time" },
      { key: "technician", label: "الفني", kind: "text" },
      { key: "kind", label: "الحركة", kind: "text", values: fundKindLabels },
      { key: "actor_name", label: "سجلها", kind: "text", exportOnly: true },
      { key: "note", label: "ملاحظة", kind: "text", exportOnly: true },
      { key: "amount", label: "المبلغ", kind: "money", total: true },
    ],
  },
  {
    key: "commissions",
    title: "العمولات",
    description: "العمولات المستحقة والمصروفة في الفترة.",
    group: "money",
    filters: [
      { name: "employee", label: "الموظف" },
      { name: "kind", label: "النوع", options: options(commissionKindLabels) },
    ],
    columns: [
      { key: "occurred_at", label: "الوقت", kind: "time" },
      { key: "employee_name", label: "الموظف", kind: "text" },
      {
        key: "kind",
        label: "النوع",
        kind: "text",
        values: commissionKindLabels,
      },
      {
        key: "source_type",
        label: "المصدر",
        kind: "text",
        values: commissionSourceLabels,
        exportOnly: true,
      },
      {
        key: "source_number",
        label: "رقم المصدر",
        kind: "count",
        exportOnly: true,
      },
      { key: "base_amount", label: "الأساس", kind: "money", exportOnly: true },
      {
        key: "rate_percent",
        label: "النسبة",
        kind: "percent",
        exportOnly: true,
      },
      { key: "amount", label: "المبلغ", kind: "money" },
    ],
  },
  {
    key: "employees",
    title: "الموظفين",
    description: "اللي عدّى على إيد كل موظف في الفترة، بدون ترتيب.",
    group: "money",
    filters: [{ name: "employee", label: "الموظف" }],
    columns: [
      { key: "display_name", label: "الموظف", kind: "text" },
      {
        key: "role",
        label: "الدور",
        kind: "text",
        values: roleLabels,
        exportOnly: true,
      },
      { key: "sales_total", label: "مبيعات", kind: "money", total: true },
      {
        key: "repair_invoices_total",
        label: "فواتير صيانة",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      { key: "collected", label: "تحصيل صيانة", kind: "money", total: true },
      {
        key: "refunds",
        label: "مرتجعات",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "expenses_recorded",
        label: "مصروفات سجلها",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "commission_earned",
        label: "عمولة مستحقة",
        kind: "money",
        total: true,
      },
      {
        key: "commission_paid",
        label: "عمولة اتصرفت",
        kind: "money",
        total: true,
        exportOnly: true,
      },
      {
        key: "custody_now",
        label: "عهدة دلوقتي",
        kind: "money",
        total: true,
        exportOnly: true,
      },
    ],
  },
];

export const reports: ReadonlyMap<ReportKey, ReportDefinition> = new Map(
  definitions.map((definition) => [definition.key, definition]),
);

export const reportKeys = definitions.map((definition) => definition.key);

export function reportDefinition(key: string) {
  return reports.get(key as ReportKey) ?? null;
}

export const reportGroups: ReportGroup[] = [
  "sales",
  "stock",
  "service",
  "money",
];

/** The permission each report needs, besides any cost or profit one. */
export function reportPermission(key: ReportKey) {
  return `reports.${key}`;
}

export type ReportAccess = { costs: boolean; profits: boolean };

/** Whether an employee with `permissions` may open the report at all. */
export function canOpenReport(
  definition: ReportDefinition,
  permissions: ReadonlySet<string>,
) {
  if (!permissions.has(reportPermission(definition.key))) return false;
  if (definition.needs === "cost") return permissions.has("finance.read_costs");
  if (definition.needs === "profit")
    return permissions.has("finance.read_profits");
  return true;
}

export function accessFrom(permissions: ReadonlySet<string>): ReportAccess {
  return {
    costs: permissions.has("finance.read_costs"),
    profits: permissions.has("finance.read_profits"),
  };
}
