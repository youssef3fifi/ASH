import type { BadgeTone } from "@/components/ui/badge";
import type { StatusTone } from "@/components/ui/status-message";
import { salesMessages } from "@/modules/sales/labels";

/** Arabic text for the Phase 7 status codes: custody, expenses, returns, commissions. */
export const moneyMessages: Record<string, { text: string; tone: StatusTone }> =
  {
    ...salesMessages,
    handover_started: {
      text: "اتبعت للكاشير. الفلوس لسه معاك لحد ما يأكد إنه استلمها.",
      tone: "success",
    },
    handover_confirmed: {
      text: "تم الاستلام ودخلت الفلوس الدرج.",
      tone: "success",
    },
    handover_cancelled: { text: "اتلغى التسليم.", tone: "info" },
    handover_pending: {
      text: "عندك تسليم مستني الكاشير. استنى يأكده أو الغيه الأول.",
      tone: "error",
    },
    handover_closed: { text: "التسليم ده اتقفل قبل كده.", tone: "info" },
    exceeds_custody: {
      text: "المبلغ أكبر من الكاش اللي معاك.",
      tone: "error",
    },
    exceeds_declared: {
      text: "المستلم مينفعش يزيد عن المبلغ اللي الفني كتبه.",
      tone: "error",
    },
    expense_saved: { text: "تم تسجيل المصروف.", tone: "success" },
    description_required: { text: "اكتب المصروف على إيه.", tone: "error" },
    future_date: { text: "التاريخ مينفعش يكون بعد النهارده.", tone: "error" },
    owner_saved: { text: "تم تسجيل الحركة.", tone: "success" },
    return_saved: {
      text: "تم المرتجع ورجعت الفلوس للعميل.",
      tone: "success",
    },
    warranty_saved: { text: "تم تسجيل الضمان.", tone: "success" },
    return_exceeds_sold: {
      text: "الكمية أكبر من اللي فاضل في الفاتورة.",
      tone: "error",
    },
    return_window_closed: {
      text: "عدّى ١٤ يوم على الفاتورة. المرتجع محتاج المدير.",
      tone: "error",
    },
    invoice_has_returns: {
      text: "الفاتورة دي عليها مرتجع أو ضمان، فمينفعش تتعدل أو تتلغي.",
      tone: "error",
    },
    nothing_selected: { text: "اكتب كمية لصنف واحد على الأقل.", tone: "error" },
    fault_required: { text: "اكتب العطل.", tone: "error" },
    no_warranty: { text: "الصنف ده ملوش ضمان.", tone: "error" },
    warranty_expired: { text: "الضمان خلص.", tone: "error" },
    serials_required: {
      text: "اكتب السيريال بعدد القطع.",
      tone: "error",
    },
    serial_not_sold: {
      text: "السيريال ده مش من الفاتورة دي.",
      tone: "error",
    },
    invalid_quantity: { text: "راجع الكمية.", tone: "error" },
    plan_saved: { text: "تم حفظ نظام المرتب.", tone: "success" },
    invalid_percent: {
      text: "النسبة لازم تكون من صفر لـ ١٠٠.",
      tone: "error",
    },
    commission_paid: { text: "تم صرف العمولة.", tone: "success" },
    exceeds_owed: {
      text: "المبلغ أكبر من العمولة المستحقة.",
      tone: "error",
    },
    split_saved: { text: "تم حفظ تقسيم العمولة.", tone: "success" },
    invalid_split: {
      text: "مجموع النسب لازم يكون ١٠٠٪ بالظبط.",
      tone: "error",
    },
    invalid_technician: { text: "اختار فني.", tone: "error" },
    warranty_days_saved: { text: "تم حفظ أيام الضمان.", tone: "success" },
    invalid_days: {
      text: "الأيام لازم تكون رقم صحيح من صفر لـ ٣٦٥٠.",
      tone: "error",
    },
  };

export function moneyMessage(status: string | undefined) {
  if (!status || !Object.hasOwn(moneyMessages, status)) return undefined;
  return moneyMessages[status];
}

export const handoverStatus: Record<
  string,
  { label: string; tone: BadgeTone }
> = {
  pending: { label: "مستني الكاشير", tone: "accent" },
  confirmed: { label: "اتسلم", tone: "success" },
  cancelled: { label: "اتلغى", tone: "neutral" },
};

export const payTypeLabels: Record<string, string> = {
  salary: "مرتب بس",
  commission: "عمولة بس",
  salary_commission: "مرتب وعمولة",
};

export const conditionLabels: Record<string, string> = {
  good: "سليم يرجع للرف",
  damaged: "تالف",
};

export const warrantyOutcomeLabels: Record<string, string> = {
  replaced: "اتبدّل بقطعة جديدة",
  refunded: "مفيش بديل، رجعت الفلوس",
};

const numberFormat = new Intl.NumberFormat("ar-EG", { useGrouping: false });

export function returnLabel(number: number | string) {
  return `مرتجع ${numberFormat.format(Number(number))}`;
}

export function warrantyLabel(number: number | string) {
  return `ضمان ${numberFormat.format(Number(number))}`;
}

export function handoverLabel(number: number | string) {
  return `تسليم ${numberFormat.format(Number(number))}`;
}
