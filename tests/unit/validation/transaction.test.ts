import { describe, expect, it } from "vitest";
import { TransactionInputSchema } from "@/lib/validation/transaction";

const baseExpense = {
  direction: "expense" as const,
  doc_type: "tax_invoice" as const,
  doc_date: "2026-05-08",
  currency: "ILS",
  subtotal: 1000,
  vat_amount: 180,
  vat_rate: 18,
  total: 1180,
  buyer_vat_eligible: true,
};

describe("TransactionInputSchema", () => {
  it("accepts a clean ILS invoice", () => {
    const r = TransactionInputSchema.safeParse(baseExpense);
    expect(r.success).toBe(true);
  });

  it("rejects when total != subtotal + vat", () => {
    const r = TransactionInputSchema.safeParse({ ...baseExpense, total: 1200 });
    expect(r.success).toBe(false);
  });

  it("requires fx_rate for non-ILS", () => {
    const r = TransactionInputSchema.safeParse({
      ...baseExpense,
      currency: "USD",
      fx_rate: undefined,
    });
    expect(r.success).toBe(false);
  });

  it("requires Allocation Number above 10k ex-VAT before 2026-06-01", () => {
    const r = TransactionInputSchema.safeParse({
      ...baseExpense,
      subtotal: 11_000,
      vat_amount: 1_980,
      total: 12_980,
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      const msg = r.error.issues.find((i) => i.path[0] === "allocation_number")?.message ?? "";
      expect(msg).toMatch(/Allocation Number/i);
    }
  });

  it("does NOT require Allocation Number when total is below threshold", () => {
    const r = TransactionInputSchema.safeParse({
      ...baseExpense,
      subtotal: 9_000,
      vat_amount: 1_620,
      total: 10_620,
    });
    expect(r.success).toBe(true);
  });

  it("requires AN above 5k from 2026-06-01", () => {
    const r = TransactionInputSchema.safeParse({
      ...baseExpense,
      doc_date: "2026-06-01",
      subtotal: 6_000,
      vat_amount: 1_080,
      total: 7_080,
    });
    expect(r.success).toBe(false);
  });
});
