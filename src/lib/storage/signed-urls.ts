import "server-only";
import { adminSupabase } from "@/lib/supabase/admin";

/** Default TTL for download links in the verify UI: 60 seconds. */
export const DEFAULT_TTL_SECONDS = 60;

export async function createSignedUploadUrl(args: {
  storagePath: string;
}): Promise<{ url: string; token: string; storagePath: string }> {
  const supabase = adminSupabase();
  const { data, error } = await supabase.storage
    .from("documents")
    .createSignedUploadUrl(args.storagePath);
  if (error || !data) throw error ?? new Error("createSignedUploadUrl failed");
  return { url: data.signedUrl, token: data.token, storagePath: args.storagePath };
}

export async function createShortLivedDownloadUrl(args: {
  storagePath: string;
  ttlSeconds?: number;
}): Promise<string> {
  const supabase = adminSupabase();
  const { data, error } = await supabase.storage
    .from("documents")
    .createSignedUrl(args.storagePath, args.ttlSeconds ?? DEFAULT_TTL_SECONDS);
  if (error || !data) throw error ?? new Error("createSignedUrl failed");
  return data.signedUrl;
}
