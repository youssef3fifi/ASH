"use server";

import { redirect } from "next/navigation";
import { employeeSession, requireEmployee } from "@/lib/employee-session";
import { passwordProblem } from "@/lib/password-policy";
import { hashRecoveryCode, isRecoveryCodeShape } from "@/lib/recovery-codes";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isRecentRecovery, verifyCurrentPassword } from "./password-change";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signIn(form: FormData) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL)
    redirect("/login?status=unavailable");
  const email = form.get("email");
  const password = form.get("password");
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !emailPattern.test(email.trim()) ||
    typeof password !== "string" ||
    !password ||
    password.length > 256
  )
    redirect("/login?status=invalid");

  const supabase = await createSupabaseServerClient({ writableCookies: true });
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) redirect("/login?status=invalid");

  const { employee } = await employeeSession(true);
  if (!employee) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?status=invalid");
  }
  redirect("/workspace");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient({ writableCookies: true });
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) redirect("/login?status=signout");
  redirect("/login");
}

export async function requestRecovery(form: FormData) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL)
    redirect("/recover?status=unavailable");
  const email = form.get("email");
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !emailPattern.test(email.trim())
  ) {
    redirect("/recover?status=invalid");
  }
  const appUrl = process.env.ASH_APP_URL;
  if (!appUrl || !URL.canParse(appUrl)) redirect("/recover?status=unavailable");
  const callback = new URL("/auth/recovery", appUrl);
  if (
    callback.protocol !== "https:" &&
    !(
      callback.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(callback.hostname)
    )
  ) {
    redirect("/recover?status=unavailable");
  }

  const supabase = await createSupabaseServerClient({ writableCookies: true });
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: callback.href,
  });
  if (error?.status === 429) redirect("/recover?status=rate-limited");
  if (error) redirect("/recover?status=unavailable");
  redirect("/recover?status=sent");
}

export async function updatePassword(form: FormData) {
  const { supabase } = await requireEmployee(true, {
    allowPendingPasswordChange: true,
  });
  const password = form.get("password");
  const current = form.get("current_password");
  if (typeof password !== "string") redirect("/update-password?status=invalid");
  const problem = passwordProblem(password);
  if (problem) redirect(`/update-password?status=password-${problem}`);

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.email) redirect("/login");
  // An open session alone is not enough: outside a fresh recovery link the
  // employee must prove they know the current password.
  if (!isRecentRecovery(claims)) {
    if (
      typeof current !== "string" ||
      !current ||
      current.length > 256 ||
      !(await verifyCurrentPassword(claims.sub, claims.email, current))
    ) {
      redirect("/update-password?status=current");
    }
    if (current === password) redirect("/update-password?status=same");
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error?.code === "same_password") redirect("/update-password?status=same");
  if (error?.code === "weak_password") redirect("/update-password?status=weak");
  if (error) redirect("/update-password?status=invalid");
  // Clears a pending temporary password and records the change.
  const { error: recordError } = await supabase.rpc("record_password_changed");
  if (recordError) redirect("/update-password?status=invalid");
  const { error: signOutError } = await supabase.auth.signOut();
  if (signOutError) redirect("/login?status=signout");
  redirect("/login?status=updated");
}

/** The administrator's own reset, without email: email + one-time recovery code. */
export async function recoverWithCode(form: FormData) {
  const email = form.get("email");
  const code = form.get("code");
  const password = form.get("password");
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !emailPattern.test(email.trim()) ||
    typeof code !== "string" ||
    code.length > 40 ||
    !isRecoveryCodeShape(code) ||
    typeof password !== "string"
  ) {
    redirect("/recover/code?status=invalid");
  }
  const problem = passwordProblem(password);
  if (problem) redirect(`/recover/code?status=password-${problem}`);
  const admin = createSupabaseAdminClient();
  if (!admin) redirect("/recover/code?status=unavailable");

  const { data: adminId, error } = await admin.rpc(
    "consume_admin_recovery_code",
    { admin_email: email.trim(), code_hash: hashRecoveryCode(code) },
  );
  if (error) redirect("/recover/code?status=unavailable");
  if (typeof adminId !== "string") redirect("/recover/code?status=invalid");
  const { error: updateError } = await admin.auth.admin.updateUserById(
    adminId,
    { password },
  );
  if (updateError) redirect("/recover/code?status=failed");
  redirect("/login?status=updated");
}
