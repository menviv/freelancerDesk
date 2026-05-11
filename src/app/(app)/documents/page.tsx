import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";

export default async function DocumentsPage() {
  const supabase = await createServerSupabase();
  const { data: docs } = await supabase
    .from("documents")
    .select("id, source, status, mime_type, uploaded_at")
    .order("uploaded_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Documents</h1>
        <Link href="/upload" className="text-sm underline">
          Upload new
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent uploads</CardTitle>
        </CardHeader>
        <CardContent>
          {!docs || docs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents yet.</p>
          ) : (
            <ul className="divide-y">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-4">
                    <span className="rounded border px-2 py-0.5 text-xs uppercase">{d.source}</span>
                    <span className="text-sm">{d.mime_type ?? "—"}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(d.uploaded_at)}
                    </span>
                    <StatusBadge status={d.status} />
                  </div>
                  <Link
                    href={`/documents/${d.id}/verify`}
                    className="text-sm text-primary underline"
                  >
                    Verify
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "verified"
      ? "bg-green-100 text-green-800"
      : status === "ocr_done"
        ? "bg-blue-100 text-blue-800"
        : status === "ocr_failed"
          ? "bg-red-100 text-red-800"
          : status === "rejected"
            ? "bg-zinc-200 text-zinc-700"
            : "bg-amber-100 text-amber-800";
  return <span className={`rounded px-2 py-0.5 text-xs ${tone}`}>{status}</span>;
}
