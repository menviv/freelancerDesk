import { describe, expect, it } from "vitest";
import { applyVat, ilStandardVatRate, splitInclusive } from "@/lib/tax/vat";

describe("ilStandardVatRate", () => {
  it("returns 17 before 2025-01-01", () => {
    expect(ilStandardVatRate(new Date("2024-12-31"))).toBe(17);
  });
  it("returns 18 from 2025-01-01 onward", () => {
    expect(ilStandardVatRate(new Date("2025-01-01"))).toBe(18);
    expect(ilStandardVatRate(new Date("2026-05-11"))).toBe(18);
  });
});

describe("applyVat", () => {
  it("adds 18% to a subtotal", () => {
    expect(applyVat(100, 18)).toEqual({ vat: 18, total: 118 });
  });
  it("handles zero-rated", () => {
    expect(applyVat(250, 0)).toEqual({ vat: 0, total: 250 });
  });
});

describe("splitInclusive", () => {
  it("splits a 118 inclusive total at 18%", () => {
    const r = splitInclusive(118, 18);
    expect(r.subtotal).toBe(100);
    expect(r.vat).toBe(18);
  });
  it("survives rounding edge cases", () => {
    const r = splitInclusive(117.99, 18);
    expect(r.subtotal + r.vat).toBeCloseTo(117.99, 2);
  });
});
