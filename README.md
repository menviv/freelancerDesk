# FreelanceDesk

Security-first AI freelance ops platform with 2026 Israeli tax compliance.

> Full architectural docs live in [`docs/`](docs/).
> Quick-start, env vars, and deployment notes live at the bottom of this file.

---

## What it does

- **Capture** receipts/invoices from mobile camera, file upload, or Gmail.
- **Extract** structured data with Gemini vision (vendor, BN/ID, doc #, subtotal, VAT, total) — sanitized against prompt injection before any LLM categorization runs.
- **Normalize** foreign-currency invoices via Bank of Israel representative rates with business-day fallback.
- **Verify** every extraction in a human-in-the-loop side-by-side UI before it touches the DB.
- **Comply** with 2026 IL tax rules: 18% VAT, date-aware Allocation Number rule (₪10k → ₪5k on 2026-06-01), Israeli document types.
- **Report** real-time VAT liability, net-profit forecast (after Mas Hachnasa + Bituach Leumi provisions), and gross income vs expenses.
- **Export** an "Accountant Package" ZIP: PDF summary + PCN874-ready CSV + originals renamed `YYYYMMDD_Vendor_Total_ILS.ext`.

## Quick start

```bash
nvm use                       # Node 20.18+
npm install
cp .env.example .env.local    # fill in Supabase + Gemini + Google OAuth
npx supabase start            # local Supabase stack (requires Docker)
npx supabase db reset         # apply migrations + seed
npm run dev
```

Open http://localhost:3000.

## Environment variables

See [`.env.example`](.env.example) for the full inventory. Server-only vars must
**never** be prefixed with `NEXT_PUBLIC_`.

| Var | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | client | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client | RLS-bound anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | **server** | Service role — never reaches the browser |
| `GEMINI_API_KEY` | **server** | Gemini OCR + categorization |
| `GMAIL_TOKEN_ENC_KEY` | **server** | 32-byte base64 key for `pgcrypto` refresh-token encryption |
| `GOOGLE_OAUTH_*` | **server** | Gmail OAuth client |
| `UPSTASH_REDIS_REST_*` | **server** | Distributed rate limiting (in-memory fallback in dev) |
| `CRON_SECRET` | **server** | Auth for `/api/ingest/gmail` cron route |

## Scripts

| Script | What |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build |
| `npm test` | Vitest unit suite |
| `npm run test:e2e` | Playwright smoke (upload → verify → commit → export) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | Next + `eslint-plugin-security` |
| `npm run db:reset` | Reset local Supabase + run migrations |

## Architecture

See [`docs/architecture.md`](docs/architecture.md) for the full diagram and module map. TL;DR:

```
Mobile/Email → Ingest API → Private bucket → Gemini OCR
   → Sanitize (prompt shield) → Gemini categorize → BOI FX
   → Human verify UI → transactions (RLS) → Dashboard / Accountant ZIP
```

## Security

- **Threat model** — [`docs/threat-model.md`](docs/threat-model.md) (STRIDE + OWASP Top 10 + OWASP LLM Top 10).
- **AI security** — [`docs/ai-security.md`](docs/ai-security.md) (prompt-injection corpus, sanitization rules, model output validation).
- **IL tax 2026** — [`docs/il-tax-2026.md`](docs/il-tax-2026.md) (cited primary sources for VAT 18%, Allocation Number cutover, BOI FX).

Defaults you can rely on:

- Every user-scoped table has RLS `using (user_id = auth.uid())`. The service-role client lives in `src/lib/supabase/admin.ts` behind `import 'server-only'`.
- Every API boundary parses input with Zod — no `as` casts, no trust.
- Storage is a single private bucket with per-user folder prefixes; downloads are signed URLs with ≤60s TTL.
- Gmail refresh tokens are encrypted at rest via `pgcrypto.pgp_sym_encrypt`.
- Strict CSP (nonce-based, no `unsafe-inline`/`unsafe-eval`), HSTS, `Permissions-Policy`, `Referrer-Policy: strict-origin`.
- `/api/ocr/*`, `/api/ingest/*`, `/api/exports/*` are rate-limited per user.

## License

UNLICENSED — internal use.
