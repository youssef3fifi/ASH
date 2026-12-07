/** Supabase Auth (bcrypt) rejects passwords longer than 72 UTF-8 bytes. Arabic letters take two bytes each. */
export const passwordMinLength = 12;
export const passwordMaxBytes = 72;

export type PasswordProblem = "short" | "long";

export function passwordBytes(password: string) {
  return new TextEncoder().encode(password).length;
}

export function passwordProblem(password: string): PasswordProblem | null {
  if (Array.from(password).length < passwordMinLength) return "short";
  if (passwordBytes(password) > passwordMaxBytes) return "long";
  return null;
}

export const passwordMessages: Record<PasswordProblem, string> = {
  short: "كلمة المرور لازم تكون ١٢ حرف على الأقل.",
  long: "كلمة المرور طويلة زيادة. الحد الأقصى ٧٢ حرف إنجليزي أو ٣٦ حرف عربي تقريباً.",
};
