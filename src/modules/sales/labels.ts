import type { BadgeTone } from "@/components/ui/badge";
import type { StatusTone } from "@/components/ui/status-message";
import { inventoryMessages } from "@/modules/inventory/labels";
import type { PaymentMethod } from "./cart";

/** Arabic text for the status codes the sales and shift actions return. */
export const salesMessages: Record<string, { text: string; tone: StatusTone }> =
  {
    ...inventoryMessages,
    not_found: { text: "السجل مش موجود.", tone: "error" },
    shift_opened: {
      text: "الوردية اتفتحت. تقدر تبيع دلوقتي.",
      tone: "success",
    },
    shift_opened_difference: {
      text: "الوردية اتفتحت. العد مختلف عن المتوقع، واتسجل للمدير يراجعه.",
      tone: "info",
    },
    shift_closed: { text: "الوردية اتقفلت.", tone: "success" },
    shift_already_open: { text: "عندك وردية مفتوحة بالفعل.", tone: "info" },
    no_open_shift: {
      text: "مفيش وردية مفتوحة. افتح وردية الأول.",
      tone: "error",
    },
    invalid_amount: {
      text: "اكتب المبلغ بالجنيه، صفر أو أكتر، وبحد أقصى رقمين بعد العلامة.",
      tone: "error",
    },
    cancelled_ok: {
      text: "تم إلغاء الفاتورة ورجع المخزون والفلوس.",
      tone: "success",
    },
    revised: {
      text: "تم تعديل الفاتورة وحفظ النسخة القديمة.",
      tone: "success",
    },
    reason_required: { text: "اكتب سبب الإلغاء.", tone: "error" },
    invoice_cancelled: { text: "الفاتورة دي ملغية.", tone: "error" },
    invoice_locked: {
      text: "الفاتورة دي من وردية قديمة. كلم المدير لو محتاجة تعديل.",
      tone: "error",
    },
    lines_required: { text: "ضيف صنف واحد على الأقل.", tone: "error" },
    price_list_required: { text: "اختار قائمة الأسعار.", tone: "error" },
    price_required: {
      text: "الصنف ده ملوش سعر في القائمة دي. اكتب السعر بنفسك.",
      tone: "error",
    },
    product_inactive: { text: "الصنف ده موقوف ومينفعش يتباع.", tone: "error" },
    discount_exceeds_amount: {
      text: "الخصم أكبر من قيمة البند أو الفاتورة.",
      tone: "error",
    },
    below_minimum: {
      text: "السعر أقل من أقل سعر مسموح. محتاج موافقة المدير.",
      tone: "error",
    },
    not_fully_paid: {
      text: "المدفوع أقل من الإجمالي. البيع لازم يتدفع كله.",
      tone: "error",
    },
    overpaid: {
      text: "الفيزا والتحويلات مينفعش تزيد عن الإجمالي. الباقي بيتحسب من الكاش بس.",
      tone: "error",
    },
    invalid_payment: { text: "راجع طرق الدفع.", tone: "error" },
    customer_not_found: { text: "العميل مش موجود.", tone: "error" },
    invalid_phone: {
      text: "رقم الموبايل غير صحيح. اكتبه أرقام بس (من ٦ لـ ١٥ رقم).",
      tone: "error",
    },
    approval_locked: {
      text: "اتكتب كود غلط كذا مرة. استنى ربع ساعة وحاول تاني.",
      tone: "error",
    },
    approval_code_missing: {
      text: "المدير لسه محددش كود الموافقة من الإعدادات.",
      tone: "error",
    },
    approval_wrong: { text: "كود المدير غلط.", tone: "error" },
    invalid_code: { text: "الكود لازم يكون من ٤ لـ ٨ أرقام.", tone: "error" },
    code_saved: { text: "تم حفظ كود الموافقة.", tone: "success" },
    settings_saved: { text: "تم حفظ الإعدادات.", tone: "success" },
    reviewed: { text: "تمت مراجعة الفرق.", tone: "success" },
    already_reviewed: { text: "الفرق ده اتراجع قبل كده.", tone: "info" },
    offline: {
      text: "الاتصال اتقطع. اضغط تأكيد تاني، ومش هيتسجل البيع مرتين.",
      tone: "error",
    },
  };

export function salesMessage(status: string | undefined) {
  if (!status || !Object.hasOwn(salesMessages, status)) return undefined;
  return salesMessages[status];
}

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  cash: "كاش",
  card: "فيزا",
  instapay: "إنستاباي",
  wallet: "محفظة",
  bank_transfer: "تحويل بنكي",
};

/** Where money physically is. */
export const accountLabels: Record<string, string> = {
  cash: "درج الكاشير",
  bank_transfer: "البنك",
  instapay: "إنستاباي",
  wallet: "المحفظة",
  custody: "كاش مع الفنيين",
};

export const fundKindLabels: Record<string, string> = {
  supplier_payment: "دفع لمورد",
  supplier_refund: "استرداد من مورد",
  owner_deposit: "إيداع من المالك",
  sale_payment: "بيع",
  sale_reversal: "تعديل أو إلغاء فاتورة",
  cash_count_adjustment: "تسوية عد الدرج",
  repair_deposit: "عربون صيانة",
  repair_payment: "دفعة صيانة",
  repair_refund: "رد عربون صيانة",
  custody_handover: "تسليم فلوس من فني",
  expense: "مصروف",
  owner_withdrawal: "سحب صاحب المحل",
  sale_refund: "مرتجع بيع",
  warranty_refund: "رد فلوس ضمان",
  commission_payment: "صرف عمولة",
};

export const invoiceStatus: Record<string, { label: string; tone: BadgeTone }> =
  {
    final: { label: "مدفوعة", tone: "success" },
    cancelled: { label: "ملغية", tone: "danger" },
  };

export const discrepancyStatus: Record<
  string,
  { label: string; tone: BadgeTone }
> = {
  pending: { label: "مستني مراجعة", tone: "accent" },
  settled: { label: "اتسوّى", tone: "success" },
  dismissed: { label: "اتقفل بدون تسوية", tone: "neutral" },
};

export const stageLabels: Record<string, string> = {
  opening: "عند فتح الوردية",
  closing: "عند قفل الوردية",
};

const numberFormat = new Intl.NumberFormat("ar-EG", { useGrouping: false });

/** «فاتورة ١٢». */
export function invoiceLabel(number: number | string) {
  return `فاتورة ${numberFormat.format(Number(number))}`;
}

export function shiftLabel(number: number | string) {
  return `وردية ${numberFormat.format(Number(number))}`;
}
