import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type EmployeeRole = "admin" | "cashier" | "technician";

export const roleLabels: Record<EmployeeRole, string> = {
  admin: "المدير",
  cashier: "الكاشير",
  technician: "الفني",
};

export async function employeeSession(writableCookies = false) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return { supabase: null, employee: null };
  }
  const supabase = await createSupabaseServerClient({ writableCookies });
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims.sub;
  if (!id) return { supabase, employee: null };

  const { data: employee, error } = await supabase
    .from("employees")
    .select("id, display_name, role")
    .eq("id", id)
    .eq("active", true)
    .maybeSingle<{ id: string; display_name: string; role: EmployeeRole }>();
  if (error)
    throw new Error("Unable to read employee access", { cause: error });
  return { supabase, employee };
}

export async function requireEmployee(writableCookies = false) {
  const { supabase, employee } = await employeeSession(writableCookies);
  if (!employee || !supabase) redirect("/login");
  return { supabase, employee };
}

export async function requireAdministrator(writableCookies = false) {
  const session = await requireEmployee(writableCookies);
  if (session.employee.role !== "admin") redirect("/workspace");
  return session;
}
