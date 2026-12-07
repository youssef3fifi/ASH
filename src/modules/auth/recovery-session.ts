import type { JwtPayload } from "@supabase/supabase-js";

/** A recovery link proves mailbox access, but only briefly after it is opened. */
const recoveryWindowSeconds = 15 * 60;
// ASH employees sign in with a password only, so these methods can come only from an emailed link.
const emailLinkMethods = new Set(["recovery", "otp", "magiclink"]);

/** True when this session was opened from a password recovery link in the last 15 minutes. */
export function isRecentRecovery(claims: JwtPayload, now = Date.now()) {
  const oldest = Math.floor(now / 1000) - recoveryWindowSeconds;
  return (claims.amr ?? []).some(
    (entry) =>
      typeof entry === "object" &&
      emailLinkMethods.has(entry.method) &&
      entry.timestamp >= oldest,
  );
}
