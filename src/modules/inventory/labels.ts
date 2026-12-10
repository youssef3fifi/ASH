import type { StatusTone } from "@/components/ui/status-message";

/** Arabic text for the status codes the inventory actions redirect with. */
export const inventoryMessages: Record<
  string,
  { text: string; tone: StatusTone }
> = {
  saved: { text: "تم الحفظ.", tone: "success" },
  posted: { text: "تم تسجيل الحركة في المخزون.", tone: "success" },
  imported: { text: "تم استيراد رصيد أول المدة.", tone: "success" },
  approved: { text: "تم اعتماد الجرد وتسوية الفروق.", tone: "success" },
  cancelled: { text: "تم إلغاء الجرد.", tone: "info" },
  invalid: { text: "راجع البيانات وحاول مرة ثانية.", tone: "error" },
  failed: { text: "تعذر الحفظ. حاول مرة ثانية.", tone: "error" },
  forbidden: { text: "مش عندك صلاحية للعملية دي.", tone: "error" },
  not_found: { text: "الصنف أو السجل مش موجود.", tone: "error" },
  duplicate_name: { text: "الاسم ده موجود قبل كده.", tone: "error" },
  duplicate_sku: { text: "كود الصنف ده مستخدم لصنف تاني.", tone: "error" },
  category_cycle: { text: "مينفعش التصنيف يبقى تحت نفسه.", tone: "error" },
  serialized_fractional_unit: {
    text: "الأصناف بالسيريال لازم وحدتها الأساسية تكون بالعدد (قطعة مثلاً).",
    tone: "error",
  },
  locked_by_stock: {
    text: "مينفعش تغيير الوحدة الأساسية أو تتبع السيريال بعد ما الصنف دخل المخزون.",
    tone: "error",
  },
  invalid_unit: { text: "الوحدة أو معامل التحويل غير صحيح.", tone: "error" },
  barcode_conflict: {
    text: "الباركود ده مستخدم لصنف تاني. وقف القديم الأول لو عايز تنقله.",
    tone: "error",
  },
  invalid_quantity: {
    text: "الكمية لازم تكون أكبر من صفر وبحد أقصى رقمين عشريين.",
    tone: "error",
  },
  fractional_serialized: {
    text: "الأصناف بالسيريال بتتعد بالقطعة الكاملة بس.",
    tone: "error",
  },
  serials_required: {
    text: "اكتب سيريال لكل قطعة، بعدد الكمية بالظبط.",
    tone: "error",
  },
  duplicate_serial: { text: "في سيريال مكرر في القائمة.", tone: "error" },
  serial_exists: { text: "السيريال ده متسجل قبل كده للصنف.", tone: "error" },
  invalid_cost: { text: "التكلفة غير صحيحة.", tone: "error" },
  insufficient_stock: {
    text: "الكمية المتاحة مش كفاية. المخزون مينفعش ينزل تحت الصفر.",
    tone: "error",
  },
  insufficient_damaged: {
    text: "الكمية التالفة أقل من المطلوب.",
    tone: "error",
  },
  invalid_reason: {
    text: "اختار سبب مناسب لاتجاه التسوية، واكتب ملاحظة لو السبب «أخرى».",
    tone: "error",
  },
  note_required: { text: "اكتب ملاحظة توضح السبب.", tone: "error" },
  idempotency_mismatch: {
    text: "النموذج ده اتبعت قبل كده ببيانات مختلفة. افتح الصفحة من جديد.",
    tone: "error",
  },
  count_overlap: {
    text: "في صنف من دول داخل جرد تاني مفتوح. اقفله الأول.",
    tone: "error",
  },
  count_closed: { text: "الجرد ده مقفول.", tone: "error" },
  count_needs_recount: {
    text: "الرصيد اتغير بعد العد بشكل يمنع التسوية. أعد عد الصنف.",
    tone: "error",
  },
  serialized_count_difference: {
    text: "فرق الجرد في صنف بالسيريال لازم يتسوى بتسوية يدوية بالسيريال.",
    tone: "error",
  },
  "import-empty": { text: "الملف فاضي أو مش مقروء.", tone: "error" },
  "import-format": {
    text: "نوع الملف لازم يكون Excel (.xlsx) أو CSV.",
    tone: "error",
  },
  "import-large": { text: "الملف أكبر من المسموح (٢٠٠٠ صف).", tone: "error" },
};

export function inventoryMessage(status: string | undefined) {
  if (!status) return undefined;
  if (Object.hasOwn(inventoryMessages, status))
    return inventoryMessages[status];
  return undefined;
}

export const movementKindLabels: Record<string, string> = {
  opening: "رصيد أول المدة",
  purchase: "شراء",
  purchase_return: "مرتجع مشتريات",
  purchase_replacement: "بديل من المورد",
  purchase_correction: "تصحيح فاتورة شراء",
  claim_rejected: "رجوع ضمان مرفوض",
  sale: "بيع",
  sale_return: "مرتجع مبيعات",
  sale_reversal: "تعديل أو إلغاء فاتورة بيع",
  warranty_return: "رجوع قطعة ضمان",
  warranty_replacement: "بديل ضمان للعميل",
  adjustment: "تسوية يدوية",
  damage: "تحويل لتالف",
  damage_restore: "إرجاع من التالف",
  write_off: "إعدام تالف",
  count: "تسوية جرد",
  custody_issue: "صرف لفني",
  custody_return: "رجوع من فني",
};

export const adjustmentReasonLabels: Record<string, string> = {
  found: "لقيناه / زيادة",
  lost: "مفقود",
  correction: "تصحيح خطأ",
  internal_use: "استخدام داخلي",
  other: "أخرى",
};

export const lotSourceLabels: Record<string, string> = {
  opening: "أول المدة",
  purchase: "شراء",
  adjustment: "تسوية",
  count: "جرد",
  return: "مرتجع",
};

export const barcodeKindLabels: Record<string, string> = {
  primary: "أساسي",
  manufacturer: "باركود المصنع",
  internal: "باركود داخلي",
  alias: "بديل",
};

const quantityFormat = new Intl.NumberFormat("ar-EG", {
  maximumFractionDigits: 2,
});
const moneyFormat = new Intl.NumberFormat("ar-EG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatQuantity(value: number | string | null | undefined) {
  return quantityFormat.format(Number(value ?? 0));
}

export function formatMoney(value: number | string | null | undefined) {
  return `${moneyFormat.format(Number(value ?? 0))} ج.م`;
}
