import { describe, expect, it } from "vitest";
import {
  buildPayload,
  filterProducts,
  foldSearch,
  repeatedSerialLine,
  serialsOnOtherLines,
  splitDiscount,
  summarize,
  tender,
  validatePayload,
  type CartLine,
  type PosProduct,
} from "../../src/modules/sales/cart";

const product: PosProduct = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "مسمار",
  sku: "NAIL",
  serialized: false,
  base_unit_id: 1,
  min_price: 9,
  exact: true,
  scanned_unit_id: null,
  available: 100,
  units: [
    { unit_id: 1, name: "قطعة", factor: 1, fractional: false },
    { unit_id: 2, name: "علبة", factor: 12, fractional: false },
  ],
  prices: { "1": 10, "2": 9.5 },
};

function line(overrides: Partial<CartLine> = {}): CartLine {
  return {
    key: "a",
    kind: "product",
    product,
    description: product.name,
    unitId: 1,
    quantity: "1",
    price: "",
    lineDiscount: "",
    serials: "",
    ...overrides,
  };
}

describe("summarize", () => {
  it("uses the chosen price list and the unit factor", () => {
    expect(summarize([line({ quantity: "3" })], 1, "").total).toBe(30);
    expect(summarize([line({ unitId: 2 })], 1, "").total).toBe(120);
    expect(summarize([line({ quantity: "2" })], 2, "").total).toBe(19);
  });

  it("applies line and invoice discounts without drifting", () => {
    const summary = summarize(
      [line({ quantity: "3", lineDiscount: "0.1" }), line({ key: "b" })],
      1,
      "5",
    );
    expect(summary.itemsTotal).toBe(39.9);
    expect(summary.total).toBe(34.9);
    expect(summary.valid).toBe(true);
  });

  it("flags lines under the minimum after the invoice discount share", () => {
    expect(summarize([line({ price: "8.99" })], 1, "").belowMinimum).toEqual([
      0,
    ]);
    expect(summarize([line()], 1, "1").belowMinimum).toEqual([]);
    expect(summarize([line()], 1, "1.01").belowMinimum).toEqual([0]);
  });

  it("rejects a discount above the items total and empty carts", () => {
    expect(summarize([line()], 1, "11").valid).toBe(false);
    expect(summarize([], 1, "").valid).toBe(false);
  });

  it("needs a typed price for a service line", () => {
    const service = line({
      kind: "service",
      product: undefined,
      unitId: null,
      description: "تركيب",
    });
    expect(summarize([service], 1, "").valid).toBe(false);
    expect(summarize([{ ...service, price: "50" }], 1, "").total).toBe(50);
  });
});

describe("splitDiscount", () => {
  it("gives the rest to the last line", () => {
    expect(splitDiscount(100, [100, 100, 100])).toEqual([33, 33, 34]);
    expect(splitDiscount(0, [500])).toEqual([0]);
  });
});

describe("tender", () => {
  it("calculates change from cash in a split payment", () => {
    expect(tender(230, { card: "50", cash: "250" })).toEqual({
      paid: 300,
      remaining: 0,
      change: 70,
      valid: true,
    });
  });

  it("refuses short payment and card above the total", () => {
    expect(tender(100, { cash: "90" }).valid).toBe(false);
    expect(tender(100, { cash: "90" }).remaining).toBe(10);
    expect(tender(100, { card: "120" }).valid).toBe(false);
    expect(tender(100, { card: "100", cash: "5" }).valid).toBe(false);
  });
});

describe("payload", () => {
  it("builds a payload the server validation accepts", () => {
    const payload = buildPayload({
      priceListId: 1,
      customerId: null,
      discount: "",
      internalNote: "  ",
      customerNote: "شكراً",
      approvalId: null,
      lines: [
        line({ quantity: "2", serials: "" }),
        line({
          key: "s",
          kind: "service",
          product: undefined,
          unitId: null,
          description: "توصيل",
          price: "20",
        }),
      ],
      payments: { cash: "40", card: "" },
    });
    expect(payload).not.toBeNull();
    expect(payload?.internal_note).toBeNull();
    expect(payload?.lines[0]).toMatchObject({
      unit_price: null,
      quantity: "2",
    });
    expect(payload?.payments).toEqual([
      { method: "cash", amount: "40", reference: null },
    ]);
    expect(validatePayload(JSON.parse(JSON.stringify(payload)))).not.toBeNull();
  });

  it("rejects malformed input", () => {
    expect(
      buildPayload({
        priceListId: 1,
        customerId: null,
        discount: "abc",
        internalNote: "",
        customerNote: "",
        approvalId: null,
        lines: [line()],
        payments: {},
      }),
    ).toBeNull();
    expect(
      validatePayload({ price_list_id: 1, lines: [], payments: [] }),
    ).toBeNull();
    expect(
      validatePayload({
        price_list_id: 1,
        customer_id: null,
        approval_id: null,
        discount: "0",
        internal_note: null,
        customer_note: null,
        lines: [
          {
            product_id: "x",
            unit_id: 1,
            quantity: "1",
            unit_price: null,
            line_discount: "0",
            serials: [],
          },
        ],
        payments: [],
      }),
    ).toBeNull();
  });
});

describe("live product filter", () => {
  const cable = { ...product, id: "2", name: "سلك نحاس ٣ متر", sku: "CBL-3" };
  const lamp = { ...product, id: "3", name: "لمبة إضاءة", sku: "LMP" };
  const all = [product, cable, lamp];

  it("folds Arabic digits and letter variants", () => {
    expect(foldSearch(" أضاءة ٣ ")).toBe("اضاءه 3");
  });

  it("matches every typed word in the name or code", () => {
    expect(filterProducts(all, "سلك 3").map((item) => item.id)).toEqual(["2"]);
    expect(filterProducts(all, "اضاءة").map((item) => item.id)).toEqual(["3"]);
    expect(filterProducts(all, "cbl").map((item) => item.id)).toEqual(["2"]);
    expect(filterProducts(all, "  ")).toHaveLength(3);
  });

  it("puts an exact code first", () => {
    const nail2 = { ...product, id: "4", name: "LMP holder", sku: "LMP-H" };
    expect(filterProducts([nail2, lamp], "lmp").map((item) => item.id)).toEqual(
      ["3", "4"],
    );
  });
});

describe("serials across cart lines", () => {
  const compressor = { id: "c" };
  it("lists the serials the other lines of the same item hold", () => {
    const lines = [
      { key: "a", product: compressor, serials: "SN-001\nSN-002" },
      { key: "b", product: compressor, serials: "SN-003" },
      { key: "c", product: { id: "x" }, serials: "SN-009" },
    ];
    expect(serialsOnOtherLines(lines, "b", "c")).toEqual(["SN-001", "SN-002"]);
    expect(serialsOnOtherLines(lines, "a", "c")).toEqual(["SN-003"]);
  });

  it("finds the line that repeats a serial of the same item", () => {
    expect(
      repeatedSerialLine([
        { product_id: "p", serials: ["SN-001"] },
        { kind: "service", description: "تركيب" },
        { product_id: "p", serials: ["sn-001 "] },
      ]),
    ).toBe(3);
    expect(
      repeatedSerialLine([
        { product_id: "p", serials: ["SN-001"] },
        { product_id: "q", serials: ["SN-001"] },
        { product_id: "p", serials: ["SN-002"] },
      ]),
    ).toBeNull();
    expect(repeatedSerialLine([{ product_id: "p", serials: ["A", "a"] }])).toBe(
      1,
    );
  });
});
