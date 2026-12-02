const arabicNumerals = "٠١٢٣٤٥٦٧٨٩";
const persianNumerals = "۰۱۲۳۴۵۶۷۸۹";

export function validateOpeningBalance(value: string): string | null {
  const normalized = value
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(arabicNumerals.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(persianNumerals.indexOf(digit)))
    .replace("٫", ".");

  if (!normalized) return "اكتب رصيد بداية الوردية";
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return "اكتب مبلغ بالجنيه من صفر أو أكتر، وبحد أقصى رقمين بعد العلامة العشرية";
  }
  return null;
}
