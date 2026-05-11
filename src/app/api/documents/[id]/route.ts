import { NextResponse } from "next/server";
import { requireUserOr401 } from "@/lib/auth/guards";
import { createServerSupabase } from "@/lib/supabase/server";
import { createShortLivedDownloadUrl } from "@/lib/storage/signed-urls";

/** GET /api/documents/[id]  — returns the document metadata + a short-lived signed URL. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { user, response } = await requireUserOr401();
  if (!user) return response;

  const { id } = await context.params;
  const supabase = await createServerSupabase();
  const { data: doc, error } = await supabase
    .from("documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !doc) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const downloadUrl = await createShortLivedDownloadUrl({ storagePath: doc.storage_path });
  return NextResponse.json({ document: doc, downloadUrl, ttlSeconds: 60 });
}
