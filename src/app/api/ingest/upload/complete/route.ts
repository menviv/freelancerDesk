import { NextResponse } from "next/server";
import { requireUserOr401 } from "@/lib/auth/guards";
import { adminSupabase } from "@/lib/supabase/admin";
import { audit, requestMeta } from "@/lib/security/audit";
import { UploadCompleteSchema } from "@/lib/validation/upload";
import { rateLimit } from "@/lib/security/rate-limit";

/**
 * POST /api/ingest/upload/complete  — flips the document into the OCR queue
 * after the client confirms the storage upload finished. The actual OCR call
 * is fired here (synchronously for now; production would push to a queue).
 *
 * The route is idempotent: calling twice on the same document is a no-op.
 */
export async function POST(request: Request) {
  const { user, response } = await requireUserOr401();
  if (!user) return response;

  const limit = await rateLimit(`ingest-complete:${user.id}`, { limit: 30, windowMs: 60_000 });
  if (!limit.ok) return new Response("Too Many Requests", { status: 429 });

  const json = (await request.json().catch(() => null)) as unknown;
  const parsed = UploadCompleteSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = adminSupabase();
  const { data: doc, error } = await supabase
    .from("documents")
    .select("*")
    .eq("id", parsed.data.document_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !doc) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (doc.status !== "pending_ocr") {
    return NextResponse.json({ ok: true, status: doc.status }); // idempotent
  }

  await audit({
    user_id: user.id,
    action: "ingest.upload.complete",
    entity: "document",
    entity_id: doc.id,
    ...requestMeta(request),
  });

  // Fire OCR async — the verify UI polls /api/documents/[id] until status flips.
  // We intentionally do NOT await; long-running work belongs in a queue.
  void enqueueOcr(doc.id, user.id).catch((e) => console.warn("ocr-enqueue failed", e));

  return NextResponse.json({ ok: true, status: "ocr_queued" });
}

async function enqueueOcr(documentId: string, userId: string) {
  // Indirection: in production this posts to a queue (Supabase Functions,
  // Inngest, QStash). For the scaffold we call the OCR route directly.
  const url = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/ocr/extract`;
  await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-user-id": userId, // see /api/ocr/extract route header check
      ...(process.env.CRON_SECRET ? { "x-cron-secret": process.env.CRON_SECRET } : {}),
    },
    body: JSON.stringify({ document_id: documentId }),
  }).catch((e) => console.warn("ocr fetch failed", e));
}
