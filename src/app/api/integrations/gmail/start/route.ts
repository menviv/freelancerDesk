import { NextResponse } from "next/server";
import { requireUserOr401 } from "@/lib/auth/guards";
import { buildAuthUrl } from "@/lib/gmail/oauth";
import { audit, requestMeta } from "@/lib/security/audit";

/** GET /api/integrations/gmail/start  — returns the Google consent URL. */
export async function GET(request: Request) {
  const { user, response } = await requireUserOr401();
  if (!user) return response;

  // CSRF/correlation: state = base64(userId).randomBytes — verified at callback.
  const nonce = crypto.randomUUID();
  const state = `${user.id}.${nonce}`;
  const url = buildAuthUrl(state);

  await audit({
    user_id: user.id,
    action: "integrations.gmail.start",
    ...requestMeta(request),
  });

  return NextResponse.json({ url, state });
}
