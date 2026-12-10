import { describe, expect, it } from "vitest";
import {
  databaseErrorCode,
  normalizeDigits,
  optionalText,
  parseAmount,
  parseSerials,
} from "../../src/modules/inventory/parse";

describe("inventory input parsing", () => {
  it("reads Arabic-Indic digits and separators", () => {
    expect(normalizeDigits("١٢٫٥")).toBe("12.5");
    expect(parseAmount("٢٬٤٠٠")).toBe(2400);
    expect(parseAmount("1,500.75")).toBe(1500.75);
  });

  it("allows two decimals for quantities and rejects zero unless asked", () => {
    expect(parseAmount("2.50")).toBe(2.5);
    expect(parseAmount("2.505")).toBeNull();
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("0", { allowZero: true })).toBe(0);
    expect(parseAmount("-3")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("0.0001", { decimals: 4 })).toBe(0.0001);
    expect(parseAmount("30", { decimals: 0 })).toBe(30);
    expect(parseAmount("٣٠", { decimals: 0 })).toBe(30);
    expect(parseAmount("30.5", { decimals: 0 })).toBeNull();
  });

  it("separates missing text from text that is too long", () => {
    expect(optionalText("  ", 5)).toBeNull();
    expect(optionalText(" a  b ", 5)).toBe("a b");
    expect(optionalText("abcdef", 5)).toBeUndefined();
  });

  it("splits serial numbers by line or comma", () => {
    expect(parseSerials("A1\nA2, A3،A4\n\n")).toEqual(["A1", "A2", "A3", "A4"]);
  });

  it("maps database errors to stable codes", () => {
    expect(databaseErrorCode({ message: "ASH:insufficient_stock" })).toBe(
      "insufficient_stock",
    );
    expect(databaseErrorCode({ message: "permission denied" })).toBe("failed");
  });
});
