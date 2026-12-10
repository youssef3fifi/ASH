import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NotificationDetail } from "./labels";

export type NotificationRow = {
  id: number;
  kind: string;
  detail: NotificationDetail;
  link: string;
  created_at: string;
  read_at: string | null;
};

/** Unread notifications for the bell. Row security limits it to the reader. */
export async function unreadNotificationCount(supabase: SupabaseClient) {
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  return error ? 0 : (count ?? 0);
}

/** The newest notifications, unread first when `unreadOnly`. */
export async function loadNotifications(
  supabase: SupabaseClient,
  { unreadOnly = false, limit = 100 } = {},
) {
  let query = supabase
    .from("notifications")
    .select("id, kind, detail, link, created_at, read_at")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (unreadOnly) query = query.is("read_at", null);
  const { data, error } = await query.returns<NotificationRow[]>();
  if (error) throw new Error("Unable to load notifications");
  return data ?? [];
}

export async function loadCostAlertPercent(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("shop_settings")
    .select("cost_alert_percent")
    .eq("id", 1)
    .maybeSingle<{ cost_alert_percent: number | string | null }>();
  return Number(data?.cost_alert_percent ?? 5);
}
