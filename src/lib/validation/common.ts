import { z } from "zod";

/** ISO 4217 alpha-3 currency code. */
export const Currency = z
  .string()
  .length(3)
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code");

/** YYYY-MM-DD date string (the wire format we use everywhere). */
export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

/**
 * Israeli business identifier (ח.פ for companies, ע.מ for self-employed,
 * ת.ז for individuals). 9 digits, with the standard ID-check-digit (Luhn-ish)
 * algorithm. Optional fields use this as a refinement, not a base type, so
 * the form can keep accepting partial input as the user types.
 */
export const IsraeliBusinessId = z
  .string()
  .regex(/^\d{9}$/, "Israeli business ID must be 9 digits")
  .refine(isValidIsraeliId, "Invalid Israeli business ID checksum");

export function isValidIsraeliId(id: string): boolean {
  if (!/^\d{9}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let digit = Number(id[i]) * ((i % 2) + 1);
    if (digit > 9) digit -= 9;
    sum += digit;
  }
  return sum % 10 === 0;
}

/** Money: 2 decimal places, ≥ 0, ≤ 100M. */
export const Money = z
  .number()
  .finite()
  .nonnegative()
  .max(100_000_000, "Amount exceeds the per-row safety cap");

/** Allocation Number (מספר הקצאה) — alphanumeric, 6–20 chars. */
export const AllocationNumber = z
  .string()
  .regex(/^[A-Za-z0-9-]{6,20}$/, "Allocation number must be 6-20 alphanumeric characters");
