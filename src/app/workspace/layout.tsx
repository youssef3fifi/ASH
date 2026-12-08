import type { ReactNode } from "react";
import { AppNav } from "@/components/app-nav";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";

/** Every signed-in page shares the menu bar. Pages still check their own access. */
export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { supabase, employee } = await requireEmployee();
  const permissions = await grantedPermissions(supabase, employee);
  return (
    <div className="flex min-h-dvh flex-col">
      <AppNav
        name={employee.display_name}
        role={roleLabels[employee.role]}
        access={{
          pos: permissions.has("sales.checkout"),
          sales:
            permissions.has("sales.read_own") ||
            permissions.has("sales.read_others"),
          purchasing: permissions.has("purchasing.manage"),
          funds: permissions.has("finance.manage"),
          employees: employee.role === "admin",
        }}
      />
      <main className="dot-pattern flex-1">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
