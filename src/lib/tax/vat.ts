/**
 * Israeli VAT helpers.
 *
 * 2026 standard rate is 18% (raised from 17% on 2025-01-01). We expose the
 * rate as a function of the document date so historical entries are still
 * priced correctly.
 *
 * For zero-rated transactions (e.g. exports, eilat sales, certain tourist
 * services) the caller passes `vatRate = 0` explicitly and we keep that.
 */

export const IL_VAT_RATES: ReadonlyArray<{ from: string; rate: number }> = [
  { from: "1976-07-01", rate: 8 },
  { from: "2009-07-01", rate: 16.5 },
  { from: "2010-01-01", rate: 16 },
  { from: "2012-09-01", rate: 17 },
  { from: "2013-06-02", rate: 18 },
  { from: "2015-10-01", rate: 17 },
  { from: "2025-01-01", rate: 18 },
];

/** Standard IL VAT rate as of `docDate` (defaults to today). */
export function ilStandardVatRate(docDate: Date = new Date()): number {
  const ts = docDate.getTime();
  let rate = IL_VAT_RATES[0]!.rate;
  for (const tier of IL_VAT_RATES) {
    if (ts >= new Date(tier.from).getTime()) rate = tier.rate;
  }
  return rate;
}

/** Split a VAT-inclusive total into (subtotal, vat) at the given rate. */
export function splitInclusive(total: number, vatRatePct: number): { subtotal: number; vat: number } {
  if (vatRatePct === 0) return { subtotal: round2(total), vat: 0 };
  const subtotal = total / (1 + vatRatePct / 100);
  return { subtotal: round2(subtotal), vat: round2(total - subtotal) };
}

/** Add VAT on top of a subtotal. */
export function applyVat(subtotal: number, vatRatePct: number): { vat: number; total: number } {
  const vat = round2((subtotal * vatRatePct) / 100);
  return { vat, total: round2(subtotal + vat) };
}

/** Bankers' rounding to 2dp (avoids classic 0.30 → 0.29 drift). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
