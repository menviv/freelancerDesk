/**
 * Security headers shared by next.config.ts (static set) and middleware.ts
 * (per-request set with CSP nonce).
 *
 * The static set deliberately omits CSP — CSP is set per-request in middleware
 * so we can inject a nonce. Static fallbacks here keep the headers present even
 * for assets that bypass middleware.
 */

export type Header = { key: string; value: string };

/** Headers safe to set statically (no per-request state needed). */
export function staticSecurityHeaders(): Header[] {
  return [
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      // Camera is allowed for self (PWA capture). Geolocation/microphone denied.
      value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
  ];
}

/**
 * Build a strict, nonce-based Content-Security-Policy. Allows:
 *   - self for everything by default
 *   - 'nonce-<n>' for inline scripts (Next.js streaming bootstrap)
 *   - 'strict-dynamic' so trusted scripts can load further scripts
 *   - Supabase REST + storage + auth endpoints
 *   - Bank of Israel SDMX endpoint (server-fetched, but listed for clarity)
 *   - data: + blob: for images (camera capture preview, base64 thumbs)
 */
export function buildCsp(nonce: string, supabaseUrl: string | undefined): string {
  const supabaseOrigin = (() => {
    if (!supabaseUrl) return "";
    try {
      const u = new URL(supabaseUrl);
      return `${u.protocol}//${u.hostname}`;
    } catch {
      return "";
    }
  })();

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      // In dev, Next.js eval()s some hot-reload code.
      ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"], // Tailwind ships static CSS, but RSC streaming injects style tags
    "img-src": ["'self'", "data:", "blob:", supabaseOrigin].filter(Boolean),
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", supabaseOrigin, "https://edge.boi.org.il"].filter(Boolean),
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "object-src": ["'none'"],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "upgrade-insecure-requests": [],
  };

  return Object.entries(directives)
    .map(([k, v]) => (v.length ? `${k} ${v.join(" ")}` : k))
    .join("; ");
}
