import { describe, expect, it } from "vitest";
import { passwordBytes, passwordProblem } from "../../src/lib/password-policy";

describe("password policy", () => {
  it("accepts 12 to 72 ASCII characters", () => {
    expect(passwordProblem("a".repeat(11))).toBe("short");
    expect(passwordProblem("a".repeat(12))).toBeNull();
    expect(passwordProblem("a".repeat(72))).toBeNull();
    expect(passwordProblem("a".repeat(73))).toBe("long");
  });

  it("counts Arabic letters as two bytes", () => {
    expect(passwordBytes("كلمة")).toBe(8);
    expect(passwordProblem("س".repeat(36))).toBeNull();
    expect(passwordProblem("س".repeat(37))).toBe("long");
  });

  it("counts characters, not UTF-16 units, for the minimum", () => {
    expect(passwordProblem("😀".repeat(11))).toBe("short");
    expect(passwordProblem("😀".repeat(12))).toBeNull();
  });
});
