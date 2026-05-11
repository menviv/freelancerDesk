import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { defaultGmailFetcher } from "@/lib/gmail/fetcher";
import { serverEnv } from "@/lib/env";

/**
 * POST /api/ingest/gmail  — cron route. For each user with a Gmail
 * integration, fetch new attachments from the configured label and ingest
 * them as documents with source='gmail'.
 *
 * Secured by:
 *   - x-vercel-cron header (Vercel Cron) OR
 *   - x-cron-secret matching CRON_SECRET (self-hosted)
 *
 * The actual fetcher is injected behind GmailFetcher; the default scaffold
 * implementation is a no-op so the route is safe to wire to production cron
 * before the real Google Gmail API client is built.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });

  const env = serverEnv();
  if (!env.GMAIL_TOKEN_ENC_KEY) {
    return NextResponse.json({ ok: false, reason: "GMAIL_TOKEN_ENC_KEY not set" });
  }

  const supabase = adminSupabase();
  const { data: integrations, error } = await supabase
    .from("gmail_integrations")
    .select("user_id, encrypted_refresh_token, label_filter, last_message_id, last_sync_at");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const fetcher = defaultGmailFetcher();
  const summary: Array<{ user_id: string; ingested: number }> = [];

  for (const i of integrations ?? []) {
    const { data: plain, error: decErr } = await supabase.rpc("decrypt_refresh_token" as never, {
      ciphertext: i.encrypted_refresh_token,
      key: env.GMAIL_TOKEN_ENC_KEY,
    } as never);
    if (decErr || !plain) continue;

    const result = await fetcher.fetchSince({
      refreshToken: plain as unknown as string,
      label: i.label_filter,
      sinceIso: i.last_sync_at,
    });

    let ingested = 0;
    for (const att of result.attachments) {
      const documentId = crypto.randomUUID();
      const ext = mimeExt(att.mimeType);
      const path = `${i.user_id}/${documentId}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("documents")
        .upload(path, att.bytes, { contentType: att.mimeType });
      if (upErr) continue;
      await supabase.from("documents").insert({
        id: documentId,
        user_id: i.user_id,
        source: "gmail",
        storage_path: path,
        mime_type: att.mimeType,
        file_hash: null,
        file_size_bytes: att.bytes.byteLength,
        status: "pending_ocr",
        metadata: { gmail: { source_id: att.sourceId, subject: att.subject } },
      });
      ingested += 1;
    }

    await supabase
      .from("gmail_integrations")
      .update({
        last_message_id: result.lastMessageId,
        last_sync_at: new Date().toISOString(),
      })
      .eq("user_id", i.user_id);

    summary.push({ user_id: i.user_id, ingested });
  }

  return NextResponse.json({ ok: true, summary });
}

function authorized(req: Request): boolean {
  if (req.headers.get("x-vercel-cron")) return true;
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && req.headers.get("x-cron-secret") === secret;
}

function mimeExt(mime: string): string {
  if (mime === "application/pdf") return "pdf";
  if (mime === "image/png") return "png";
  if (mime === "image/jpeg") return "jpg";
  return "bin";
}
