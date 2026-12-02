import { afterEach, expect, it, vi } from "vitest";
import { getSupabaseConfig } from "../../src/lib/supabase/config";

afterEach(() => vi.unstubAllEnvs());

it("allows a publishable key for a local endpoint", () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  expect(getSupabaseConfig()).toEqual({
    url: "http://127.0.0.1:54321",
    publishableKey: "sb_publishable_test",
  });
});

it("rejects a secret key in public configuration", () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_secret_test");
  expect(() => getSupabaseConfig()).toThrow("publishable key");
});

it("rejects plain HTTP outside loopback", () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  expect(() => getSupabaseConfig()).toThrow("Use HTTPS");
});
