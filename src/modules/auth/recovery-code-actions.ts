"use server";

import { requireAdministrator } from "@/lib/employee-session";
import { issueRecoveryCodes } from "@/lib/recovery-codes";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCurrentPassword } from "./password-change";

export type RecoveryCodesState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "issued"; codes: string[] };

/** Replace the administrator's unused codes. The new codes are shown once and never stored in plain text. */
export async function issueAdministratorRecoveryCodes(
  _previous: RecoveryCodesState,
  form: FormData,
): Promise<RecoveryCodesState> {
  const { supabase, employee } = await requireAdministrator(true);
  const current = form.get("current_password");
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims.email;
  if (
    !email ||
    typeof current !== "string" ||
    !current ||
    current.length > 256 ||
    !(await verifyCurrentPassword(employee.id, email, current))
  ) {
    return { status: "error", message: "كلمة المرور الحالية غير صحيحة." };
  }
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { status: "error", message: "إصدار الأكواد غير متاح حالياً." };
  }
  const { codes, hashes } = issueRecoveryCodes();
  const { error } = await admin.rpc("issue_admin_recovery_codes", {
    admin_id: employee.id,
    code_hashes: hashes,
  });
  if (error) {
    return { status: "error", message: "تعذر إصدار الأكواد. حاول مرة ثانية." };
  }
  return { status: "issued", codes };
}
