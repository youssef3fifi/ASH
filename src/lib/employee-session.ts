import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type EmployeeRole = "admin" | "cashier" | "technician";

export const roleLabels: Record<EmployeeRole, string> = {
  admin: "المدير",
  cashier: "الكاشير",
  technician: "الفني",
};

/** Cached per request, so the layout and the page share one lookup. */
export const employeeSession = cache(async function employeeSession(
  writableCookies = false,
) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return { supabase: null, employee: null };
  }
  const supabase = await createSupabaseServerClient({ writableCookies });
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims.sub;
  if (!id) return { supabase, employee: null };

  const { data: employee, error } = await supabase
    .from("employees")
    .select("id, display_name, role, must_change_password")
    .eq("id", id)
    .eq("active", true)
    .maybeSingle<{
      id: string;
      display_name: string;
      role: EmployeeRole;
      must_change_password: boolean;
    }>();
  if (error)
    throw new Error("Unable to read employee access", { cause: error });
  return { supabase, employee };
});

/**
 * After an administrator sets a temporary password, every protected page sends
 * the employee to change it first. Only the password page opts out.
 */
export async function requireEmployee(
  writableCookies = false,
  { allowPendingPasswordChange = false } = {},
) {
  const { supabase, employee } = await employeeSession(writableCookies);
  if (!employee || !supabase) redirect("/login");
  if (employee.must_change_password && !allowPendingPasswordChange) {
    redirect("/update-password?status=required");
  }
  return { supabase, employee };
}

export async function requireAdministrator(writableCookies = false) {
  const session = await requireEmployee(writableCookies);
  if (session.employee.role !== "admin") redirect("/workspace");
  return session;
}
