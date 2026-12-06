"use server";

import { redirect } from "next/navigation";
import { requireAdministrator } from "@/lib/employee-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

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
    password.length < 12 ||
    password.length > 128 ||
    (role !== "cashier" && role !== "technician")
  )
    redirect("/workspace/employees?status=invalid");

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
  const { error } = await supabase.rpc("set_employee_active", {
    target_id: id,
    new_active: state === "true",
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
