import type { StatusTone } from "@/components/ui/status-message";

export const reportMessages: Record<
  string,
  { text: string; tone: StatusTone }
> = {
  forbidden: {
    text: "التقرير ده محتاج صلاحية. اطلبها من المدير.",
    tone: "error",
  },
  invalid_range: {
    text: "التاريخ مش مظبوط: أول يوم لازم يكون قبل آخر يوم، والفترة ٣ سنين بالكتير.",
    tone: "error",
  },
  bad_range: {
    text: "التاريخ مش مظبوط، فبنعرض النهارده.",
    tone: "error",
  },
  supplier_required: {
    text: "اختار المورد الأول علشان يظهر كشف حسابه.",
    tone: "info",
  },
  invalid: { text: "الاختيارات مش مظبوطة. جرّب تاني.", tone: "error" },
  not_found: { text: "التقرير ده مش موجود.", tone: "error" },
  failed: { text: "حصلت مشكلة. جرّب تاني بعد شوية.", tone: "error" },
};

export function reportMessage(code: string | undefined) {
  return code ? (reportMessages[code] ?? reportMessages.failed) : undefined;
}
