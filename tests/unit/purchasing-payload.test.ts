import { describe, expect, it } from "vitest";
import {
  parsePurchaseLine,
  parsePurchaseLines,
  previewTotals,
  toCommandLine,
} from "../../src/modules/purchasing/payload";

const product = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("purchase lines", () => {
  it("accepts an existing product with Arabic digits", () => {
    const line = parsePurchaseLine({
      product_id: product,
      unit_id: "2",
      quantity: "١٢٫٥",
      unit_price: "50",
      line_discount: "",
      order_line_id: 7,
      serials: "A-1\nA-2",
    });
    expect(line).toMatchObject({
      product_id: product,
      unit_id: 2,
      quantity: 12.5,
      unit_price: 50,
      line_discount: 0,
      order_line_id: 7,
      serials: ["A-1", "A-2"],
    });
  });

  it("builds a new product line", () => {
    const line = parsePurchaseLine({
      new_product: { name: "  Fan  motor ", base_unit_id: 1 },
      quantity: "3",
      unit_price: "0",
    });
    expect(line?.product).toEqual({ name: "Fan motor", base_unit_id: 1 });
    expect(toCommandLine(line!)).toMatchObject({
      product: { name: "Fan motor", base_unit_id: 1 },
      unit_price: "0",
    });
  });

  it("rejects malformed lines", () => {
    expect(
      parsePurchaseLine({ product_id: product, quantity: "0" }),
    ).toBeNull();
    expect(parsePurchaseLine({ product_id: "x", quantity: "1" })).toBeNull();
    expect(
      parsePurchaseLine({
        product_id: product,
        quantity: "1",
        unit_price: "-5",
      }),
    ).toBeNull();
    expect(
      parsePurchaseLine({
        product_id: product,
        quantity: "1",
        expires_on: "2026/01/01",
      }),
    ).toBeNull();
    expect(parsePurchaseLines("[]")).toBeNull();
    expect(parsePurchaseLines("not json")).toBeNull();
  });

  it("previews totals like the database", () => {
    expect(
      previewTotals(
        [
          { quantity: "4", unit_price: "50" },
          { quantity: "1", unit_price: "900", line_discount: "100" },
        ],
        "40",
        "60",
        "",
      ),
    ).toEqual({ items: 1000, total: 1020 });
  });
});
