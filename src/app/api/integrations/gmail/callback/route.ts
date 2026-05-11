import { NextResponse } from "next/server";
import { requireUserOr401 } from "@/lib/auth/guards";
import { oauthClient } from "@/lib/gmail/oauth";
import { adminSupabase } from "@/lib/supabase/admin";
import { audit, requestMeta } from "@/lib/security/audit";
import { serverEnv } from "@/lib/env";

/**
 * GET /api/integrations/gmail/callback?code=...&state=...
 *
 * Exchanges the auth code for a refresh token and stores it ENCRYPTED via
 * pgcrypto.pgp_sym_encrypt — the plaintext token never touches the DB.
 */
export async function GET(request: Request) {
  const { user, response } = await requireUserOr401();
  if (!user) return response;

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || !state.startsWith(user.id + ".")) {
    return NextResponse.json({ error: "invalid_state" }, { status: 400 });
  }

  const env = serverEnv();
  if (!env.GMAIL_TOKEN_ENC_KEY) {
    return NextResponse.json({ error: "GMAIL_TOKEN_ENC_KEY is not set" }, { status: 500 });
  }

  const oauth = oauthClient();
  const { tokens } = await oauth.getToken(code);
  if (!tokens.refresh_token) {
    // Without a refresh token we cannot poll on the user's behalf later.
    return NextResponse.json({ error: "no_refresh_token" }, { status: 400 });
  }

  const supabase = adminSupabase();
  // pgcrypto encryption happens server-side via an RPC-style RPC call. We use
  // a single-statement RPC via .rpc() if defined; otherwise embed in a
  // raw fragment via encrypt_refresh_token() helper from migration 0004.
  const { data: enc, error: encErr } = await supabase.rpc("encrypt_refresh_token" as never, {
    plaintext: tokens.refresh_token,
    key: env.GMAIL_TOKEN_ENC_KEY,
  } as never);
  if (encErr || !enc) {
    return NextResponse.json({ error: encErr?.message ?? "encrypt_failed" }, { status: 500 });
  }

  await supabase
    .from("gmail_integrations")
    .upsert(
      {
        user_id: user.id,
        encrypted_refresh_token: enc as unknown as string,
        label_filter: "Invoices",
      },
      { onConflict: "user_id" },
    );

  await audit({
    user_id: user.id,
    action: "integrations.gmail.callback",
    ...requestMeta(request),
  });

  return NextResponse.redirect(new URL("/settings/integrations?gmail=connected", url));
}
