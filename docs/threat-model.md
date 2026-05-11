# Threat model

This document maps the FreelanceDesk attack surface to STRIDE, the OWASP
Top 10 (2021), and the OWASP Top 10 for LLM Applications (2025). Each item
links to the file or migration that implements the mitigation.

## Assets

| Asset | Sensitivity | Where it lives |
| --- | --- | --- |
| User auth credentials | High | Supabase Auth (managed) |
| Original document bytes (receipts/invoices) | High (PII + financial) | `documents` private bucket, per-user folder |
| Verified transactions | High (financial) | `transactions` table (RLS) |
| Gmail OAuth refresh tokens | Critical | `gmail_integrations.encrypted_refresh_token` (pgcrypto) |
| AI inference logs | Medium | `ai_inference_log` (no plaintext prompts; only hashes) |
| Audit log | Medium | `audit_log` (RLS read by owner only) |

## STRIDE

### Spoofing

| Threat | Mitigation | Reference |
| --- | --- | --- |
| Forged session cookie | Supabase signed JWT in HttpOnly cookies; refreshed in middleware | [`src/middleware.ts`](../src/middleware.ts) |
| Spoofed cron call to `/api/ingest/gmail` or `/api/ocr/extract` | Requires `x-cron-secret` matching `CRON_SECRET` (Vercel cron also accepted) | [`src/app/api/ingest/gmail/route.ts`](../src/app/api/ingest/gmail/route.ts), [`src/app/api/ocr/extract/route.ts`](../src/app/api/ocr/extract/route.ts) |
| Forged OAuth `state` | `state` is `userId.<uuid>` and validated against current session | [`src/app/api/integrations/gmail/callback/route.ts`](../src/app/api/integrations/gmail/callback/route.ts) |

### Tampering

| Threat | Mitigation | Reference |
| --- | --- | --- |
| Client-side bypass of Allocation Number rule | Enforced at form (Zod), API (Zod), AND DB (`CHECK il_allocation_number_required(...)`) | [`supabase/migrations/0001_init_schema.sql`](../supabase/migrations/0001_init_schema.sql), [`src/lib/tax/allocation-number.ts`](../src/lib/tax/allocation-number.ts) |
| Storage path traversal | `storage_path LIKE '<user_id>/%'` CHECK + Storage RLS by folder prefix | [`supabase/migrations/0001_init_schema.sql`](../supabase/migrations/0001_init_schema.sql), [`supabase/migrations/0003_storage_buckets.sql`](../supabase/migrations/0003_storage_buckets.sql) |
| Modifying another user's data via direct Postgres call | Every user-scoped table has RLS `using (user_id = auth.uid())` | [`supabase/migrations/0002_rls_policies.sql`](../supabase/migrations/0002_rls_policies.sql) |

### Repudiation

| Threat | Mitigation | Reference |
| --- | --- | --- |
| User denies uploading / verifying a document | `audit_log` records every ingest, OCR, verify, export, and Gmail-link action with IP + UA | [`src/lib/security/audit.ts`](../src/lib/security/audit.ts) |
| Disputed AI extraction | `ai_inference_log` records model, prompt hash, sanitization flag, latency | [`supabase/migrations/0001_init_schema.sql`](../supabase/migrations/0001_init_schema.sql) |

### Information disclosure

| Threat | Mitigation | Reference |
| --- | --- | --- |
| Service-role key leaks to browser | `import "server-only"` in admin client + env Zod schema rejects mis-prefixed `NEXT_PUBLIC_*` | [`src/lib/supabase/admin.ts`](../src/lib/supabase/admin.ts), [`src/lib/env.ts`](../src/lib/env.ts) |
| Direct download of someone else's document | Storage bucket private + signed URLs only, ≤ 60s TTL | [`src/lib/storage/signed-urls.ts`](../src/lib/storage/signed-urls.ts) |
| Gmail refresh token at rest | `pgcrypto.pgp_sym_encrypt` with key from env (never stored) | [`supabase/migrations/0004_helpers.sql`](../supabase/migrations/0004_helpers.sql) |
| Document text in AI logs | We log only sha256(prompt), never plaintext | [`src/lib/ai/sanitize.ts`](../src/lib/ai/sanitize.ts) |
| XSS exfiltration of session cookie | Strict CSP (no `unsafe-inline`, no `unsafe-eval`), nonce-based; cookies HttpOnly | [`src/lib/security/headers.ts`](../src/lib/security/headers.ts) |
| Clickjacking | `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'` | [`src/lib/security/headers.ts`](../src/lib/security/headers.ts) |

### Denial of service

| Threat | Mitigation | Reference |
| --- | --- | --- |
| OCR/AI quota burn from spam uploads | Per-user sliding-window rate limit on `/api/ingest/*`, `/api/ocr/*`, `/api/exports/*`, `/api/fx/*` | [`src/lib/security/rate-limit.ts`](../src/lib/security/rate-limit.ts) |
| Excessively large uploads | Storage bucket `file_size_limit = 25 MiB` + Zod `max(MAX_UPLOAD_BYTES)` | [`supabase/migrations/0003_storage_buckets.sql`](../supabase/migrations/0003_storage_buckets.sql), [`src/lib/validation/upload.ts`](../src/lib/validation/upload.ts) |
| Gemini cost burn via long OCR text in categorize | `sanitizeForLlm` length cap of 20,000 chars | [`src/lib/ai/sanitize.ts`](../src/lib/ai/sanitize.ts) |

### Elevation of privilege

| Threat | Mitigation | Reference |
| --- | --- | --- |
| RLS bypass via service role | Service-role client lives in `admin.ts` (server-only) and is only called after the route has authorized the user | [`src/lib/supabase/admin.ts`](../src/lib/supabase/admin.ts) |
| Pgcrypto helper called by attacker | `encrypt_refresh_token` / `decrypt_refresh_token` execution granted ONLY to `service_role` | [`supabase/migrations/0004_helpers.sql`](../supabase/migrations/0004_helpers.sql) |

## OWASP Top 10 (2021)

| ID | Category | Status | How |
| --- | --- | --- | --- |
| A01 | Broken Access Control | Mitigated | RLS on every table, storage RLS, route guards |
| A02 | Cryptographic Failures | Mitigated | Refresh tokens encrypted at rest, HSTS, signed URLs |
| A03 | Injection | Mitigated | Parameterized Supabase client, Zod input validation, prompt-injection shield for LLM |
| A04 | Insecure Design | Mitigated | Three-layer defense (form / route / DB) on the Allocation Number rule and the storage prefix |
| A05 | Security Misconfiguration | Mitigated | Strict CSP, security headers, env Zod validation, `poweredByHeader: false` |
| A06 | Vulnerable / Outdated Components | Mitigated (process) | `npm audit` in CI; pinned majors; `eslint-plugin-security` |
| A07 | Identification & Auth Failures | Mitigated | Supabase Auth, server-side guards, no custom password handling |
| A08 | Software & Data Integrity | Mitigated | DB CHECK constraints, generated columns for ILS amounts, audit log |
| A09 | Logging & Monitoring | Partial | `audit_log` + `ai_inference_log`; alerting is left to the platform |
| A10 | SSRF | Mitigated | Outbound fetches restricted to BOI + Gemini + Supabase via CSP `connect-src` and code paths |

## OWASP LLM Top 10 (2025)

| ID | Category | Status | How |
| --- | --- | --- | --- |
| LLM01 | Prompt Injection | Mitigated | `sanitizeForLlm`, delimiter wrapping, `responseJsonSchema`, two-pass design |
| LLM02 | Sensitive Information Disclosure | Mitigated | Logs hash, not content; sanitized text only in `documents.raw_ocr_text` |
| LLM03 | Supply Chain | Mitigated (process) | Single AI provider, pinned SDK, `npm audit` |
| LLM04 | Data & Model Poisoning | N/A (we don't train) | — |
| LLM05 | Improper Output Handling | Mitigated | Zod re-parse of every model output; no `dangerouslySetInnerHTML`; no `eval` of model text |
| LLM06 | Excessive Agency | Mitigated | Model output is metadata, never executed; verify UI requires human commit |
| LLM07 | System Prompt Leakage | Partial | System prompts contain no secrets; we log only their hashes |
| LLM08 | Vector & Embedding Weaknesses | N/A | No vector store in scope |
| LLM09 | Misinformation | Mitigated by design | Human-in-the-loop verify step before any DB write |
| LLM10 | Unbounded Consumption | Mitigated | Per-user rate limits; `MAX_CHARS=20_000` cap; Gemini `temperature: 0` |
