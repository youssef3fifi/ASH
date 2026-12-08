import { describe, expect, it } from "vitest";
import {
  barcodeWidths,
  code128Patterns,
  isEan13,
} from "../../src/modules/inventory/barcode";

describe("label barcodes", () => {
  it("validates EAN-13 check digits", () => {
    expect(isEan13("6221234567890")).toBe(false);
    expect(isEan13("4006381333931")).toBe(true);
    expect(isEan13("2000000000016")).toBe(false);
    expect(isEan13("2000000000008")).toBe(true);
  });

  it("encodes EAN-13 as 95 modules", () => {
    const pattern = barcodeWidths("4006381333931");
    expect(pattern?.format).toBe("ean13");
    expect(pattern?.widths.reduce((sum, width) => sum + width, 0)).toBe(95);
  });

  it("has a complete Code 128 table of 11-module symbols", () => {
    expect(code128Patterns).toHaveLength(107);
    for (const symbol of code128Patterns.slice(0, 106)) {
      expect([...symbol].reduce((sum, width) => sum + Number(width), 0)).toBe(
        11,
      );
    }
    expect(code128Patterns[104]).toBe("211214");
  });

  it("encodes other values as Code 128 B with a checksum", () => {
    const pattern = barcodeWidths("ASH-00123");
    expect(pattern?.format).toBe("code128");
    // start + 9 characters + checksum = 11 symbols of 11 modules, stop is 13.
    expect(pattern?.widths.reduce((sum, width) => sum + width, 0)).toBe(
      11 * 11 + 13,
    );
    expect(barcodeWidths("كود")).toBeNull();
  });
});
