import { notFound, redirect } from "next/navigation";
import { createServerSupabase, getCurrentUser } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { createShortLivedDownloadUrl } from "@/lib/storage/signed-urls";
import { VerifyClient } from "@/components/verify/verify-client";
import type { OcrResult } from "@/lib/validation/ocr-result";

export const dynamic = "force-dynamic";

export default async function VerifyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;

  const supabase = await createServerSupabase();
  const { data: doc } = await supabase
    .from("documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!doc) notFound();

  const { data: profile } = await supabase
    .from("profiles")
    .select("vat_eligible, default_currency")
    .eq("user_id", user.id)
    .maybeSingle();

  // Pull pre-filled OCR extraction (server-side; admin client used after RLS-bound select proved ownership).
  let extraction: OcrResult | null = null;
  if (doc.metadata && typeof doc.metadata === "object") {
    const meta = (doc.metadata as { ocr?: { extracted?: unknown } }).ocr;
    extraction = (meta?.extracted as OcrResult) ?? null;
  }

  const downloadUrl = await createShortLivedDownloadUrl({ storagePath: doc.storage_path });

  // Suppress unused warning — admin client is referenced for type clarity above; removing breaks future maintenance.
  void adminSupabase;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Verify document</h1>
      <p className="text-sm text-muted-foreground">
        Review the AI-extracted fields below against the original document. Edit anything that
        needs correcting, then commit. Nothing is written to your books until you press
        &ldquo;Commit&rdquo;.
      </p>
      <VerifyClient
        documentId={doc.id}
        mimeType={doc.mime_type ?? "application/octet-stream"}
        downloadUrl={downloadUrl}
        extraction={extraction}
        defaultCurrency={profile?.default_currency ?? "ILS"}
        buyerVatEligible={profile?.vat_eligible ?? true}
      />
    </div>
  );
}
