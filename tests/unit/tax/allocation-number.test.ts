import { describe, expect, it } from "vitest";
import {
  allocationNumberRequired,
  allocationNumberThreshold,
} from "@/lib/tax/allocation-number";

describe("allocationNumberThreshold", () => {
  it("is 10,000 ex-VAT before 2026-06-01", () => {
    expect(allocationNumberThreshold(new Date("2026-05-31"))).toBe(10_000);
  });
  it("is 5,000 ex-VAT from 2026-06-01", () => {
    expect(allocationNumberThreshold(new Date("2026-06-01"))).toBe(5_000);
    expect(allocationNumberThreshold(new Date("2026-12-31"))).toBe(5_000);
  });
  it("respects an explicit cutover override", () => {
    const cutover = new Date("2027-01-01");
    expect(allocationNumberThreshold(new Date("2026-12-31"), cutover)).toBe(10_000);
    expect(allocationNumberThreshold(new Date("2027-01-01"), cutover)).toBe(5_000);
  });
});

describe("allocationNumberRequired", () => {
  const base = {
    docDate: new Date("2026-05-15"),
    subtotalIls: 12_000,
    hasVat: true,
    buyerVatEligible: true,
  };

  it("requires AN above 10k before 2026-06-01", () => {
    expect(allocationNumberRequired(base)).toBe(true);
  });

  it("does NOT require AN at or below 10k", () => {
    expect(allocationNumberRequired({ ...base, subtotalIls: 10_000 })).toBe(false);
    expect(allocationNumberRequired({ ...base, subtotalIls: 9_999 })).toBe(false);
  });

  it("requires AN above 5k from 2026-06-01", () => {
    expect(
      allocationNumberRequired({ ...base, docDate: new Date("2026-06-01"), subtotalIls: 5_001 }),
    ).toBe(true);
    expect(
      allocationNumberRequired({ ...base, docDate: new Date("2026-06-01"), subtotalIls: 5_000 }),
    ).toBe(false);
  });

  it("does NOT require AN if buyer is not VAT-eligible", () => {
    expect(allocationNumberRequired({ ...base, buyerVatEligible: false })).toBe(false);
  });

  it("does NOT require AN if invoice has no VAT", () => {
    expect(allocationNumberRequired({ ...base, hasVat: false })).toBe(false);
  });

  it("does NOT require AN for non-positive subtotals", () => {
    expect(allocationNumberRequired({ ...base, subtotalIls: 0 })).toBe(false);
    expect(allocationNumberRequired({ ...base, subtotalIls: -1 })).toBe(false);
  });

  it("respects an explicit cutover override", () => {
    expect(
      allocationNumberRequired({
        ...base,
        docDate: new Date("2026-06-15"),
        subtotalIls: 6_000,
        cutover: new Date("2027-01-01"),
      }),
    ).toBe(false);
  });
});
