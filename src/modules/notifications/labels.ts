import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { jobLabel, jobStatus } from "@/modules/maintenance/labels";
import { stageLabels } from "@/modules/sales/labels";

// The Arabic line for each in-app notification, built from its kind and the
// few details the database saved with it.

export type NotificationKind =
  | "low_stock"
  | "cost_increase"
  | "count_difference"
  | "cash_discrepancy"
  | "missing_part"
  | "custody_review"
  | "new_complaint"
  | "repair_ready"
  | "visit_completed"
  | "product_available"
  | "assignment_rejected"
  | "part_requested"
  | "job_assigned"
  | "assignment_removed"
  | "visit_rescheduled"
  | "part_issued"
  | "handover_confirmed"
  | "handover_declined";

export type NotificationDetail = Record<string, unknown>;

const plain = new Intl.NumberFormat("ar-EG", { useGrouping: false });
const percent = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 1 });
const day = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

function str(detail: NotificationDetail, key: string) {
  const value = detail[key];
  return value === null || value === undefined ? "" : String(value);
}

function number(detail: NotificationDetail, key: string) {
  return plain.format(Number(detail[key] ?? 0));
}

function job(detail: NotificationDetail) {
  const parts = [
    detail.job !== undefined && detail.job !== null
      ? jobLabel(String(detail.job))
      : "",
    str(detail, "device"),
    str(detail, "customer") ? `لـ ${str(detail, "customer")}` : "",
  ].filter(Boolean);
  return parts.join(" ");
}

function visitDay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match
    ? day.format(
        new Date(
          Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
        ),
      )
    : value;
}

export const notificationTitles: Record<NotificationKind, string> = {
  low_stock: "صنف قرب يخلص",
  cost_increase: "سعر شراء زاد",
  count_difference: "فرق في الجرد",
  cash_discrepancy: "فرق في عد الدرج",
  missing_part: "قطعة ناقصة مع فني",
  custody_review: "تسليم فلوس ناقص",
  new_complaint: "شكوى جديدة",
  repair_ready: "جهاز جاهز",
  visit_completed: "زيارة خلصت",
  product_available: "صنف وصل لعميل مستنيه",
  assignment_rejected: "فني رفض شغلانة",
  part_requested: "طلب قطعة غيار",
  job_assigned: "شغلانة جديدة ليك",
  assignment_removed: "اتشالت منك شغلانة",
  visit_rescheduled: "ميعاد زيارة اتغير",
  part_issued: "القطعة اتصرفت",
  handover_confirmed: "الكاشير استلم الفلوس",
  handover_declined: "تسليم الفلوس اتلغى",
};

export function notificationTitle(kind: string) {
  return notificationTitles[kind as NotificationKind] ?? "تنبيه";
}

/** One short Arabic sentence with the details that matter. */
export function notificationText(kind: string, detail: NotificationDetail) {
  switch (kind as NotificationKind) {
    case "low_stock":
      return `${str(detail, "product")}: الباقي ${formatQuantity(Number(detail.available ?? 0))} والحد الأدنى ${formatQuantity(Number(detail.threshold ?? 0))}.`;
    case "cost_increase":
      return `${str(detail, "product")}: من ${formatMoney(Number(detail.previous ?? 0))} لـ ${formatMoney(Number(detail.cost ?? 0))} (زيادة ${percent.format(Number(detail.percent ?? 0))}٪) في فاتورة شراء ${number(detail, "invoice")}.`;
    case "count_difference":
      return "في صنف عدده على الرف مختلف عن السيستم. راجع الجرد.";
    case "cash_discrepancy": {
      const difference = Number(detail.difference ?? 0);
      return `${stageLabels[str(detail, "stage")] ?? ""} وردية ${number(detail, "shift")} (${str(detail, "cashier")}): ${difference < 0 ? "عجز" : "زيادة"} ${formatMoney(Math.abs(difference))}.`;
    }
    case "missing_part":
      return `${str(detail, "product")} × ${formatQuantity(Number(detail.quantity ?? 0))} ناقصة مع ${str(detail, "technician")} — ${job(detail)}.`;
    case "custody_review":
      return `${str(detail, "technician")} قال ${formatMoney(Number(detail.declared ?? 0))} واتستلم ${formatMoney(Number(detail.received ?? 0))}.`;
    case "new_complaint":
      return `شكوى ${number(detail, "number")} من ${str(detail, "customer")}.`;
    case "repair_ready":
      return `${job(detail)}: ${jobStatus[str(detail, "status")]?.label ?? ""}. كلم العميل يستلم.`;
    case "visit_completed":
      return `${job(detail)}. اعمل الفاتورة لو لسه.`;
    case "product_available":
      return `${str(detail, "product")} وصل. كلم ${str(detail, "customer")} ${str(detail, "phone")}.`;
    case "assignment_rejected":
      return `${str(detail, "technician")} رفض ${job(detail)}${str(detail, "reason") ? `: ${str(detail, "reason")}` : ""}.`;
    case "part_requested":
      return `${str(detail, "technician")} طالب ${str(detail, "product")} × ${formatQuantity(Number(detail.quantity ?? 0))} لـ ${job(detail)}.`;
    case "job_assigned":
      return `${job(detail)}${detail.kind === "home" ? " (زيارة منزلية)" : ""}.`;
    case "assignment_removed":
      return `${job(detail)}${str(detail, "reason") ? `: ${str(detail, "reason")}` : ""}.`;
    case "visit_rescheduled":
      return `${job(detail)}: الميعاد الجديد ${visitDay(str(detail, "date"))}.`;
    case "part_issued":
      return `${str(detail, "product")} × ${formatQuantity(Number(detail.quantity ?? 0))} لـ ${job(detail)}. استلمها من المخزن.`;
    case "handover_confirmed":
      return `تسليم ${number(detail, "number")}: استلم ${formatMoney(Number(detail.received ?? 0))} من ${formatMoney(Number(detail.declared ?? 0))}.`;
    case "handover_declined":
      return `تسليم ${number(detail, "number")} بـ ${formatMoney(Number(detail.declared ?? 0))} اتلغى${str(detail, "note") ? `: ${str(detail, "note")}` : ""}.`;
    default:
      return "";
  }
}

export const notificationMessages = {
  read_all: { text: "كل التنبيهات اتعلّمت مقروءة.", tone: "success" },
  cost_alert_saved: { text: "نسبة تنبيه زيادة السعر اتحفظت.", tone: "success" },
  invalid_percent: {
    text: "النسبة لازم تكون رقم من ٠ لـ ١٠٠٠ (بحد أقصى رقمين بعد العلامة).",
    tone: "error",
  },
  not_found: { text: "التنبيه ده مش موجود.", tone: "error" },
  forbidden: { text: "مش مسموح لك بده.", tone: "error" },
  failed: { text: "حصلت مشكلة. جرّب تاني.", tone: "error" },
} as const;

export function notificationMessage(code: string | undefined) {
  if (!code) return undefined;
  return (
    notificationMessages[code as keyof typeof notificationMessages] ??
    notificationMessages.failed
  );
}
