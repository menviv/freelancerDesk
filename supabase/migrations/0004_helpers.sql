-- =============================================================================
-- 0004_helpers.sql
-- Helper functions used by the app + dashboard analytics.
-- All marked `security invoker` so RLS is enforced as the calling user.
-- =============================================================================

-- ----- Gmail token encryption helpers ------------------------------------
-- Server route handlers call these via the service role; the encryption key
-- comes from the env-side GMAIL_TOKEN_ENC_KEY and is passed as a parameter
-- so it never lives in the database.

create or replace function public.encrypt_refresh_token(plaintext text, key text)
returns bytea
language sql
immutable
as $$
    select pgp_sym_encrypt(plaintext, key);
$$;

revoke all on function public.encrypt_refresh_token(text, text) from public;
grant execute on function public.encrypt_refresh_token(text, text) to service_role;

create or replace function public.decrypt_refresh_token(ciphertext bytea, key text)
returns text
language sql
immutable
as $$
    select pgp_sym_decrypt(ciphertext, key);
$$;

revoke all on function public.decrypt_refresh_token(bytea, text) from public;
grant execute on function public.decrypt_refresh_token(bytea, text) to service_role;

-- ----- Dashboard analytics views ----------------------------------------
-- All views expose only auth.uid()'s rows by virtue of the underlying RLS on
-- transactions. Views inherit security_invoker behavior in PG 15+.

create or replace view public.v_monthly_totals
with (security_invoker = true)
as
select
    user_id,
    date_trunc('month', doc_date)::date as month,
    direction,
    sum(subtotal_ils)            as subtotal_ils,
    sum(vat_amount * coalesce(fx_rate, 1)) as vat_ils,
    sum(total_ils)               as total_ils,
    count(*)                     as txn_count
from public.transactions
group by user_id, date_trunc('month', doc_date), direction;

create or replace view public.v_vat_liability
with (security_invoker = true)
as
select
    user_id,
    date_trunc('month', doc_date)::date as month,
    sum(case when direction = 'income'  then vat_amount * coalesce(fx_rate, 1) else 0 end) as vat_collected_ils,
    sum(case when direction = 'expense' then vat_amount * coalesce(fx_rate, 1) else 0 end) as vat_deductible_ils,
    sum(case when direction = 'income'  then vat_amount * coalesce(fx_rate, 1) else 0 end)
      - sum(case when direction = 'expense' then vat_amount * coalesce(fx_rate, 1) else 0 end) as vat_due_ils
from public.transactions
group by user_id, date_trunc('month', doc_date);
