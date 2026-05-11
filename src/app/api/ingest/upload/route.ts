import { NextResponse } from "next/server";
import { requireUserOr401 } from "@/lib/auth/guards";
import { rateLimit } from "@/lib/security/rate-limit";
import { audit, requestMeta } from "@/lib/security/audit";
import { adminSupabase } from "@/lib/supabase/admin";
import { createSignedUploadUrl } from "@/lib/storage/signed-urls";
import { UploadInitSchema } from "@/lib/validation/upload";

/**
 * POST /api/ingest/upload  — initiates a signed upload.
 *
 * Body (Zod-validated): UploadInitSchema
 * Returns: { documentId, storagePath, signedUrl, token }
 *
 * Client uploads directly to Supabase Storage using the signed URL — bytes
 * never traverse our app server. Once the upload completes the client posts
 * to /api/ingest/upload/complete with the documentId.
 */
export async function POST(request: Request) {
  const { user, response } = await requireUserOr401();
  if (!user) return response;

  const limit = await rateLimit(`ingest:${user.id}`, { limit: 30, windowMs: 60_000 });
  if (!limit.ok) {
    return new Response("Too Many Requests", {
      status: 429,
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }

  const json = (await request.json().catch(() => null)) as unknown;
  const parsed = UploadInitSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const ext = mimeToExt(parsed.data.mime_type);
  const documentId = crypto.randomUUID();
  const storagePath = `${user.id}/${documentId}.${ext}`;

  const supabase = adminSupabase();
  const { error: insertErr } = await supabase.from("documents").insert({
    id: documentId,
    user_id: user.id,
    source: parsed.data.source,
    storage_path: storagePath,
    mime_type: parsed.data.mime_type,
    file_hash: parsed.data.sha256,
    file_size_bytes: parsed.data.size_bytes,
    status: "pending_ocr",
  });
  if (insertErr) {
    if (insertErr.code === "23505") {
      // Duplicate hash — same file, same user. Surface a stable response so
      // the client can navigate to the existing document.
      return NextResponse.json({ error: "duplicate", code: insertErr.code }, { status: 409 });
    }
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  const signed = await createSignedUploadUrl({ storagePath });

  await audit({
    user_id: user.id,
    action: "ingest.upload.init",
    entity: "document",
    entity_id: documentId,
    ...requestMeta(request),
    metadata: {
      mime: parsed.data.mime_type,
      size: parsed.data.size_bytes,
      source: parsed.data.source,
    },
  });

  return NextResponse.json({
    documentId,
    storagePath,
    signedUrl: signed.url,
    token: signed.token,
  });
}

function mimeToExt(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/heic":
      return "heic";
    case "image/heif":
      return "heif";
    case "application/pdf":
      return "pdf";
    default:
      return "bin";
  }
}
