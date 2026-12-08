import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EmployeeRole } from "@/lib/employee-session";

/**
 * The permission codes the signed-in employee holds, resolved the same way as
 * ash_private.has_permission. The database still enforces every command; this
 * only decides which controls the page shows.
 */
export const grantedPermissions = cache(async function grantedPermissions(
  supabase: SupabaseClient,
  employee: { id: string; role: EmployeeRole },
) {
  const [permissions, overrides] = await Promise.all([
    supabase
      .from("permissions")
      .select("code, default_roles")
      .returns<{ code: string; default_roles: EmployeeRole[] }[]>(),
    supabase
      .from("employee_permission_overrides")
      .select("permission_code, allowed")
      .eq("employee_id", employee.id)
      .returns<{ permission_code: string; allowed: boolean }[]>(),
  ]);
  if (permissions.error || overrides.error) {
    throw new Error("Unable to read permissions");
  }
  const granted = new Set<string>();
  for (const permission of permissions.data ?? []) {
    const override = overrides.data?.find(
      (entry) => entry.permission_code === permission.code,
    );
    if (
      override
        ? override.allowed
        : permission.default_roles.includes(employee.role)
    ) {
      granted.add(permission.code);
    }
  }
  return granted;
});
