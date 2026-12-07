import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";

export { isRecentRecovery } from "./recovery-session";

/**
 * Check the current password without touching the signed-in session's cookies.
 * The verification session is revoked straight away.
 */
export async function verifyCurrentPassword(
  userId: string,
  email: string,
  password: string,
) {
  const { url, publishableKey } = getSupabaseConfig();
  const verifier = createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  const { data, error } = await verifier.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.session) return false;
  await verifier.auth.signOut({ scope: "local" });
  return data.user.id === userId;
}
