"use server";

import { redirect } from "next/navigation";
import { requireAdministrator } from "@/lib/employee-session";
import { passwordProblem } from "@/lib/password-policy";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Effectively permanent; reactivation lifts it with "none".
const deactivatedBan = "876000h";

const employeeIdPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function createEmployee(form: FormData) {
  const { employee } = await requireAdministrator(true);
  const name = form.get("name");
  const email = form.get("email");
  const password = form.get("password");
  const role = form.get("role");
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 120 ||
    typeof email !== "string" ||
    email.length > 254 ||
    !emailPattern.test(email.trim()) ||
    typeof password !== "string" ||
    (role !== "cashier" && role !== "technician")
  )
    redirect("/workspace/employees?status=invalid");
  const problem = passwordProblem(password);
  if (problem) redirect(`/workspace/employees?status=password-${problem}`);

  const admin = createSupabaseAdminClient();
  if (!admin) redirect("/workspace/employees?status=unavailable");
  const { error } = await admin.auth.admin.createUser({
    email: email.trim(),
    password,
    email_confirm: true,
    app_metadata: {
      ash_employee: { actor_id: employee.id, display_name: name.trim(), role },
    },
  });
  redirect(
    error
      ? "/workspace/employees?status=failed"
      : "/workspace/employees?status=saved",
  );
}

export async function changeEmployeeStatus(form: FormData) {
  const { supabase } = await requireAdministrator(true);
  const id = form.get("employee");
  const state = form.get("active");
  if (
    typeof id !== "string" ||
    !employeeIdPattern.test(id) ||
    (state !== "true" && state !== "false")
  ) {
    redirect("/workspace/employees?status=invalid");
  }
  const active = state === "true";
  const admin = createSupabaseAdminClient();
  if (!admin) redirect("/workspace/employees?status=unavailable");
  const { data: target, error: targetError } = await supabase
    .from("employees")
    .select("id")
    .eq("id", id)
    .neq("role", "admin")
    .maybeSingle();
  if (targetError || !target) redirect("/workspace/employees?status=failed");

  // The Auth ban blocks sign-in, token refresh and password recovery; the
  // employee record governs app and database access and is audited. Change
  // Auth first: if the record update then fails, the page still shows the old
  // state, and pressing the same button again completes both steps.
  const { error: banError } = await admin.auth.admin.updateUserById(id, {
    ban_duration: active ? "none" : deactivatedBan,
  });
  if (banError) redirect("/workspace/employees?status=failed");
  const { error } = await supabase.rpc("set_employee_active", {
    target_id: id,
    new_active: active,
  });
  redirect(
    error
      ? "/workspace/employees?status=failed"
      : "/workspace/employees?status=saved",
  );
}

export async function changeEmployeePermission(form: FormData) {
  const { supabase } = await requireAdministrator(true);
  const id = form.get("employee");
  const permission = form.get("permission");
  const value = form.get("allowed");
  if (
    typeof id !== "string" ||
    !employeeIdPattern.test(id) ||
    typeof permission !== "string" ||
    !/^[a-z_]+\.[a-z_]+$/.test(permission) ||
    permission.length > 80 ||
    (value !== "true" && value !== "false" && value !== "default")
  )
    redirect("/workspace/employees?status=invalid");
  const { error } = await supabase.rpc("set_employee_override", {
    target_id: id,
    requested_code: permission,
    new_allowed: value === "default" ? null : value === "true",
  });
  redirect(
    error
      ? "/workspace/employees?status=failed"
      : "/workspace/employees?status=saved",
  );
}

/**
 * Set a temporary password for a cashier or technician. Their sessions end and
 * they must choose a new password at the next sign-in. No email is involved.
 */
export async function resetEmployeePassword(form: FormData) {
  const { supabase } = await requireAdministrator(true);
  const id = form.get("employee");
  const password = form.get("password");
  if (
    typeof id !== "string" ||
    !employeeIdPattern.test(id) ||
    typeof password !== "string"
  ) {
    redirect("/workspace/employees?status=invalid");
  }
  const problem = passwordProblem(password);
  if (problem) redirect(`/workspace/employees?status=password-${problem}`);
  const admin = createSupabaseAdminClient();
  if (!admin) redirect("/workspace/employees?status=unavailable");
  const { data: target, error: targetError } = await supabase
    .from("employees")
    .select("id")
    .eq("id", id)
    .neq("role", "admin")
    .maybeSingle();
  if (targetError || !target) redirect("/workspace/employees?status=failed");

  const { error: updateError } = await admin.auth.admin.updateUserById(id, {
    password,
  });
  if (updateError) redirect("/workspace/employees?status=failed");
  // Marks the password temporary, ends the employee's sessions and audits it.
  const { error } = await supabase.rpc("record_password_reset", {
    target_id: id,
  });
  redirect(
    error
      ? "/workspace/employees?status=failed"
      : "/workspace/employees?status=password-reset",
  );
}
