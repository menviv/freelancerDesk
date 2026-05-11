import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock the admin client BEFORE importing the module under test.
const cacheRows: Array<{ rate_date: string; rate_to_ils: number }> = [];
const upsertSpy = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  adminSupabase: () => ({
    from(_table: string) {
      void _table;
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        gte() {
          return this;
        },
        lte() {
          return this;
        },
        order() {
          return this;
        },
        limit() {
          return Promise.resolve({ data: cacheRows.slice(), error: null });
        },
        upsert(args: unknown) {
          upsertSpy(args);
          return Promise.resolve({ error: null });
        },
      };
    },
  }),
}));

const fetchSpy = vi.fn();
vi.stubGlobal("fetch", fetchSpy);

import { getRateToIls } from "@/lib/fx/boi";

beforeEach(() => {
  cacheRows.length = 0;
  upsertSpy.mockClear();
  fetchSpy.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const sdmxResponse = (entries: Array<[string, number]>) => ({
  data: {
    structure: {
      dimensions: {
        observation: [
          {
            id: "TIME_PERIOD",
            values: entries.map(([d]) => ({ id: d })),
          },
        ],
      },
    },
    dataSets: [
      {
        series: {
          "0:0:0:0": {
            observations: Object.fromEntries(entries.map(([, v], i) => [String(i), [v]])),
          },
        },
      },
    ],
  },
});

describe("getRateToIls", () => {
  it("returns 1 for ILS without hitting BOI", async () => {
    const r = await getRateToIls("ILS", "2026-05-08");
    expect(r.rate).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("falls back to most recent published rate before the requested date", async () => {
    // Friday 2026-05-08 published; Saturday 2026-05-09 has no publication.
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () =>
        sdmxResponse([
          ["2026-05-06", 3.7],
          ["2026-05-07", 3.71],
          ["2026-05-08", 3.72],
        ]),
    });

    const r = await getRateToIls("USD", "2026-05-09");
    expect(r.currency).toBe("USD");
    expect(r.rate).toBe(3.72);
    expect(r.effectiveDate).toBe("2026-05-08");
    expect(r.source).toBe("BOI-fallback");
    expect(upsertSpy).toHaveBeenCalledTimes(1);
  });

  it("returns BOI source when an exact-date rate exists", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () =>
        sdmxResponse([
          ["2026-05-06", 3.7],
          ["2026-05-08", 3.72],
        ]),
    });
    const r = await getRateToIls("USD", "2026-05-08");
    expect(r.rate).toBe(3.72);
    expect(r.source).toBe("BOI");
  });

  it("throws on unsupported currency", async () => {
    await expect(getRateToIls("XYZ", "2026-05-08")).rejects.toThrow(/Unsupported currency/);
  });

  it("uses cached row without hitting BOI", async () => {
    cacheRows.push({ rate_date: "2026-05-08", rate_to_ils: 3.72 });
    const r = await getRateToIls("USD", "2026-05-08");
    expect(r.rate).toBe(3.72);
    expect(r.source).toBe("BOI-cache");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
