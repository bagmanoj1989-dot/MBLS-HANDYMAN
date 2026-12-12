-- 0004_razorpay_inr.sql
-- Moves settlement currency to INR (India) and records which gateway mode
-- (test/live) produced each payment row.
--
-- RUN ORDER for a NEW EMPTY Supabase project:
--   1. 0001_schema.sql
--   2. 0002_seed_categories.sql
--   3. 0003_catalogue_grants.sql
--   4. 0004_razorpay_inr.sql   <-- this file
--
-- Safe to re-run: every statement is idempotent. No table, column, policy or row
-- is deleted. The single UPDATE only relabels the currency of existing payment
-- rows (a new/empty project normally has none) and never changes an amount.

begin;

-- 1. New payment rows default to INR instead of BDT.
alter table public.payments
  alter column currency set default 'INR';

-- 2. Relabel existing rows. Amounts, statuses and booking links are untouched.
update public.payments
   set currency = 'INR'
 where currency is distinct from 'INR';

-- 3. Remember whether the money moved in Razorpay test or live mode.
alter table public.payments
  add column if not exists gateway_mode text not null default 'test';

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'public.payments'::regclass
       and conname = 'payments_gateway_mode_check'
  ) then
    alter table public.payments
      add constraint payments_gateway_mode_check
      check (gateway_mode in ('test', 'live'));
  end if;
end $$;

-- 4. Fast lookup of the Razorpay order id used by the callback and webhook.
create index if not exists payments_provider_ref_idx
  on public.payments (provider, provider_ref);

-- 5. Keep the admin platform setting in sync with the settlement currency.
insert into public.platform_settings (key, value, description)
values ('currency', '"INR"'::jsonb, 'Settlement currency (India, INR)')
on conflict (key) do update
   set value = excluded.value,
       description = excluded.description;

commit;
