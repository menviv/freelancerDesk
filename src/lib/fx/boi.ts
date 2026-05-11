import "server-only";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * Bank of Israel FX engine.
 *
 * Endpoint: SDMX-JSON, no API key required.
 *   https://edge.boi.org.il/FusionEdgeServer/sdmx/v2/data/dataflow/BOI.STATISTICS/EXR/...
 *
 * BOI publishes representative rates only on currency business days
 * (Monday–Friday afternoons, skipping Israeli holidays). For an arbitrary
 * invoice date we therefore walk backwards up to 7 calendar days to find
 * the most recent published rate (this matches accountant practice).
 *
 * Resolved rates are cached in `fx_rates` so we never re-hit BOI for a date
 * we've already resolved. We DO NOT cache "fall-back" assignments — only
 * the original BOI publication date is cached, and the fallback is computed
 * deterministically on the fly.
 */

const BOI_BASE =
  "https://edge.boi.org.il/FusionEdgeServer/sdmx/v2/data/dataflow/BOI.STATISTICS/EXR/1.0";

export type FxLookup = {
  /** The currency you asked about. */
  currency: string;
  /** The date you asked about. */
  requestedDate: string; // YYYY-MM-DD
  /** The date whose rate is actually being applied (≤ requestedDate). */
  effectiveDate: string;
  rate: number;
  source: "BOI" | "BOI-cache" | "BOI-fallback";
};

const SUPPORTED = new Set(["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "SEK", "NOK", "DKK"]);

export async function getRateToIls(currency: string, isoDate: string): Promise<FxLookup> {
  const cur = currency.toUpperCase();
  if (cur === "ILS") {
    return { currency: "ILS", requestedDate: isoDate, effectiveDate: isoDate, rate: 1, source: "BOI" };
  }
  if (!SUPPORTED.has(cur)) {
    throw new Error(`Unsupported currency: ${cur}`);
  }

  // 1) Try cache for exact date or any earlier date within 7 days.
  const cached = await readCacheWithFallback(cur, isoDate);
  if (cached) return cached;

  // 2) Hit BOI for a 14-day window ending at the requested date and pick
  //    the most recent published value ≤ requested.
  const startDate = shiftDays(isoDate, -14);
  const endDate = isoDate;
  const observations = await fetchBoiObservations(cur, startDate, endDate);
  if (observations.length === 0) {
    throw new Error(
      `BOI returned no published rates for ${cur} between ${startDate} and ${endDate}`,
    );
  }
  // observations sorted ascending by date; pick the latest ≤ requested.
  const eligible = observations.filter((o) => o.date <= isoDate);
  const pick = eligible.length > 0 ? eligible[eligible.length - 1]! : observations[observations.length - 1]!;

  // 3) Persist exact pub-date → rate. Fallback is recomputed each call.
  await adminSupabase()
    .from("fx_rates")
    .upsert(
      { rate_date: pick.date, currency: cur, rate_to_ils: pick.rate, source: "BOI" },
      { onConflict: "rate_date,currency" },
    );

  return {
    currency: cur,
    requestedDate: isoDate,
    effectiveDate: pick.date,
    rate: pick.rate,
    source: pick.date === isoDate ? "BOI" : "BOI-fallback",
  };
}

async function readCacheWithFallback(cur: string, isoDate: string): Promise<FxLookup | null> {
  const earliest = shiftDays(isoDate, -7);
  const { data, error } = await adminSupabase()
    .from("fx_rates")
    .select("rate_date, rate_to_ils")
    .eq("currency", cur)
    .gte("rate_date", earliest)
    .lte("rate_date", isoDate)
    .order("rate_date", { ascending: false })
    .limit(1);
  if (error || !data || data.length === 0) return null;
  const row = data[0]!;
  return {
    currency: cur,
    requestedDate: isoDate,
    effectiveDate: row.rate_date,
    rate: Number(row.rate_to_ils),
    source: row.rate_date === isoDate ? "BOI-cache" : "BOI-fallback",
  };
}

type Obs = { date: string; rate: number };

async function fetchBoiObservations(
  currency: string,
  startDate: string,
  endDate: string,
): Promise<Obs[]> {
  // SDMX key for representative rates: ./RER_<CCY>/OF00 — the "RER_<CCY>" part
  // is the series, OF00 is the "official representative" rate type.
  const key = `RER_${currency}/OF00`;
  const url =
    `${BOI_BASE}/${key}` +
    `?startperiod=${startDate}&endperiod=${endDate}&format=sdmx-json&detail=dataonly`;

  const res = await fetch(url, {
    headers: { accept: "application/json" },
    // BOI sometimes responds slowly; cap to 8s.
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`BOI fetch failed: ${res.status} ${res.statusText}`);

  const json = (await res.json()) as unknown;
  return parseSdmxJson(json);
}

/**
 * Minimal SDMX-JSON parser. We extract the time dimension and observations
 * for the single series we requested. The shape is documented at
 *   https://sdmx.org/?page_id=5008
 */
function parseSdmxJson(payload: unknown): Obs[] {
  if (typeof payload !== "object" || !payload) return [];
  const root = payload as Record<string, unknown>;
  const data = root["data"] as Record<string, unknown> | undefined;
  if (!data) return [];

  const dataSets = (data["dataSets"] ?? []) as Array<Record<string, unknown>>;
  const structure = data["structure"] as Record<string, unknown> | undefined;
  if (!structure || dataSets.length === 0) return [];

  const dims = (structure["dimensions"] as Record<string, unknown>) ?? {};
  const obsDims = (dims["observation"] ?? []) as Array<Record<string, unknown>>;
  const timeDim = obsDims.find((d) => d["id"] === "TIME_PERIOD") ?? obsDims[0];
  if (!timeDim) return [];
  const times = ((timeDim["values"] ?? []) as Array<Record<string, unknown>>).map(
    (v) => String(v["id"] ?? v["name"] ?? ""),
  );

  const series = (dataSets[0]?.["series"] ?? {}) as Record<string, unknown>;
  const firstSeriesKey = Object.keys(series)[0];
  if (!firstSeriesKey) return [];
  const obs = ((series[firstSeriesKey] as Record<string, unknown>)["observations"] ??
    {}) as Record<string, unknown[]>;

  const result: Obs[] = [];
  for (const [idx, vals] of Object.entries(obs)) {
    const date = times[Number(idx)];
    const rate = Number((vals as unknown[])[0]);
    if (date && Number.isFinite(rate) && rate > 0) result.push({ date, rate });
  }
  result.sort((a, b) => (a.date < b.date ? -1 : 1));
  return result;
}

function shiftDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
