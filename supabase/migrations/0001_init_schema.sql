-- =============================================================================
-- 0001_init_schema.sql
-- Core schema for FreelanceDesk. RLS policies live in 0002_rls_policies.sql.
--
-- Design notes:
--   * Every user-scoped table carries `user_id uuid REFERENCES auth.users(id)`
--     so RLS can scope by auth.uid() with no joins.
--   * Money columns are numeric(14,2) to avoid float drift.
--   * Allocation Number rule is enforced at THREE layers (Zod, route handler,
--     and a Postgres CHECK below) so the DB rejects bad rows even if the app
--     is bypassed.
-- =============================================================================

create extension if not exists "pgcrypto";   -- gen_random_uuid + pgp_sym_encrypt
create extension if not exists "citext";

-- ----- Enums --------------------------------------------------------------

create type document_source as enum ('upload', 'camera', 'gmail');

create type document_status as enum (
    'pending_ocr',
    'ocr_failed',
    'ocr_done',
    'verified',
    'rejected'
);

create type transaction_direction as enum ('income', 'expense');

-- The brief mandates these three Israeli document types.
create type il_document_type as enum (
    'tax_invoice',          -- חשבונית מס
    'receipt',              -- קבלה
    'tax_invoice_receipt'   -- חשבונית מס/קבלה
);

-- ----- profiles -----------------------------------------------------------
-- 1:1 with auth.users. Created via trigger on auth.users insert.

create table public.profiles (
    user_id              uuid primary key references auth.users(id) on delete cascade,
    business_name        text,
    business_id          text,            -- ח.פ / ע.מ
    vat_eligible         boolean not null default true,
    default_currency     text   not null default 'ILS',
    income_tax_rate_pct  numeric(5,2) not null default 31.00, -- user-tunable Mas Hachnasa estimate
    bituach_leumi_pct    numeric(5,2) not null default 17.83, -- user-tunable Bituach Leumi estimate
    timezone             text   not null default 'Asia/Jerusalem',
    created_at           timestamptz not null default now(),
    updated_at           timestamptz not null default now()
);

comment on column public.profiles.business_id is
    'Israeli business identifier (ח.פ for companies, ע.מ for self-employed)';
comment on column public.profiles.income_tax_rate_pct is
    'User estimated effective Mas Hachnasa rate. Used for net-profit forecast only.';

-- ----- documents ----------------------------------------------------------
-- Raw uploaded artifacts. One document may yield zero or one transaction
-- after verification. raw_ocr_text is the SANITIZED text (control chars
-- stripped, length-capped) — never the model's raw output.

create table public.documents (
    id              uuid primary key default gen_random_uuid(),
    user_id         uuid not null references auth.users(id) on delete cascade,
    source          document_source not null,
    storage_path    text not null,                 -- always begins with '<user_id>/...'
    mime_type       text,
    file_hash       text,                          -- sha256 hex; for dedupe
    file_size_bytes integer,
    status          document_status not null default 'pending_ocr',
    raw_ocr_text    text,                          -- sanitized output of OCR pass
    ocr_error       text,
    metadata        jsonb not null default '{}'::jsonb,
    uploaded_at     timestamptz not null default now(),
    updated_at      timestamptz not null default now(),

    constraint documents_storage_path_user_prefix
        check (storage_path like (user_id::text || '/%'))
);

create unique index documents_user_hash_uniq
    on public.documents(user_id, file_hash)
    where file_hash is not null;

create index documents_user_status_idx on public.documents(user_id, status);

-- ----- Allocation Number rule (date-aware) --------------------------------
-- Threshold is ex-VAT and falls from 10,000 to 5,000 on 2026-06-01.
-- This function is also called from the application layer; keeping it in the
-- DB lets us add a CHECK constraint that survives even a buggy client.

create or replace function public.il_allocation_number_threshold(doc_date date)
returns numeric
language sql
immutable
as $$
    select case
        when doc_date is null            then 10000.00
        when doc_date >= date '2026-06-01' then 5000.00
        else 10000.00
    end;
$$;

create or replace function public.il_allocation_number_required(
    doc_date         date,
    subtotal_ils     numeric,
    vat_amount       numeric,
    buyer_vat_eligible boolean
) returns boolean
language sql
immutable
as $$
    select coalesce(buyer_vat_eligible, false)
       and coalesce(vat_amount, 0) > 0
       and coalesce(subtotal_ils, 0) > public.il_allocation_number_threshold(doc_date);
$$;

-- ----- transactions -------------------------------------------------------
-- The verified, normalized record. total_ils is GENERATED so we never have
-- to remember to recompute it.

create table public.transactions (
    id                   uuid primary key default gen_random_uuid(),
    user_id              uuid not null references auth.users(id) on delete cascade,
    document_id          uuid references public.documents(id) on delete set null,

    direction            transaction_direction not null,
    doc_type             il_document_type      not null,
    doc_number           text,
    doc_date             date not null,

    vendor_name          text,
    vendor_business_id   text,                  -- supplier ח.פ / ע.מ for PCN874

    currency             text not null default 'ILS',
    subtotal             numeric(14,2) not null,
    vat_amount           numeric(14,2) not null default 0,
    vat_rate             numeric(5,2)  not null default 18.00,
    total                numeric(14,2) not null,

    fx_rate              numeric(14,6),         -- to ILS, BOI representative
    -- total_ils is derived: total * coalesce(fx_rate, 1) when currency != ILS,
    -- otherwise total. Stored generated so reports never re-derive.
    total_ils            numeric(14,2)
        generated always as (
            round(
                case when currency = 'ILS' then total
                     else total * coalesce(fx_rate, 1)
                end,
                2
            )
        ) stored,
    subtotal_ils         numeric(14,2)
        generated always as (
            round(
                case when currency = 'ILS' then subtotal
                     else subtotal * coalesce(fx_rate, 1)
                end,
                2
            )
        ) stored,

    allocation_number    text,                  -- מספר הקצאה
    category             text,
    notes                text,

    created_at           timestamptz not null default now(),
    updated_at           timestamptz not null default now(),

    constraint transactions_currency_iso check (char_length(currency) = 3),
    constraint transactions_fx_present check (
        currency = 'ILS' or fx_rate is not null
    ),
    constraint transactions_amounts_consistent check (
        abs(total - (subtotal + vat_amount)) < 0.05
    ),
    -- Date-aware Allocation Number requirement. We re-derive the ex-VAT ILS
    -- subtotal here because the generated column is stored and may not be
    -- visible to CHECK at insert time on every PG version, so do it inline.
    constraint transactions_allocation_number_required check (
        not public.il_allocation_number_required(
            doc_date,
            round(case when currency = 'ILS' then subtotal else subtotal * coalesce(fx_rate, 1) end, 2),
            vat_amount,
            true            -- DB defends as if buyer is always VAT-eligible.
                            -- App layer can soften this check via UI override.
        )
        or coalesce(allocation_number, '') <> ''
    )
);

create index transactions_user_date_idx
    on public.transactions(user_id, doc_date desc);
create index transactions_user_direction_idx
    on public.transactions(user_id, direction);

-- ----- fx_rates -----------------------------------------------------------
-- BOI cache. Read-public (RLS allows select for anon), write only by service
-- role via /api/fx/rate.

create table public.fx_rates (
    rate_date  date         not null,
    currency   text         not null,
    rate_to_ils numeric(14,6) not null,
    source     text         not null default 'BOI',
    fetched_at timestamptz  not null default now(),
    primary key (rate_date, currency)
);

create index fx_rates_currency_date_idx on public.fx_rates(currency, rate_date desc);

-- ----- gmail_integrations -------------------------------------------------
-- Refresh token stored as bytea ciphertext (pgp_sym_encrypt). Plaintext never
-- crosses the wire — only server route handlers using the service-role key
-- and the env-side decryption key can read it.

create table public.gmail_integrations (
    user_id                  uuid primary key references auth.users(id) on delete cascade,
    encrypted_refresh_token  bytea not null,
    label_filter             text  not null default 'Invoices',
    last_sync_at             timestamptz,
    last_message_id          text,
    created_at               timestamptz not null default now(),
    updated_at               timestamptz not null default now()
);

-- ----- audit_log ----------------------------------------------------------

create table public.audit_log (
    id          bigserial primary key,
    user_id     uuid references auth.users(id) on delete set null,
    action      text not null,
    entity      text,
    entity_id   text,
    ip          inet,
    user_agent  text,
    metadata    jsonb not null default '{}'::jsonb,
    created_at  timestamptz not null default now()
);

create index audit_log_user_created_idx on public.audit_log(user_id, created_at desc);
create index audit_log_action_created_idx on public.audit_log(action, created_at desc);

-- ----- ai_inference_log ---------------------------------------------------
-- Observability for the LLM pipeline. We log a hash of the prompt, never the
-- prompt itself, so we can prove "the same input produced the same output"
-- without retaining sensitive document text.

create table public.ai_inference_log (
    id                  bigserial primary key,
    user_id             uuid references auth.users(id) on delete set null,
    document_id         uuid references public.documents(id) on delete set null,
    stage               text not null,            -- 'ocr' | 'categorize'
    model               text not null,
    prompt_hash         text not null,            -- sha256 hex
    sanitization_applied boolean not null default false,
    input_tokens        integer,
    output_tokens       integer,
    latency_ms          integer,
    error               text,
    created_at          timestamptz not null default now()
);

create index ai_inference_log_user_created_idx
    on public.ai_inference_log(user_id, created_at desc);

-- ----- updated_at triggers ------------------------------------------------

create or replace function public.tg_set_updated_at() returns trigger
language plpgsql as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

create trigger profiles_set_updated_at
    before update on public.profiles
    for each row execute function public.tg_set_updated_at();

create trigger documents_set_updated_at
    before update on public.documents
    for each row execute function public.tg_set_updated_at();

create trigger transactions_set_updated_at
    before update on public.transactions
    for each row execute function public.tg_set_updated_at();

create trigger gmail_integrations_set_updated_at
    before update on public.gmail_integrations
    for each row execute function public.tg_set_updated_at();

-- ----- Auto-create profile on signup -------------------------------------

create or replace function public.tg_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    insert into public.profiles (user_id) values (new.id)
    on conflict (user_id) do nothing;
    return new;
end;
$$;

create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.tg_handle_new_user();
