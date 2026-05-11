import { ExportsClient } from "./exports-client";

export default function ExportsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Exports</h1>
      <p className="text-sm text-muted-foreground">
        Generate the &ldquo;Accountant Package&rdquo; — a single ZIP containing a PDF summary,
        a PCN874-ready CSV (Windows-1255 + CRLF), and every original document renamed
        <code className="mx-1 rounded bg-muted px-1 py-0.5 text-xs">YYYYMMDD_Vendor_Total_ILS.ext</code>
        for your accountant.
      </p>
      <ExportsClient />
    </div>
  );
}
