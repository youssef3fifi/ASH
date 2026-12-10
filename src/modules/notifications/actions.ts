"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/lib/employee-session";
import { databaseErrorCode, parseAmount } from "@/modules/inventory/parse";

const LIST = "/workspace/notifications";

/** Marks the notification read and opens the record it is about. */
export async function openNotification(form: FormData) {
  const raw = form.get("id");
  const target = typeof raw === "string" && /^\d{1,18}$/.test(raw) ? raw : null;
  if (!target) redirect(`${LIST}?status=not_found`);
  const { supabase } = await requireEmployee(true);
  const { data, error } = await supabase.rpc("open_notification", { target });
  revalidatePath("/workspace", "layout");
  const link = typeof data === "string" ? data : "";
  // The database only stores in-app links; check again before following one.
  if (error || !link.startsWith("/workspace") || link.startsWith("//"))
    redirect(
      `${LIST}?status=${error ? databaseErrorCode(error) : "not_found"}`,
    );
  redirect(link);
}

export async function markAllNotificationsRead() {
  const { supabase } = await requireEmployee(true);
  const { error } = await supabase.rpc("mark_notifications_read");
  revalidatePath("/workspace", "layout");
  redirect(`${LIST}?status=${error ? databaseErrorCode(error) : "read_all"}`);
}

/** The purchase cost rise (in percent) that sends a notification. */
export async function saveCostAlertPercent(form: FormData) {
  const raw = form.get("percent");
  const percent = parseAmount(typeof raw === "string" ? raw : null, {
    allowZero: true,
    max: 1000,
  });
  if (percent === null) redirect(`${LIST}?status=invalid_percent`);
  const { supabase } = await requireEmployee(true);
  const { error } = await supabase.rpc("save_cost_alert_percent", { percent });
  revalidatePath("/workspace", "layout");
  redirect(
    `${LIST}?status=${error ? databaseErrorCode(error) : "cost_alert_saved"}`,
  );
}
