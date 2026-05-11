import { describe, expect, it } from "vitest";
import { buildFilename, extFromMime } from "@/lib/exports/filename";

describe("buildFilename", () => {
  it("produces YYYYMMDD_Vendor_Total_ILS.ext", () => {
    expect(
      buildFilename({ date: "2026-05-08", vendor: "Microsoft Israel", totalIls: 1456.71, ext: "pdf" }),
    ).toBe("20260508_MicrosoftIsrael_1457_ILS.pdf");
  });

  it("strips diacritics and non-ASCII", () => {
    expect(
      buildFilename({ date: "2026-01-31", vendor: "חברת אבי בע\"מ", totalIls: 200, ext: "jpg" }),
    ).toMatch(/^20260131_(Unknown|.*)_200_ILS\.jpg$/);
  });

  it("falls back to Unknown when vendor is missing", () => {
    expect(buildFilename({ date: "2026-01-31", vendor: null, totalIls: 5, ext: "png" })).toBe(
      "20260131_Unknown_5_ILS.png",
    );
  });
});

describe("extFromMime", () => {
  it("maps known mimes", () => {
    expect(extFromMime("application/pdf")).toBe("pdf");
    expect(extFromMime("image/jpeg")).toBe("jpg");
    expect(extFromMime("image/heic")).toBe("heic");
  });
  it("falls back to bin", () => {
    expect(extFromMime("application/x-weird")).toBe("bin");
    expect(extFromMime(null)).toBe("bin");
  });
});
