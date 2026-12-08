import type { StatusTone } from "@/components/ui/status-message";
import type { BadgeTone } from "@/components/ui/badge";
import { inventoryMessages } from "@/modules/inventory/labels";

/** Arabic text for the status codes the purchasing actions return. */
export const purchasingMessages: Record<
  string,
  { text: string; tone: StatusTone }
> = {
  ...inventoryMessages,
  saved: { text: "تم الحفظ.", tone: "success" },
  confirmed: {
    text: "تم تسجيل فاتورة الشراء ودخلت البضاعة المخزون.",
    tone: "success",
  },
  paid: { text: "تم تسجيل الدفع والفاتورة بقت مدفوعة.", tone: "success" },
  returned: { text: "تم تسجيل المرتجع.", tone: "success" },
  resolved: { text: "تم قفل مطالبة الضمان.", tone: "success" },
  corrected: {
    text: "تم تصحيح الفاتورة وحفظ النسخة القديمة.",
    tone: "success",
  },
  uploaded: { text: "تم رفع المرفق.", tone: "success" },
  order_saved: { text: "تم حفظ أمر الشراء.", tone: "success" },
  order_closed_ok: { text: "تم قفل أمر الشراء.", tone: "info" },
  opening_saved: { text: "تم تسجيل الرصيد الافتتاحي للمورد.", tone: "success" },
  not_found: { text: "السجل مش موجود.", tone: "error" },
  invalid_phone: {
    text: "رقم الموبايل غير صحيح. اكتبه أرقام بس (من ٦ لـ ١٥ رقم).",
    tone: "error",
  },
  invalid_amount: { text: "المبلغ غير صحيح.", tone: "error" },
  invalid_date: {
    text: "تاريخ الفاتورة لازم يكون النهارده أو قبل كده (في حدود سنة).",
    tone: "error",
  },
  supplier_not_found: { text: "المورد مش موجود.", tone: "error" },
  supplier_required: {
    text: "العملية دي محتاجة مورد مسجل.",
    tone: "error",
  },
  creditor_required: {
    text: "الفاتورة غير المدفوعة لازم يكون ليها مورد بالاسم ورقم الموبايل.",
    tone: "error",
  },
  creditor_phone_required: {
    text: "لازم رقم موبايل المورد عشان نعرف مين الدائن.",
    tone: "error",
  },
  lines_required: { text: "ضيف صنف واحد على الأقل.", tone: "error" },
  duplicate_line: { text: "في سطر متكرر لنفس الصنف.", tone: "error" },
  discount_exceeds_amount: {
    text: "الخصم أكبر من قيمة البضاعة.",
    tone: "error",
  },
  order_closed: { text: "أمر الشراء ده مقفول.", tone: "error" },
  order_has_receipts: {
    text: "مينفعش إلغاء أمر استلمت منه بضاعة. اقفله بدل الإلغاء.",
    tone: "error",
  },
  order_supplier_mismatch: {
    text: "الفاتورة لازم تكون لنفس مورد أمر الشراء.",
    tone: "error",
  },
  order_line_mismatch: {
    text: "سطر أمر الشراء مش مطابق للصنف.",
    tone: "error",
  },
  order_exceeded: {
    text: "الكمية أكبر من الباقي في أمر الشراء. سجل الزيادة في سطر منفصل من غير ربط بالأمر.",
    tone: "error",
  },
  payment_method_required: { text: "اختار طريقة الدفع.", tone: "error" },
  cash_source_required: {
    text: "الدفع كاش: اختار من درج المحل ولا من جيب المالك.",
    tone: "error",
  },
  credit_exceeds_total: {
    text: "الرصيد المستخدم أكبر من قيمة الفاتورة.",
    tone: "error",
  },
  insufficient_credit: {
    text: "رصيد المورد الدائن أقل من المبلغ ده.",
    tone: "error",
  },
  already_paid: { text: "الفاتورة دي مدفوعة بالفعل.", tone: "error" },
  invoice_paid: {
    text: "مينفعش تغيير مبالغ فاتورة مدفوعة. استخدم المرتجع بدل كده.",
    tone: "error",
  },
  invoice_has_returns: {
    text: "مينفعش تغيير مبالغ فاتورة عليها مرتجع.",
    tone: "error",
  },
  stock_already_used: {
    text: "جزء من بضاعة الفاتورة اتباع أو اتسوى أو اتحول تالف، فمينفعش تغيير الكميات أو التكلفة.",
    tone: "error",
  },
  serialized_correction: {
    text: "كمية الأصناف بالسيريال مبتتصححش. اعمل مرتجع بدلها.",
    tone: "error",
  },
  no_changes: { text: "مفيش تغيير عشان يتحفظ.", tone: "info" },
  refund_unpaid: {
    text: "الفاتورة لسه مش مدفوعة، فالمرتجع يبقى رصيد للمورد مش فلوس راجعة.",
    tone: "error",
  },
  insufficient_returnable: {
    text: "الكمية المتبقية من الفاتورة دي في المخزون أقل من المطلوب.",
    tone: "error",
  },
  claim_closed: { text: "مطالبة الضمان دي مقفولة.", tone: "error" },
  invalid_file: {
    text: "المرفق لازم يكون صورة (JPG/PNG/WEBP) أو PDF وأقل من ١٠ ميجا.",
    tone: "error",
  },
  upload_failed: { text: "تعذر رفع الملف. حاول تاني.", tone: "error" },
};

export function purchasingMessage(status: string | undefined) {
  if (!status) return undefined;
  return Object.hasOwn(purchasingMessages, status)
    ? purchasingMessages[status]
    : undefined;
}

export const paymentMethodLabels: Record<string, string> = {
  cash: "كاش",
  bank_transfer: "تحويل بنكي",
  instapay: "إنستاباي",
  wallet: "محفظة إلكترونية",
};

export const cashSourceLabels: Record<string, string> = {
  drawer: "من درج المحل",
  owner: "من جيب المالك",
};

export const invoiceStatus: Record<string, { label: string; tone: BadgeTone }> =
  {
    paid: { label: "مدفوعة", tone: "success" },
    unpaid: { label: "آجل (غير مدفوعة)", tone: "accent" },
  };

export const orderStatus: Record<string, { label: string; tone: BadgeTone }> = {
  open: { label: "مفتوح", tone: "info" },
  received: { label: "اتستلم بالكامل", tone: "success" },
  closed: { label: "مقفول", tone: "neutral" },
  cancelled: { label: "ملغي", tone: "danger" },
};

export const returnStatus: Record<string, { label: string; tone: BadgeTone }> =
  {
    settled: { label: "تمت التسوية", tone: "success" },
    claim_open: { label: "ضمان مفتوح", tone: "accent" },
    claim_replaced: { label: "ضمان: اتبدل", tone: "success" },
    claim_refunded: { label: "ضمان: رجع فلوس", tone: "success" },
    claim_credited: { label: "ضمان: رصيد للمورد", tone: "success" },
    claim_rejected: { label: "ضمان: مرفوض", tone: "danger" },
  };

export const settlementLabels: Record<string, string> = {
  refund: "يرجع فلوس",
  credit: "رصيد عند المورد",
  replacement: "يبدل البضاعة",
  claim: "مطالبة ضمان (القرار بعدين)",
};

export const ledgerKindLabels: Record<string, string> = {
  opening_payable: "مديونية افتتاحية",
  opening_credit: "رصيد دائن افتتاحي",
  purchase: "فاتورة شراء",
  payment: "دفع فاتورة",
  return_credit: "مرتجع لرصيد",
  return_refund: "مرتجع بفلوس",
  return_replacement: "مرتجع ببديل",
  claim_opened: "مطالبة ضمان",
  claim_rejected: "ضمان مرفوض",
  correction: "تصحيح فاتورة",
};
