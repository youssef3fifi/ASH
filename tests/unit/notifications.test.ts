import { describe, expect, it } from "vitest";
import {
  notificationText,
  notificationTitle,
  notificationTitles,
} from "../../src/modules/notifications/labels";

// Mirrors notifications_unread_once: one unread row per recipient, kind and record.
function deliver(
  store: { recipient: string; kind: string; record: string; read: boolean }[],
  note: { recipient: string; kind: string; record: string },
) {
  if (
    store.some(
      (row) =>
        !row.read &&
        row.recipient === note.recipient &&
        row.kind === note.kind &&
        row.record === note.record,
    )
  )
    return false;
  store.push({ ...note, read: false });
  return true;
}

describe("notification dedupe while unread", () => {
  it("keeps one unread notification per record and allows a new one after reading", () => {
    const store: {
      recipient: string;
      kind: string;
      record: string;
      read: boolean;
    }[] = [];
    const note = { recipient: "u1", kind: "low_stock", record: "p1" };
    expect(deliver(store, note)).toBe(true);
    expect(deliver(store, note)).toBe(false);
    expect(deliver(store, { ...note, recipient: "u2" })).toBe(true);
    store[0].read = true;
    expect(deliver(store, note)).toBe(true);
    expect(store.filter((row) => row.recipient === "u1")).toHaveLength(2);
  });
});

describe("notification text", () => {
  it("has an Arabic title for every kind", () => {
    expect(Object.keys(notificationTitles)).toHaveLength(18);
    expect(notificationTitle("unknown")).toBe("تنبيه");
  });

  it("writes amounts and quantities in Arabic digits", () => {
    const text = notificationText("cost_increase", {
      product: "شاحن",
      previous: 40,
      cost: 50,
      percent: 25,
      invoice: 7,
    });
    expect(text).toContain("شاحن");
    expect(text).toContain("٢٥");
    expect(text).toContain("٧");
    expect(text).not.toMatch(/[0-9]/);
  });

  it("says shortage or surplus for a drawer difference", () => {
    expect(
      notificationText("cash_discrepancy", {
        stage: "closing",
        difference: -20,
        shift: 3,
        cashier: "منى",
      }),
    ).toContain("عجز");
    expect(
      notificationText("cash_discrepancy", {
        stage: "opening",
        difference: 5,
        shift: 3,
        cashier: "منى",
      }),
    ).toContain("زيادة");
  });

  it("survives missing details", () => {
    expect(() => notificationText("repair_ready", {})).not.toThrow();
    expect(notificationText("count_difference", {})).toContain("الجرد");
  });
});
