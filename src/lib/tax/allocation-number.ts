/**
 * Israeli "Allocation Number" (מספר הקצאה) requirement.
 *
 * Source: Israel Tax Authority CTC reform (חוק ההסדרים).
 * Confirmed thresholds (May 2026):
 *   - until 2026-06-01: required when subtotal (ex-VAT) > ₪10,000
 *   - from  2026-06-01: required when subtotal (ex-VAT) > ₪5,000
 *
 * The rule applies only to invoices that:
 *   1. include VAT, AND
 *   2. are issued to a buyer who is entitled to deduct input VAT.
 *
 * The cutover date is environment-overridable via
 * IL_ALLOCATION_THRESHOLD_CUTOVER for testing/staging.
 */

export type AllocationContext = {
  /** Document date (the date the invoice was issued). */
  docDate: Date;
  /** Subtotal in ILS, EXCLUDING VAT. */
  subtotalIls: number;
  /** True if the invoice includes any VAT amount > 0. */
  hasVat: boolean;
  /** True if the buyer (us, by default) can deduct input VAT. */
  buyerVatEligible: boolean;
  /** Optional explicit cutover override (defaults to env or 2026-06-01). */
  cutover?: Date;
};

const DEFAULT_CUTOVER = "2026-06-01";

function cutoverDate(override?: Date): Date {
  if (override) return override;
  const fromEnv =
    typeof process !== "undefined" ? process.env.IL_ALLOCATION_THRESHOLD_CUTOVER : undefined;
  return new Date(fromEnv ?? DEFAULT_CUTOVER);
}

/** Returns the threshold (ex-VAT, ILS) above which an Allocation Number is required. */
export function allocationNumberThreshold(docDate: Date, override?: Date): number {
  return docDate >= cutoverDate(override) ? 5_000 : 10_000;
}

/** Whether the given transaction context requires an Allocation Number. */
export function allocationNumberRequired(ctx: AllocationContext): boolean {
  if (!ctx.buyerVatEligible) return false;
  if (!ctx.hasVat) return false;
  if (!Number.isFinite(ctx.subtotalIls) || ctx.subtotalIls <= 0) return false;
  return ctx.subtotalIls > allocationNumberThreshold(ctx.docDate, ctx.cutover);
}
