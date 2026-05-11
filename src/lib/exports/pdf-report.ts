import "server-only";
import PDFDocument from "pdfkit";
import type { Database } from "@/types/database";
import { formatMoney } from "@/lib/utils";

type TxRow = Database["public"]["Tables"]["transactions"]["Row"];

export type ReportSummary = {
  periodStart: string; // YYYY-MM-DD
  periodEnd: string;
  totalIncomeIls: number;
  totalExpenseIls: number;
  vatCollectedIls: number;
  vatDeductibleIls: number;
  vatDueIls: number;
  netProfitForecastIls: number;
  generatedAt: string;
};

export async function buildPdfReport(args: {
  businessName: string | null;
  businessId: string | null;
  summary: ReportSummary;
  transactions: TxRow[];
}): Promise<Buffer> {
  return await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      info: {
        Title: "FreelanceDesk — Period Report",
        Author: args.businessName ?? "FreelanceDesk",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", (err: Error) => reject(err));

    // Header.
    doc.fontSize(20).text("Accountant Package — Period Summary", { align: "left" });
    doc.moveDown(0.25);
    doc.fontSize(10).fillColor("#444").text(
      `${args.businessName ?? "(unnamed business)"}  ·  ID: ${args.businessId ?? "—"}`,
    );
    doc.text(`Period: ${args.summary.periodStart} → ${args.summary.periodEnd}`);
    doc.text(`Generated: ${args.summary.generatedAt}`);
    doc.moveDown();
    doc.fillColor("#000");

    // Totals block.
    doc.fontSize(13).text("Totals (ILS)");
    doc.moveDown(0.25);
    const rows: [string, number][] = [
      ["Gross Income", args.summary.totalIncomeIls],
      ["Total Expenses", args.summary.totalExpenseIls],
      ["VAT Collected", args.summary.vatCollectedIls],
      ["VAT Deductible", args.summary.vatDeductibleIls],
      ["VAT Due", args.summary.vatDueIls],
      ["Net Profit (forecast)", args.summary.netProfitForecastIls],
    ];
    doc.fontSize(11);
    for (const [k, v] of rows) {
      doc.text(`${k.padEnd(28, " ")} ${formatMoney(v, "ILS")}`, { continued: false });
    }
    doc.moveDown();

    // Transaction table — minimalist tabular dump.
    doc.fontSize(13).text("Transactions");
    doc.moveDown(0.25);
    doc.fontSize(9);
    doc.text(
      ["Date", "Type", "Vendor", "BN/ID", "Doc#", "Subtotal", "VAT", "Total ILS"].join("  |  "),
    );
    doc.moveDown(0.1);
    for (const t of args.transactions) {
      const line = [
        t.doc_date,
        t.direction === "income" ? "IN " : "EX ",
        truncate(t.vendor_name ?? "—", 24),
        t.vendor_business_id ?? "—",
        truncate(t.doc_number ?? "—", 16),
        Number(t.subtotal_ils).toFixed(2),
        (Number(t.vat_amount) * Number(t.fx_rate ?? 1)).toFixed(2),
        Number(t.total_ils).toFixed(2),
      ].join("  |  ");
      doc.text(line);
    }

    doc.end();
  });
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
