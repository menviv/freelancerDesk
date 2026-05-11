import type { Database } from "@/types/database";
import { buildPcn874Csv, type Pcn874Row } from "@/lib/tax/pcn874";

type TxRow = Database["public"]["Tables"]["transactions"]["Row"];

export function transactionsToPcn874Rows(txns: TxRow[]): Pcn874Row[] {
  return txns.map((t) => ({
    vendor_business_id: t.vendor_business_id,
    doc_type: t.doc_type,
    doc_number: t.doc_number,
    doc_date: t.doc_date,
    subtotal_ils: Number(t.subtotal_ils),
    vat_ils: Number(t.vat_amount) * Number(t.fx_rate ?? 1),
    total_ils: Number(t.total_ils),
    allocation_number: t.allocation_number,
    vendor_name: t.vendor_name,
  }));
}

export function buildPcn874FromTransactions(txns: TxRow[]): Buffer {
  return buildPcn874Csv(transactionsToPcn874Rows(txns), {
    encoding: "windows-1255",
    lineEnding: "crlf",
  });
}
