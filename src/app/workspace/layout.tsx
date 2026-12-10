import type { ReactNode } from "react";
import { AppNav } from "@/components/app-nav";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import { customerReadCodes } from "@/modules/maintenance/access";
import { unreadNotificationCount } from "@/modules/notifications/queries";
import { readsReports } from "@/modules/reports/access";

/** Every signed-in page shares the menu bar. Pages still check their own access. */
export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { supabase, employee } = await requireEmployee();
  const [permissions, unread] = await Promise.all([
    grantedPermissions(supabase, employee),
    unreadNotificationCount(supabase),
  ]);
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
          maintenance:
            permissions.has("repairs.read_all") ||
            permissions.has("inventory.issue_parts"),
          tasks: permissions.has("repairs.read_assigned"),
          customers: customerReadCodes.some((code) => permissions.has(code)),
          purchasing: permissions.has("purchasing.manage"),
          funds: permissions.has("finance.manage"),
          employees: employee.role === "admin",
          reports: readsReports(permissions),
        }}
        unread={unread}
      />
      <main className="dot-pattern flex-1">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
