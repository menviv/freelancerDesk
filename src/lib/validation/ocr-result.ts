import { z } from "zod";
import { Currency, IsoDate } from "./common";

/**
 * What the OCR vision pass MUST produce. The schema is enforced two ways:
 *   1. Sent to Gemini as `responseJsonSchema` — model output is constrained.
 *   2. Re-parsed with Zod after the call — never trust the model.
 */
export const OcrResultSchema = z.object({
  vendor_name: z.string().min(1).max(200).nullable(),
  vendor_business_id: z
    .string()
    .regex(/^\d{9}$/)
    .nullable(),
  doc_type: z.enum(["tax_invoice", "receipt", "tax_invoice_receipt"]).nullable(),
  doc_number: z.string().min(1).max(64).nullable(),
  doc_date: IsoDate.nullable(),
  currency: Currency.nullable(),
  subtotal: z.number().nullable(),
  vat_amount: z.number().nullable(),
  vat_rate: z.number().nullable(),
  total: z.number().nullable(),
  /** Free-form extracted text. Sanitized before any downstream LLM call. */
  raw_text: z.string().max(50_000).nullable(),
  /** Confidence the model assigns to the extraction overall (0..1). */
  confidence: z.number().min(0).max(1).nullable(),
});
export type OcrResult = z.infer<typeof OcrResultSchema>;

/**
 * JSON Schema variant of the above, in the shape Gemini's `responseJsonSchema`
 * expects (a subset of OpenAPI 3 / JSON Schema). Hand-written so we can keep
 * it deterministic and lean.
 */
export const OcrResponseJsonSchema = {
  type: "object",
  properties: {
    vendor_name: { type: "string", nullable: true },
    vendor_business_id: { type: "string", nullable: true },
    doc_type: {
      type: "string",
      enum: ["tax_invoice", "receipt", "tax_invoice_receipt"],
      nullable: true,
    },
    doc_number: { type: "string", nullable: true },
    doc_date: { type: "string", nullable: true, description: "YYYY-MM-DD" },
    currency: { type: "string", nullable: true, description: "3-letter ISO code, e.g. ILS" },
    subtotal: { type: "number", nullable: true },
    vat_amount: { type: "number", nullable: true },
    vat_rate: { type: "number", nullable: true },
    total: { type: "number", nullable: true },
    raw_text: { type: "string", nullable: true },
    confidence: { type: "number", nullable: true },
  },
  required: [
    "vendor_name",
    "vendor_business_id",
    "doc_type",
    "doc_number",
    "doc_date",
    "currency",
    "subtotal",
    "vat_amount",
    "vat_rate",
    "total",
    "raw_text",
    "confidence",
  ],
} as const;

export const CategorizationResultSchema = z.object({
  category: z.string().min(1).max(80),
  confidence: z.number().min(0).max(1),
  reasoning: z.string().max(2000).nullable(),
});
export type CategorizationResult = z.infer<typeof CategorizationResultSchema>;

export const CategorizationResponseJsonSchema = {
  type: "object",
  properties: {
    category: {
      type: "string",
      enum: [
        "software_subscription",
        "hardware",
        "office_supplies",
        "professional_services",
        "marketing",
        "travel",
        "meals",
        "telecom",
        "rent_utilities",
        "education",
        "bank_fees",
        "income_consulting",
        "income_product",
        "other",
      ],
    },
    confidence: { type: "number" },
    reasoning: { type: "string", nullable: true },
  },
  required: ["category", "confidence", "reasoning"],
} as const;
