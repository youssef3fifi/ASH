import "server-only";
import { redirect } from "next/navigation";
import { cairoBusinessDate } from "@/lib/business-date";
import { requireEmployee, roleLabels } from "@/lib/employee-session";
import { grantedPermissions } from "@/lib/permissions";

/** Purchasing pages are for employees holding purchasing.manage (the administrator by default). */
export async function requirePurchasing() {
  const { supabase, employee } = await requireEmployee();
  const permissions = await grantedPermissions(supabase, employee);
  if (!permissions.has("purchasing.manage")) redirect("/workspace");
  return {
    supabase,
    employee,
    permissions,
    user: { name: employee.display_name, role: roleLabels[employee.role] },
  };
}

/** Today in Cairo as YYYY-MM-DD. */
export function cairoToday() {
  return cairoBusinessDate(new Date());
}

const dateFormat = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "Africa/Cairo",
  dateStyle: "medium",
});
const dateTimeFormat = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "Africa/Cairo",
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return dateFormat.format(
    new Date(value.length === 10 ? `${value}T12:00:00Z` : value),
  );
}

export function formatDateTime(value: string | null | undefined) {
  return value ? dateTimeFormat.format(new Date(value)) : "—";
}

/** The instant a Cairo calendar day starts, as ISO text (handles summer time). */
export function cairoDayStart(day: string) {
  const noon = new Date(`${day}T12:00:00Z`);
  const offset =
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Cairo",
      timeZoneName: "longOffset",
    })
      .formatToParts(noon)
      .find((part) => part.type === "timeZoneName")
      ?.value.replace("GMT", "") || "+02:00";
  return new Date(`${day}T00:00:00${offset}`).toISOString();
}

export function addDays(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
