import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { buildCsp, staticSecurityHeaders } from "@/lib/security/headers";

/**
 * Middleware does two jobs:
 *   1. Refreshes the Supabase session cookie on every navigation so server
 *      components see a fresh user.
 *   2. Sets a per-request nonce-based Content-Security-Policy. The nonce is
 *      surfaced via the `x-csp-nonce` request header so the root layout can
 *      pull it via `headers().get('x-csp-nonce')`.
 */
export async function middleware(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildCsp(nonce, process.env.NEXT_PUBLIC_SUPABASE_URL);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-csp-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  // Apply the static headers + dynamic CSP to the outgoing response.
  for (const { key, value } of staticSecurityHeaders()) response.headers.set(key, value);
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("x-csp-nonce", nonce);

  // Supabase session refresh.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnon) return response;

  const supabase = createServerClient(supabaseUrl, supabaseAnon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(items: { name: string; value: string; options: CookieOptions }[]) {
        for (const { name, value } of items) request.cookies.set(name, value);
        response = NextResponse.next({ request: { headers: requestHeaders } });
        for (const { key, value } of staticSecurityHeaders()) response.headers.set(key, value);
        response.headers.set("Content-Security-Policy", csp);
        response.headers.set("x-csp-nonce", nonce);
        for (const { name, value, options } of items) response.cookies.set(name, value, options);
      },
    },
  });

  // This refreshes the auth cookies if needed. We don't care about the value.
  await supabase.auth.getUser();

  return response;
}

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString("base64");
}

export const config = {
  matcher: [
    // Skip Next internals and static files; everything else gets the CSP.
    "/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)",
  ],
};
