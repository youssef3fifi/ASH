import "server-only";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";

/** The signed-in employee and permissions, sent home unless they hold one of `codes`. */
export async function requireAnyPermission(...codes: string[]) {
  const { supabase, employee } = await requireEmployee();
  const permissions = await grantedPermissions(supabase, employee);
  if (!codes.some((code) => permissions.has(code))) redirect("/workspace");
  return { supabase, employee, permissions };
}

export const salesReadCodes = ["sales.read_own", "sales.read_others"];

const dateTime = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "Africa/Cairo",
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatDateTime(value: string | null | undefined) {
  return value ? dateTime.format(new Date(value)) : "—";
}
