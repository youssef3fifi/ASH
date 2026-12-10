import type { BadgeTone } from "@/components/ui/badge";
import type { StatusTone } from "@/components/ui/status-message";
import { salesMessages } from "@/modules/sales/labels";

/** Arabic text for every code the customer and repair commands return. */
export const maintenanceMessages: Record<
  string,
  { text: string; tone: StatusTone }
> = {
  ...salesMessages,
  not_found: { text: "السجل مش موجود.", tone: "error" },
  customer_saved: { text: "تم حفظ العميل.", tone: "success" },
  duplicate_phone: {
    text: "الرقم ده متسجل لعميل تاني. اتأكد إنه مش نفس الشخص قبل ما تحفظ.",
    tone: "info",
  },
  address_saved: { text: "تم حفظ العنوان.", tone: "success" },
  address_archived: { text: "تم حذف العنوان من القائمة.", tone: "info" },
  invalid_address: { text: "العنوان مش تابع للعميل ده.", tone: "error" },
  address_required: { text: "اكتب عنوان الزيارة.", tone: "error" },
  appointment_required: {
    text: "اختار يوم الزيارة ومن الساعة كام لحد كام.",
    tone: "error",
  },
  invalid_window: {
    text: "وقت النهاية لازم يكون بعد وقت البداية.",
    tone: "error",
  },
  complaint_saved: { text: "تم تسجيل الشكوى.", tone: "success" },
  complaint_updated: { text: "تم تحديث الشكوى.", tone: "success" },
  request_saved: { text: "تم تسجيل طلب الصنف.", tone: "success" },
  request_closed: { text: "تم قفل الطلب.", tone: "success" },
  job_created: { text: "تم تسجيل طلب الصيانة.", tone: "success" },
  job_saved: { text: "تم الحفظ.", tone: "success" },
  status_saved: { text: "تم تغيير الحالة.", tone: "success" },
  rescheduled: { text: "تم تغيير ميعاد الزيارة.", tone: "success" },
  transferred: {
    text: "تم تحويل الجهاز للورشة. ده طلب الورشة الجديد.",
    tone: "success",
  },
  assigned: { text: "تم تعيين الفني.", tone: "success" },
  unassigned: { text: "تم شيل الفني من الطلب.", tone: "info" },
  rejected_ok: { text: "تم رفض المهمة وبلغنا الكاشير.", tone: "info" },
  price_saved: { text: "تم حفظ السعر.", tone: "success" },
  part_requested: { text: "تم طلب القطعة.", tone: "success" },
  part_issued: {
    text: "تم صرف القطعة للفني واتخصمت من المخزون.",
    tone: "success",
  },
  part_rejected: { text: "تم رفض طلب القطعة.", tone: "info" },
  usage_saved: { text: "تم تسجيل استخدام القطع.", tone: "success" },
  return_confirmed: {
    text: "تم استلام المرتجع ورجع المخزون.",
    tone: "success",
  },
  missing_settled_ok: { text: "تم تسوية القطعة الناقصة.", tone: "success" },
  deposit_saved: { text: "تم تسجيل العربون.", tone: "success" },
  payment_saved: { text: "تم تحصيل المبلغ.", tone: "success" },
  refund_saved: { text: "تم رد المبلغ للعميل.", tone: "success" },
  invoiced: { text: "تم عمل الفاتورة.", tone: "success" },
  delivered: { text: "تم تسليم الجهاز.", tone: "success" },
  reopened: {
    text: "تم فتح الطلب تاني. الفاتورة القديمة زي ما هي.",
    tone: "info",
  },
  fees_saved: { text: "تم حفظ رسوم الكشف.", tone: "success" },
  job_closed: { text: "الطلب ده مقفول.", tone: "error" },
  invalid_transition: {
    text: "مينفعش تنقل الطلب للحالة دي من حالته الحالية.",
    tone: "error",
  },
  reason_required: { text: "اكتب السبب.", tone: "error" },
  job_invoiced: {
    text: "الطلب ده اتعمله فاتورة. الرسوم الجديدة محتاجة فتح الطلب تاني.",
    tone: "error",
  },
  invalid_technician: { text: "اختار فني نشط.", tone: "error" },
  needs_customer_approval: {
    text: "السعر أعلى من اللي اتقال للعميل. علّم «العميل وافق» واكتب ملاحظة.",
    tone: "error",
  },
  not_assigned: { text: "الفني ده مش متعين على الطلب.", tone: "error" },
  part_not_requested: { text: "الطلب ده مش مستني صرف.", tone: "error" },
  part_not_issued: { text: "القطعة دي لسه متصرفتش.", tone: "error" },
  part_invoiced: {
    text: "القطعة دي دخلت الفاتورة ومينفعش تتغير.",
    tone: "error",
  },
  exceeds_issued: {
    text: "المستخدم والمرتجع والتالف والناقص أكتر من اللي اتصرف.",
    tone: "error",
  },
  exceeds_pending: {
    text: "الكمية أكبر من المرتجع المستني تأكيد.",
    tone: "error",
  },
  missing_settled: { text: "القطعة الناقصة اتسوت قبل كده.", tone: "info" },
  invalid_amount: { text: "اكتب مبلغ أكبر من صفر.", tone: "error" },
  overpaid: {
    text: "المبلغ أكبر من المطلوب. الباقي بيتحسب من الكاش بس.",
    tone: "error",
  },
  refund_exceeds_deposit: {
    text: "المبلغ أكبر من العربون اللي لسه متخصمش.",
    tone: "error",
  },
  not_ready_to_bill: {
    text: "الفاتورة بتتعمل بعد ما الجهاز يتصلح أو يتقفل «لم يتم الإصلاح».",
    tone: "error",
  },
  deposit_exceeds_total: {
    text: "العربون أكبر من حساب الصيانة. قلل العربون من المدير الأول.",
    tone: "error",
  },
  products_not_paid: {
    text: "الأصناف لازم تتدفع كاملة. الآجل على الصيانة بس.",
    tone: "error",
  },
  invoice_required: {
    text: "اعمل الفاتورة الأول قبل التسليم.",
    tone: "error",
  },
  lines_required: {
    text: "الفاتورة فاضية. اكتب الكشف أو المصنعية أو ضيف صنف.",
    tone: "error",
  },
};

export function maintenanceMessage(status: string | undefined) {
  if (!status || !Object.hasOwn(maintenanceMessages, status)) return undefined;
  return maintenanceMessages[status];
}

export const jobKindLabels: Record<string, string> = {
  workshop: "ورشة",
  home: "زيارة منزلية",
};

export const jobStatus: Record<string, { label: string; tone: BadgeTone }> = {
  received: { label: "تم الاستلام", tone: "info" },
  under_repair: { label: "قيد الصيانة", tone: "accent" },
  repaired: { label: "تم الإصلاح", tone: "success" },
  delivered: { label: "تم التسليم", tone: "neutral" },
  not_repaired: { label: "لم يتم الإصلاح", tone: "danger" },
  cancelled: { label: "ملغي", tone: "neutral" },
  booked: { label: "تم الحجز", tone: "info" },
  in_progress: { label: "قيد التنفيذ", tone: "accent" },
  completed: { label: "تم الانتهاء", tone: "success" },
};

export const statusActionLabels: Record<string, string> = {
  under_repair: "رجوع للصيانة",
  repaired: "تم الإصلاح",
  not_repaired: "لم يتم الإصلاح",
  cancelled: "إلغاء",
  in_progress: "بدء الزيارة",
};

export const eventLabels: Record<string, string> = {
  created: "تسجيل الطلب",
  status: "تغيير الحالة",
  assigned: "تعيين فني",
  unassigned: "شيل فني",
  rejected: "الفني رفض المهمة",
  details: "تعديل البيانات أو التشخيص",
  price: "تعديل السعر",
  price_increase: "زيادة سعر بموافقة العميل",
  rescheduled: "تغيير الميعاد",
  transferred: "تحويل للورشة",
  part_requested: "طلب قطعة",
  part_issued: "صرف قطعة",
  part_rejected: "رفض طلب قطعة",
  part_usage: "تسجيل استخدام قطعة",
  part_returned: "استلام مرتجع قطعة",
  part_missing_settled: "تسوية قطعة ناقصة",
  deposit: "عربون",
  payment: "دفعة",
  refund: "رد مبلغ",
  invoiced: "فاتورة",
  delivered: "تسليم",
  delivered_with_debt: "تسليم والباقي دين على العميل",
  reopened: "فتح الطلب تاني",
  warranty_days: "تغيير أيام الضمان",
  commission_split: "تقسيم العمولة",
};

export const partStatus: Record<string, { label: string; tone: BadgeTone }> = {
  requested: { label: "مستني صرف", tone: "accent" },
  issued: { label: "اتصرفت", tone: "success" },
  rejected: { label: "مرفوض", tone: "neutral" },
};

export const complaintStatus: Record<
  string,
  { label: string; tone: BadgeTone }
> = {
  open: { label: "جديدة", tone: "danger" },
  in_progress: { label: "جاري الحل", tone: "accent" },
  resolved: { label: "اتحلت", tone: "success" },
};

export const requestStatus: Record<string, { label: string; tone: BadgeTone }> =
  {
    waiting: { label: "مستني", tone: "accent" },
    done: { label: "اتنفذ", tone: "success" },
    cancelled: { label: "اتلغى", tone: "neutral" },
  };

export const paymentKindLabels: Record<string, string> = {
  deposit: "عربون",
  payment: "دفعة",
  refund: "رد",
};

const numberFormat = new Intl.NumberFormat("ar-EG", { useGrouping: false });

/** «صيانة ١٢». */
export function jobLabel(number: number | string) {
  return `صيانة ${numberFormat.format(Number(number))}`;
}

export function complaintLabel(number: number | string) {
  return `شكوى ${numberFormat.format(Number(number))}`;
}

const timeFormat = new Intl.DateTimeFormat("ar-EG", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});
const dayFormat = new Intl.DateTimeFormat("ar-EG", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** «السبت ٢٠ ديسمبر، الساعة ١٠:٠٠ ص». */
export function visitWindow(date: string | null, start: string | null) {
  if (!date) return "—";
  const day = dayFormat.format(new Date(`${date}T00:00:00Z`));
  if (!start) return day;
  const time = timeFormat.format(
    new Date(`1970-01-01T${start.slice(0, 5)}:00Z`),
  );
  return `${day}، الساعة ${time}`;
}

/**
 * The visit has one time now. The database still keeps a time window, so the
 * end is filled in as one hour after the visit time (never past midnight).
 */
export function visitEnd(start: string) {
  const [h, m] = start.split(":").map(Number);
  const minutes = h * 60 + m + 60;
  if (minutes >= 24 * 60) return "23:59:59";
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
