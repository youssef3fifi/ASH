import "server-only";
import { notFound, redirect } from "next/navigation";
import { requireEmployee } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";
import {
  accessFrom,
  canOpenReport,
  reportDefinition,
  reports,
} from "./definitions";

/** The reports this employee may open, in menu order. */
export function openReports(permissions: ReadonlySet<string>) {
  return [...reports.values()].filter((definition) =>
    canOpenReport(definition, permissions),
  );
}

/** Whether to show the reports section at all. */
export function readsReports(permissions: ReadonlySet<string>) {
  return openReports(permissions).length > 0;
}

/**
 * The signed-in employee and the report they asked for. An unknown report is
 * not found; one they may not open sends them back to the reports list (or
 * home, when they have none). The database checks the same permissions.
 */
export async function requireReport(key: string) {
  const definition = reportDefinition(key);
  if (!definition) notFound();
  const { supabase, employee } = await requireEmployee();
  const permissions = await grantedPermissions(supabase, employee);
  if (!canOpenReport(definition, permissions))
    redirect(readsReports(permissions) ? "/workspace/reports" : "/workspace");
  return {
    supabase,
    employee,
    permissions,
    definition,
    access: accessFrom(permissions),
  };
}
