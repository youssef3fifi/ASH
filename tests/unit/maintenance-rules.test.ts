import { describe, expect, it } from "vitest";
import { validateBillPayload } from "../../src/modules/maintenance/payload";
import {
  canCancel,
  needsCustomerApproval,
  nextStatuses,
  partInHand,
  partOverIssued,
  previewBill,
  readyToBill,
  samePhone,
  statusNeedsReason,
} from "../../src/modules/maintenance/rules";

const uuid = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("job statuses", () => {
  it("follows the workshop flow", () => {
    expect(nextStatuses("workshop", "received")).toEqual([
      "repaired",
      "not_repaired",
      "cancelled",
    ]);
    expect(nextStatuses("workshop", "repaired")).toEqual(["under_repair"]);
    expect(nextStatuses("workshop", "delivered")).toEqual([]);
  });

  it("follows the home visit flow", () => {
    expect(nextStatuses("home", "booked")).toEqual([
      "in_progress",
      "cancelled",
    ]);
    expect(nextStatuses("home", "completed")).toEqual([]);
  });

  it("needs a reason to cancel or close without repair", () => {
    expect(statusNeedsReason("cancelled")).toBe(true);
    expect(statusNeedsReason("not_repaired")).toBe(true);
    expect(statusNeedsReason("repaired")).toBe(false);
  });

  it("lets only intake or assigning employees cancel", () => {
    expect(canCancel(new Set(["repairs.update_assigned"]))).toBe(false);
    expect(canCancel(new Set(["repairs.assign"]))).toBe(true);
  });

  it("bills finished workshop jobs and live home visits", () => {
    expect(readyToBill("workshop", "repaired")).toBe(true);
    expect(readyToBill("workshop", "under_repair")).toBe(false);
    expect(readyToBill("home", "in_progress")).toBe(true);
  });
});

describe("price approval", () => {
  it("asks only when the new price is above the quote", () => {
    expect(needsCustomerApproval(690, 500)).toBe(true);
    expect(needsCustomerApproval(400, 500)).toBe(false);
    expect(needsCustomerApproval(400, null)).toBe(false);
  });
});

describe("bill preview", () => {
  const base = { products: [], discount: 0, deposits: 0, payments: [] };

  it("leaves debt only on the repair of a mixed invoice", () => {
    const bill = previewBill({
      ...base,
      products: [80],
      repairGross: 690,
      deposits: 300,
      payments: [{ method: "cash", amount: 100 }],
    });
    expect(bill.total).toBe(770);
    expect(bill.dueNow).toBe(470);
    expect(bill.balance).toBe(370);
    expect(bill.problem).toBeUndefined();
  });

  it("refuses a payment that does not cover the products", () => {
    const bill = previewBill({
      ...base,
      products: [80],
      repairGross: 690,
      payments: [{ method: "cash", amount: 50 }],
    });
    expect(bill.problem).toBe("products_not_paid");
  });

  it("gives change from cash only", () => {
    expect(
      previewBill({
        ...base,
        repairGross: 150,
        payments: [{ method: "cash", amount: 200 }],
      }).change,
    ).toBe(50);
    expect(
      previewBill({
        ...base,
        repairGross: 150,
        payments: [{ method: "instapay", amount: 200 }],
      }).problem,
    ).toBe("overpaid");
  });

  it("refuses a deposit above the repair and a discount above the charges", () => {
    expect(
      previewBill({ ...base, repairGross: 50, deposits: 80 }).problem,
    ).toBe("deposit_exceeds_total");
    expect(
      previewBill({ ...base, repairGross: 50, discount: 60 }).problem,
    ).toBe("discount_exceeds_amount");
  });

  it("adds money without floating drift", () => {
    const bill = previewBill({
      ...base,
      products: [0.1, 0.2],
      repairGross: 0,
      payments: [{ method: "cash", amount: 0.3 }],
    });
    expect(bill.total).toBe(0.3);
    expect(bill.balance).toBe(0);
  });
});

describe("parts custody", () => {
  const part = {
    quantity_issued: 3,
    consumed: 2,
    returned: 0,
    return_pending: 1,
    damaged: 0,
    missing: 0,
  };

  it("never accounts for more than was issued", () => {
    expect(partOverIssued(part)).toBe(false);
    expect(partOverIssued({ ...part, consumed: 3 })).toBe(true);
    expect(partInHand(part)).toBe(0);
    expect(partInHand({ ...part, consumed: 1 })).toBe(1);
  });
});

describe("customers", () => {
  it("spots the same phone written differently", () => {
    expect(samePhone("0100 000 6001", "01000006001")).toBe(true);
    expect(samePhone("", "")).toBe(false);
  });
});

describe("bill payload", () => {
  it("accepts a mixed invoice and drops zero payments", () => {
    expect(
      validateBillPayload({
        labor_charge: "400",
        products: [{ product_id: uuid, quantity: "1", serials: [] }],
        parts: [{ part_id: uuid, unit_price: "120" }],
        payments: [
          { method: "cash", amount: "100" },
          { method: "card", amount: "0" },
        ],
      }),
    ).toMatchObject({
      labor_charge: 400,
      inspection_charge: 0,
      products: [{ product_id: uuid, quantity: 1, unit_price: null }],
      parts: [{ part_id: uuid, unit_price: 120 }],
      payments: [{ method: "cash", amount: 100, reference: null }],
      customer_agreed: false,
    });
  });

  it("refuses repeated methods, bad ids and bad amounts", () => {
    const payments = [
      { method: "cash", amount: "1" },
      { method: "cash", amount: "2" },
    ];
    expect(validateBillPayload({ payments })).toBeNull();
    expect(
      validateBillPayload({ parts: [{ part_id: "x", unit_price: 1 }] }),
    ).toBeNull();
    expect(validateBillPayload({ labor_charge: "-5" })).toBeNull();
    expect(
      validateBillPayload({ payments: [{ method: "gold", amount: 1 }] }),
    ).toBeNull();
  });
});

describe("visitEnd", () => {
  it("fills the hidden window end one hour after the visit time", async () => {
    const { visitEnd } = await import("@/modules/maintenance/labels");
    expect(visitEnd("10:00")).toBe("11:00");
    expect(visitEnd("09:45")).toBe("10:45");
    expect(visitEnd("23:30")).toBe("23:59:59");
  });
});
