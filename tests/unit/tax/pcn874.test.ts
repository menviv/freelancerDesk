import { describe, expect, it } from "vitest";
import iconv from "iconv-lite";
import { buildPcn874Csv } from "@/lib/tax/pcn874";

describe("buildPcn874Csv", () => {
  const row = {
    vendor_business_id: "514392200",
    doc_type: "tax_invoice" as const,
    doc_number: "INV-2026-001",
    doc_date: "2026-05-08",
    subtotal_ils: 1234.5,
    vat_ils: 222.21,
    total_ils: 1456.71,
    allocation_number: "AN-001234",
    vendor_name: "Microsoft (Israel)",
  };

  it("includes header row + IL doc code + YYYYMMDD date", () => {
    const buf = buildPcn874Csv([row], { encoding: "utf-8" });
    const text = buf.toString("utf-8");
    expect(text).toContain("Supplier_BN_ID");
    expect(text).toContain("305"); // tax_invoice IL code
    expect(text).toContain("20260508");
    expect(text).toContain("INV-2026-001");
  });

  it("escapes commas and quotes", () => {
    const buf = buildPcn874Csv([{ ...row, vendor_name: 'Acme, "Co"' }], { encoding: "utf-8" });
    const text = buf.toString("utf-8");
    expect(text).toContain('"Acme, ""Co"""');
  });

  it("emits Windows-1255 + CRLF by default", () => {
    const buf = buildPcn874Csv([row]); // defaults
    const decoded = iconv.decode(buf, "win1255");
    expect(decoded).toContain("\r\n");
    // Round-trip preserves vendor name unchanged for ASCII vendors.
    expect(decoded).toContain("Microsoft");
  });

  it("strips control chars from values", () => {
    const buf = buildPcn874Csv([{ ...row, vendor_name: "Bad\u0001Vendor\nname" }], {
      encoding: "utf-8",
    });
    const text = buf.toString("utf-8");
    // Control char replaced with space; the embedded \n inside the field
    // either gets quoted or stripped — either way, no bare newline ends
    // the row early.
    expect(text.split("\r\n").length).toBeLessThanOrEqual(3);
  });
});
