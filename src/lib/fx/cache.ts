import "server-only";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * Read-through cache helpers. The BOI fetcher writes to fx_rates directly;
 * this module only exposes a couple of conveniences for non-BOI callers
 * (e.g. tests, exports re-printing historical rates).
 */

export async function readCachedRate(currency: string, isoDate: string): Promise<number | null> {
  const { data, error } = await adminSupabase()
    .from("fx_rates")
    .select("rate_to_ils")
    .eq("currency", currency.toUpperCase())
    .eq("rate_date", isoDate)
    .maybeSingle();
  if (error || !data) return null;
  return Number(data.rate_to_ils);
}
