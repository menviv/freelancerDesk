-- Seed data for local development. Safe to run multiple times.
-- (Auth users are seeded via supabase CLI / dashboard, not here.)

insert into public.fx_rates (rate_date, currency, rate_to_ils, source) values
    (current_date - 1, 'USD', 3.7100, 'BOI-seed'),
    (current_date - 1, 'EUR', 4.0250, 'BOI-seed'),
    (current_date - 1, 'GBP', 4.7300, 'BOI-seed')
on conflict do nothing;
