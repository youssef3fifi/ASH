import { describe, expect, it } from "vitest";
import {
  generateRecoveryCode,
  hashRecoveryCode,
  isRecoveryCodeShape,
  issueRecoveryCodes,
} from "../../src/lib/recovery-codes";

describe("administrator recovery codes", () => {
  it("issues distinct, well-formed codes", () => {
    const { codes, hashes } = issueRecoveryCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    for (const code of codes) {
      expect(code).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
      expect(isRecoveryCodeShape(code)).toBe(true);
    }
    expect(hashes.every((hash) => /^[0-9a-f]{64}$/.test(hash))).toBe(true);
  });

  it("accepts the same code typed loosely", () => {
    const code = generateRecoveryCode();
    const loose = ` ${code.replaceAll("-", " ").toLowerCase()} `;
    expect(hashRecoveryCode(loose)).toBe(hashRecoveryCode(code));
    expect(hashRecoveryCode("ABCD-EFGH-0000-1111")).toBe(
      hashRecoveryCode("abcd-efgh-oooo-iiii"),
    );
  });

  it("rejects malformed input", () => {
    expect(isRecoveryCodeShape("ABCD-EFGH")).toBe(false);
    expect(isRecoveryCodeShape("ABCD-EFGH-1234-567U")).toBe(false);
  });
});
