# Architecture

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router, RSC, TypeScript strict) |
| Hosting | Vercel (cron support, edge headers) |
| Auth | Supabase Auth (email magic link + Google OAuth) |
| Data | Supabase Postgres 17 with mandatory RLS |
| Storage | Supabase Storage, single private bucket `documents` |
| AI | `@google/genai` v2.x — Gemini 2.5 Flash for vision OCR + categorization |
| FX | Bank of Israel SDMX-JSON API (no API key) |
| UI | shadcn-style primitives + Tailwind, Recharts |
| Validation | Zod (single source of truth for forms / routes / DB row types) |
| Rate limiting | `@upstash/ratelimit` + Upstash Redis (memory fallback in dev) |
| Tests | Vitest (unit), Playwright (smoke) |

## Pipeline

```
Mobile / file upload / Gmail
   → POST /api/ingest/upload (signed URL, Zod-validated)
   → Direct PUT to private storage bucket (per-user prefix)
   → POST /api/ingest/upload/complete
   → POST /api/ocr/extract (cron-secret authenticated)
        ├─ runOcr   (Gemini vision, responseJsonSchema, Zod re-parse)
        ├─ sanitizeForLlm  (prompt-injection shield)
        └─ runCategorize  (Gemini text, sanitized input only)
   → /documents/[id]/verify (Human-in-the-Loop)
   → POST /api/documents/[id]/verify (Zod-revalidated, RLS-bound write)
   → transactions table  → dashboard / accountant ZIP
```

## Module map

| Path | Responsibility |
| --- | --- |
| `src/lib/env.ts` | Zod-validated env + `import "server-only"` guard |
| `src/lib/supabase/{client,server,admin}.ts` | Three clients: browser (RLS), SSR (RLS), service role (bypasses RLS, server-only) |
| `src/lib/auth/guards.ts` | `requireUser` / `requireUserOr401` for routes & RSCs |
| `src/lib/security/headers.ts` | CSP builder + static security headers |
| `src/lib/security/rate-limit.ts` | Upstash sliding-window with memory fallback |
| `src/lib/security/audit.ts` | Best-effort `audit_log` writer |
| `src/lib/validation/*` | All Zod schemas (transactions, OCR, uploads, Gmail) |
| `src/lib/tax/{vat,allocation-number,document-types,pcn874}.ts` | IL tax engine |
| `src/lib/fx/boi.ts` | BOI SDMX client + business-day fallback |
| `src/lib/ai/{gemini,ocr,sanitize,categorize}.ts` | Gemini pipeline + prompt shield |
| `src/lib/exports/{pdf-report,csv-pcn874,zip,filename}.ts` | Accountant package builder |
| `src/lib/storage/signed-urls.ts` | Signed upload + 60s download URLs |
| `src/lib/gmail/{oauth,fetcher}.ts` | Gmail OAuth + fetcher interface |

## Defense-in-depth layout

| Concern | Layer 1 | Layer 2 | Layer 3 |
| --- | --- | --- | --- |
| Auth | Cookie session (Supabase) | `requireUser*` guard at route boundary | RLS at Postgres |
| Allocation Number rule | Form Zod refinement | API route Zod re-parse | Postgres CHECK constraint |
| Storage isolation | Per-user folder prefix | Storage RLS policy | `documents.storage_path` CHECK |
| Prompt injection | `sanitizeForLlm` shield | Wrapped delimiters | `responseJsonSchema` + Zod re-parse |
| Refresh tokens | `pgcrypto.pgp_sym_encrypt` | Service-role-only RPC | No client read access (table grant revoked) |

## Sequence diagram (vertical: ingest → verify)

```mermaid
sequenceDiagram
    actor User
    participant App as Next.js
    participant API as /api/ingest/upload
    participant Bucket as Supabase Storage
    participant OCR as /api/ocr/extract
    participant Gemini
    participant DB as Postgres (RLS)

    User->>App: select / capture file
    App->>API: POST init {sha256, mime, size}
    API->>DB: insert documents (status=pending_ocr)
    API->>Bucket: createSignedUploadUrl
    API-->>App: {documentId, signedUrl, token}
    App->>Bucket: PUT bytes via signed URL
    App->>API: POST complete {document_id}
    API->>OCR: fetch (x-cron-secret) {document_id}
    OCR->>Bucket: download(storage_path)
    OCR->>Gemini: vision call (responseJsonSchema)
    OCR->>OCR: sanitizeForLlm
    OCR->>Gemini: categorize call (sanitized text)
    OCR->>DB: update documents.status=ocr_done + raw_ocr_text
    OCR->>DB: insert ai_inference_log
    User->>App: open /documents/[id]/verify
    App->>DB: select document (RLS-bound)
    User->>App: edit + commit
    App->>API: POST /verify {Zod-validated tx}
    API->>DB: insert transactions (RLS + CHECK constraints)
```
