import type { JwtPayload } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { isRecentRecovery } from "../../src/modules/auth/recovery-session";

const now = Date.UTC(2026, 11, 7, 12);
const seconds = now / 1000;
const claims = (amr: JwtPayload["amr"]) => ({ amr }) as JwtPayload;

describe("recovery session", () => {
  it("accepts a recovery link opened in the last 15 minutes", () => {
    expect(
      isRecentRecovery(
        claims([{ method: "recovery", timestamp: seconds - 60 }]),
        now,
      ),
    ).toBe(true);
    expect(
      isRecentRecovery(
        claims([{ method: "otp", timestamp: seconds - 14 * 60 }]),
        now,
      ),
    ).toBe(true);
  });

  it("requires the current password otherwise", () => {
    expect(
      isRecentRecovery(
        claims([{ method: "recovery", timestamp: seconds - 16 * 60 }]),
        now,
      ),
    ).toBe(false);
    expect(
      isRecentRecovery(
        claims([{ method: "password", timestamp: seconds }]),
        now,
      ),
    ).toBe(false);
    expect(isRecentRecovery(claims(["recovery"]), now)).toBe(false);
    expect(isRecentRecovery(claims(undefined), now)).toBe(false);
  });
});
