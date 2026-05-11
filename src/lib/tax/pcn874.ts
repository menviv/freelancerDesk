import iconv from "iconv-lite";
import { ilDocumentCode } from "./document-types";
import type { IlDocumentType } from "@/types/database";

/**
 * PCN874-ready CSV builder.
 *
 * The official PCN874 ("Periodic VAT Report — detailed") file format the
 * Israel Tax Authority accepts is a fixed-width text file with
 * Windows-1255 encoding and CRLF line endings. We intentionally emit a CSV
 * variant here — Israeli accounting software (Hashavshevet, Menahel,
 * RIVHIT) imports the same column set as CSV and produces the official
 * fixed-width file on its own.
 *
 * Columns the brief calls out plus the standard set those tools expect:
 *   1. Supplier BN/ID    (ח.פ / ע.מ, 9 digits)
 *   2. Document Type     (numeric IL code, see document-types.ts)
 *   3. Document Number
 *   4. Document Date     (YYYYMMDD — Israeli convention)
 *   5. Amount Pre-VAT    (ILS, 2dp)
 *   6. VAT Amount        (ILS, 2dp)
 *   7. Total             (ILS, 2dp)
 *   8. Allocation Number (מספר הקצאה, blank if not required)
 *   9. Vendor Name
 *
 * Defaults: Windows-1255 + CRLF for accounting-software compatibility.
 * Toggle to UTF-8 for human-friendly viewing.
 */

export type Pcn874Row = {
  vendor_business_id: string | null;
  doc_type: IlDocumentType;
  doc_number: string | null;
  doc_date: string; // YYYY-MM-DD
  subtotal_ils: number;
  vat_ils: number;
  total_ils: number;
  allocation_number: string | null;
  vendor_name: string | null;
};

export type Pcn874Options = {
  /** "windows-1255" (default, accounting software) or "utf-8" (human). */
  encoding?: "windows-1255" | "utf-8";
  /** "crlf" (default, accounting software) or "lf". */
  lineEnding?: "crlf" | "lf";
  /** Include a UTF-8 BOM. Ignored for windows-1255. Default false. */
  bom?: boolean;
};

const HEADERS = [
  "Supplier_BN_ID",
  "Doc_Type_Code",
  "Doc_Number",
  "Doc_Date",
  "Pre_VAT_ILS",
  "VAT_ILS",
  "Total_ILS",
  "Allocation_Number",
  "Vendor_Name",
] as const;

export function buildPcn874Csv(rows: Pcn874Row[], opts: Pcn874Options = {}): Buffer {
  const encoding = opts.encoding ?? "windows-1255";
  const lineEnd = (opts.lineEnding ?? "crlf") === "crlf" ? "\r\n" : "\n";

  const lines: string[] = [];
  lines.push(HEADERS.map(csvEscape).join(","));

  for (const r of rows) {
    lines.push(
      [
        csvEscape(r.vendor_business_id ?? ""),
        csvEscape(String(ilDocumentCode(r.doc_type))),
        csvEscape(r.doc_number ?? ""),
        csvEscape(formatIlDate(r.doc_date)),
        csvEscape(money(r.subtotal_ils)),
        csvEscape(money(r.vat_ils)),
        csvEscape(money(r.total_ils)),
        csvEscape(r.allocation_number ?? ""),
        csvEscape(r.vendor_name ?? ""),
      ].join(","),
    );
  }

  const text = lines.join(lineEnd) + lineEnd;

  if (encoding === "windows-1255") {
    return iconv.encode(text, "win1255");
  }
  const utf8 = Buffer.from(text, "utf8");
  return opts.bom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), utf8]) : utf8;
}

function csvEscape(value: string): string {
  if (value === "") return "";
  // Defensive: kill control chars (CR/LF/NUL) that could break parsing.
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[\u0000-\u001f]/g, " ");
  if (/[",\r\n]/.test(cleaned)) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
}

function money(n: number): string {
  return (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2);
}

/** YYYYMMDD — Israeli accounting convention. */
function formatIlDate(yyyyMmDd: string): string {
  return yyyyMmDd.replace(/-/g, "");
}
