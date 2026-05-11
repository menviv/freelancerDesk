import "server-only";
import JSZip from "jszip";
import type { Database } from "@/types/database";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildPcn874FromTransactions } from "./csv-pcn874";
import { buildPdfReport, type ReportSummary } from "./pdf-report";
import { buildFilename, extFromMime } from "./filename";

type TxRow = Database["public"]["Tables"]["transactions"]["Row"];
type DocRow = Database["public"]["Tables"]["documents"]["Row"];
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

/**
 * Build the "Accountant Package" ZIP:
 *   /report.pdf
 *   /pcn874.csv
 *   /originals/<systematic name>.<ext>
 *
 * Document bytes are pulled from the private storage bucket via the
 * service-role client AFTER the caller has confirmed the user owns each
 * transaction. The caller is responsible for that authorization.
 */

export async function buildAccountantZip(args: {
  profile: ProfileRow;
  transactions: TxRow[];
  documentsByTxId: Map<string, DocRow | null>;
  summary: ReportSummary;
}): Promise<Buffer> {
  const zip = new JSZip();

  // 1. PDF report.
  const pdf = await buildPdfReport({
    businessName: args.profile.business_name,
    businessId: args.profile.business_id,
    summary: args.summary,
    transactions: args.transactions,
  });
  zip.file("report.pdf", pdf);

  // 2. PCN874 CSV (Windows-1255 + CRLF for accounting-software compatibility).
  zip.file("pcn874.csv", buildPcn874FromTransactions(args.transactions));

  // 3. Originals (renamed YYYYMMDD_Vendor_Total_ILS.ext).
  const originals = zip.folder("originals");
  if (originals) {
    const supabase = adminSupabase();
    for (const tx of args.transactions) {
      const doc = args.documentsByTxId.get(tx.id);
      if (!doc) continue;
      const { data, error } = await supabase.storage.from("documents").download(doc.storage_path);
      if (error || !data) continue;
      const bytes = new Uint8Array(await data.arrayBuffer());
      const filename = buildFilename({
        date: tx.doc_date,
        vendor: tx.vendor_name,
        totalIls: Number(tx.total_ils),
        ext: extFromMime(doc.mime_type),
      });
      originals.file(filename, bytes);
    }
  }

  return await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
