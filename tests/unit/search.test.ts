import { describe, expect, it } from "vitest";
import {
  foldSearch,
  fuzzyFilter,
  searchScore,
  suggest,
} from "../../src/lib/search";

describe("forgiving search", () => {
  it("folds letter variants, diacritics and digits like the database", () => {
    expect(foldSearch("أحمد مُحمّد الكبيرة ١٢٣ إبراهيم")).toBe(
      "احمد محمد الكبيره 123 ابراهيم",
    );
    expect(foldSearch("  مسئول   ـــشارب ")).toBe("مسيول شارب");
  });

  it("matches partial words in any order", () => {
    expect(searchScore("شار حصان", "كمبروسر شارب 1.5 حصان")).toBeGreaterThan(0);
    expect(searchScore("كمب", "كمبروسر شارب")).toBe(3);
  });

  it("forgives one typo, two in long words, never in numbers", () => {
    expect(searchScore("كمبرسور", "كمبروسر تكييف")).toBe(1);
    expect(searchScore("تكيف", "كمبروسر تكييف")).toBe(1);
    expect(searchScore("مروه", "مروة إبراهيم")).toBe(3);
    expect(searchScore("ثلاجه", "كمبروسر شارب")).toBe(0);
    expect(searchScore("01012", "ahmed 01099")).toBe(0);
    expect(searchScore("ابو", "اب")).toBe(0);
    expect(searchScore("فلتر ميه", "فلتر مياه تجربة")).toBe(2);
    expect(searchScore("ميه", "منها")).toBe(0);
  });

  it("ranks better matches first and keeps order on ties", () => {
    const items = ["فلتر مياه", "كمبروسر شارب", "شاحن", "كمبرسور ال جي"];
    expect(fuzzyFilter(items, "كمبروسر", (item) => item)).toEqual([
      "كمبروسر شارب",
      "كمبرسور ال جي",
    ]);
    expect(fuzzyFilter(items, " ", (item) => item)).toHaveLength(4);
  });

  it("suggests distinct names, not what is already typed", () => {
    expect(suggest(["شارب", "شارب", "شاحن", "فلتر"], "شا")).toEqual([
      "شارب",
      "شاحن",
    ]);
    expect(suggest(["شارب"], "شارب")).toEqual([]);
  });
});
