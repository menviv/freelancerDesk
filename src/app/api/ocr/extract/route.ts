import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserOr401 } from "@/lib/auth/guards";
import { adminSupabase } from "@/lib/supabase/admin";
import { runOcr } from "@/lib/ai/ocr";
import { runCategorize } from "@/lib/ai/categorize";
import { sanitizeForLlm } from "@/lib/ai/sanitize";
import { rateLimit } from "@/lib/security/rate-limit";
import { audit, requestMeta } from "@/lib/security/audit";
import { serverEnv } from "@/lib/env";

const BodySchema = z.object({ document_id: z.string().uuid() });

/**
 * POST /api/ocr/extract  — runs OCR + sanitize + categorize for a document.
 *
 * Authorization:
 *   - Default: cookie-based session (user must own the document).
 *   - Internal queue: x-cron-secret header must match CRON_SECRET. The
 *     route then trusts x-internal-user-id (already validated against
 *     documents.user_id below).
 *
 * Always validates document ownership against the DB regardless of mode.
 */
export async function POST(request: Request) {
  const internal = isInternalCall(request);

  let userId: string | null = null;
  if (internal) {
    userId = request.headers.get("x-internal-user-id");
    if (!userId) return new Response("Unauthorized", { status: 401 });
  } else {
    const auth = await requireUserOr401();
    if (!auth.user) return auth.response;
    userId = auth.user.id;

    const limit = await rateLimit(`ocr:${userId}`, { limit: 20, windowMs: 60_000 });
    if (!limit.ok) {
      return new Response("Too Many Requests", {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      });
    }
  }

  const json = (await request.json().catch(() => null)) as unknown;
  const parsed = BodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = adminSupabase();
  const { data: doc, error } = await supabase
    .from("documents")
    .select("*")
    .eq("id", parsed.data.document_id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !doc) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  // Pull bytes from private bucket via service role (we already proved ownership above).
  const { data: file, error: dlErr } = await supabase.storage
    .from("documents")
    .download(doc.storage_path);
  if (dlErr || !file) {
    await supabase
      .from("documents")
      .update({ status: "ocr_failed", ocr_error: dlErr?.message ?? "download failed" })
      .eq("id", doc.id);
    return NextResponse.json({ error: "download_failed" }, { status: 500 });
  }

  let extracted;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    extracted = await runOcr({
      bytes,
      mimeType: doc.mime_type ?? "application/octet-stream",
      userId,
      documentId: doc.id,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await supabase
      .from("documents")
      .update({ status: "ocr_failed", ocr_error: msg })
      .eq("id", doc.id);
    return NextResponse.json({ error: "ocr_failed", message: msg }, { status: 502 });
  }

  // Sanitize raw text BEFORE persisting it. The DB never sees attacker-controlled text.
  const sanitized = sanitizeForLlm(extracted.result.raw_text);

  await supabase
    .from("documents")
    .update({
      status: "ocr_done",
      raw_ocr_text: sanitized.text,
      ocr_error: null,
      metadata: {
        ocr: {
          model: serverEnv().GEMINI_MODEL,
          confidence: extracted.result.confidence,
          truncated: sanitized.truncated,
          redactions: sanitized.redactions,
          extracted: extracted.result,
        },
      },
    })
    .eq("id", doc.id);

  // Best-effort categorization (don't fail the OCR on categorize errors).
  let category = null;
  try {
    const cat = await runCategorize({
      rawOcrText: sanitized.text,
      vendorName: extracted.result.vendor_name,
      totalIls: extracted.result.total,
      userId,
      documentId: doc.id,
    });
    category = cat.result;
  } catch (e) {
    console.warn("categorize failed", e);
  }

  await audit({
    user_id: userId,
    action: "ocr.extract",
    entity: "document",
    entity_id: doc.id,
    ...requestMeta(request),
    metadata: { confidence: extracted.result.confidence, category: category?.category ?? null },
  });

  return NextResponse.json({
    ok: true,
    document_id: doc.id,
    extracted: extracted.result,
    category,
  });
}

function isInternalCall(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("x-cron-secret") === secret;
}
