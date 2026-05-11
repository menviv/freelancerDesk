-- =============================================================================
-- 0002_rls_policies.sql
-- Row Level Security: every user-scoped row is locked to auth.uid().
-- The service-role key bypasses RLS by design (Supabase docs); keep that key
-- server-only and only ever use it from API route handlers.
-- =============================================================================

-- ----- profiles ----------------------------------------------------------

alter table public.profiles enable row level security;

create policy profiles_select_own
    on public.profiles for select
    using (user_id = (select auth.uid()));

create policy profiles_update_own
    on public.profiles for update
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

-- profiles inserts come from the auth.users trigger (security definer),
-- not from clients. No INSERT policy is added on purpose.

-- ----- documents ---------------------------------------------------------

alter table public.documents enable row level security;

create policy documents_select_own
    on public.documents for select
    using (user_id = (select auth.uid()));

create policy documents_insert_own
    on public.documents for insert
    with check (user_id = (select auth.uid()));

create policy documents_update_own
    on public.documents for update
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

create policy documents_delete_own
    on public.documents for delete
    using (user_id = (select auth.uid()));

-- ----- transactions ------------------------------------------------------

alter table public.transactions enable row level security;

create policy transactions_select_own
    on public.transactions for select
    using (user_id = (select auth.uid()));

create policy transactions_insert_own
    on public.transactions for insert
    with check (user_id = (select auth.uid()));

create policy transactions_update_own
    on public.transactions for update
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

create policy transactions_delete_own
    on public.transactions for delete
    using (user_id = (select auth.uid()));

-- ----- fx_rates ----------------------------------------------------------
-- Read-public (the BOI rate is a public reference); writes only via service
-- role (no policy means no client write).

alter table public.fx_rates enable row level security;

create policy fx_rates_select_all
    on public.fx_rates for select
    using (true);

-- ----- gmail_integrations -----------------------------------------------
-- The encrypted refresh token must NEVER reach the browser. We deny all
-- direct client access; the app interacts via server route handlers using
-- the service role.

alter table public.gmail_integrations enable row level security;

create policy gmail_integrations_select_own_metadata
    on public.gmail_integrations for select
    using (user_id = (select auth.uid()));

-- intentionally no insert/update/delete policies — server-only writes.

-- ----- audit_log --------------------------------------------------------
-- Users can read their own audit log, but never write to it.

alter table public.audit_log enable row level security;

create policy audit_log_select_own
    on public.audit_log for select
    using (user_id = (select auth.uid()));

-- ----- ai_inference_log -------------------------------------------------

alter table public.ai_inference_log enable row level security;

create policy ai_inference_log_select_own
    on public.ai_inference_log for select
    using (user_id = (select auth.uid()));

-- =============================================================================
-- Hardening: revoke default-grant CRUD from anon/authenticated, then
-- re-grant only what the policies above need. Belt-and-braces in case a
-- future migration accidentally toggles RLS off.
-- =============================================================================

revoke all on public.gmail_integrations from anon, authenticated;
grant select (user_id, label_filter, last_sync_at, created_at, updated_at)
    on public.gmail_integrations to authenticated;

revoke insert, update, delete on public.audit_log from anon, authenticated;
revoke insert, update, delete on public.ai_inference_log from anon, authenticated;
revoke insert, update, delete on public.fx_rates from anon, authenticated;
