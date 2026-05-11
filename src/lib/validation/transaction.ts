import { z } from "zod";
import { AllocationNumber, Currency, IsoDate, Money } from "./common";
import { allocationNumberRequired } from "@/lib/tax/allocation-number";

export const TransactionDirectionSchema = z.enum(["income", "expense"]);
export const IlDocumentTypeSchema = z.enum([
  "tax_invoice",
  "receipt",
  "tax_invoice_receipt",
]);

/**
 * The user-editable transaction shape (i.e. what the verify form posts).
 * The DB derives total_ils + subtotal_ils as generated columns, so we don't
 * accept those from the client.
 */
export const TransactionInputSchema = z
  .object({
    document_id: z.string().uuid().nullable().optional(),
    direction: TransactionDirectionSchema,
    doc_type: IlDocumentTypeSchema,
    doc_number: z.string().min(1).max(64).nullable().optional(),
    doc_date: IsoDate,
    vendor_name: z.string().min(1).max(200).nullable().optional(),
    vendor_business_id: z
      .string()
      .regex(/^\d{9}$/, "Israeli business ID must be 9 digits")
      .nullable()
      .optional(),
    currency: Currency.default("ILS"),
    subtotal: Money,
    vat_amount: Money.default(0),
    vat_rate: z.number().min(0).max(100).default(18),
    total: Money,
    fx_rate: z.number().positive().nullable().optional(),
    allocation_number: AllocationNumber.nullable().optional(),
    category: z.string().max(80).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
    /** Buyer's VAT eligibility — copied from the user's profile at submit time. */
    buyer_vat_eligible: z.boolean().default(true),
  })
  .superRefine((tx, ctx) => {
    // Internal arithmetic consistency.
    if (Math.abs(tx.total - (tx.subtotal + tx.vat_amount)) > 0.05) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["total"],
        message: "Total must equal subtotal + VAT (±0.05)",
      });
    }
    // FX required for non-ILS.
    if (tx.currency !== "ILS" && (tx.fx_rate == null || tx.fx_rate <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fx_rate"],
        message: "FX rate to ILS is required for non-ILS transactions",
      });
    }
    // Allocation Number rule (date-aware, enforced at form layer too).
    const subtotalIls =
      tx.currency === "ILS" ? tx.subtotal : tx.subtotal * (tx.fx_rate ?? 0);
    const required = allocationNumberRequired({
      docDate: new Date(tx.doc_date),
      subtotalIls,
      hasVat: tx.vat_amount > 0,
      buyerVatEligible: tx.buyer_vat_eligible,
    });
    if (required && !tx.allocation_number) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["allocation_number"],
        message:
          "Allocation Number (מספר הקצאה) is required for this invoice under the 2026 Israeli tax rules.",
      });
    }
  });
export type TransactionInput = z.infer<typeof TransactionInputSchema>;
