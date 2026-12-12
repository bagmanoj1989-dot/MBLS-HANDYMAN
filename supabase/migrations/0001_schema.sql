-- =============================================================================
-- MBLS (Multi Business Local Services) — core schema, RLS and business rules
-- Run order: 0001_schema.sql, 0002_seed_categories.sql
-- =============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enumerated types
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type public.user_role as enum ('customer', 'worker', 'admin');
  end if;
  if not exists (select 1 from pg_type where typname = 'worker_status') then
    create type public.worker_status as enum ('pending', 'approved', 'rejected', 'suspended');
  end if;
  if not exists (select 1 from pg_type where typname = 'booking_status') then
    create type public.booking_status as enum ('pending', 'accepted', 'rejected', 'in_progress', 'completed', 'cancelled');
  end if;
  if not exists (select 1 from pg_type where typname = 'payment_status') then
    create type public.payment_status as enum ('unpaid', 'pending', 'paid', 'failed', 'refunded', 'partially_refunded');
  end if;
  if not exists (select 1 from pg_type where typname = 'payout_status') then
    create type public.payout_status as enum ('pending', 'released', 'failed');
  end if;
  if not exists (select 1 from pg_type where typname = 'refund_status') then
    create type public.refund_status as enum ('requested', 'approved', 'rejected', 'processed');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Shared helper: updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles — one row per auth user
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'customer',
  full_name text,
  phone text,
  email text,
  avatar_url text,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'bn')),
  is_blocked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_phone_idx on public.profiles (phone);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- service_categories
-- ---------------------------------------------------------------------------
create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_en text not null,
  name_bn text,
  description_en text,
  description_bn text,
  icon text,
  base_price numeric(12, 2) not null default 0 check (base_price >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists service_categories_set_updated_at on public.service_categories;
create trigger service_categories_set_updated_at
  before update on public.service_categories
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- worker_profiles
-- ---------------------------------------------------------------------------
create table if not exists public.worker_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  status public.worker_status not null default 'pending',
  bio_en text,
  bio_bn text,
  skills text[] not null default '{}',
  city text,
  area text,
  latitude double precision,
  longitude double precision,
  service_radius_km integer not null default 10 check (service_radius_km between 1 and 100),
  experience_years integer not null default 0 check (experience_years between 0 and 60),
  hourly_rate numeric(12, 2) not null default 0 check (hourly_rate >= 0),
  rating_avg numeric(3, 2) not null default 0 check (rating_avg between 0 and 5),
  rating_count integer not null default 0,
  jobs_completed integer not null default 0,
  nid_number text,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id),
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists worker_profiles_status_idx on public.worker_profiles (status);
create index if not exists worker_profiles_city_idx on public.worker_profiles (city);

drop trigger if exists worker_profiles_set_updated_at on public.worker_profiles;
create trigger worker_profiles_set_updated_at
  before update on public.worker_profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- worker_services
-- ---------------------------------------------------------------------------
create table if not exists public.worker_services (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles (id) on delete cascade,
  category_id uuid not null references public.service_categories (id) on delete restrict,
  title_en text not null,
  title_bn text,
  description text,
  price numeric(12, 2) not null check (price >= 0),
  duration_minutes integer not null default 60 check (duration_minutes between 15 and 1440),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (worker_id, category_id, title_en)
);

create index if not exists worker_services_worker_idx on public.worker_services (worker_id);
create index if not exists worker_services_category_idx on public.worker_services (category_id);

drop trigger if exists worker_services_set_updated_at on public.worker_services;
create trigger worker_services_set_updated_at
  before update on public.worker_services
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- bank_accounts (payout destination, verified by an admin)
-- ---------------------------------------------------------------------------
create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles (id) on delete cascade,
  account_holder_name text not null,
  account_number text not null,
  account_number_last4 text generated always as (right(account_number, 4)) stored,
  bank_name text not null,
  branch_name text,
  routing_number text,
  account_type text not null default 'savings' check (account_type in ('savings', 'current')),
  is_verified boolean not null default false,
  verified_at timestamptz,
  verified_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (worker_id)
);

drop trigger if exists bank_accounts_set_updated_at on public.bank_accounts;
create trigger bank_accounts_set_updated_at
  before update on public.bank_accounts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- bookings
-- ---------------------------------------------------------------------------
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('MBLS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  customer_id uuid not null references public.profiles (id) on delete restrict,
  worker_id uuid not null references public.worker_profiles (id) on delete restrict,
  category_id uuid not null references public.service_categories (id) on delete restrict,
  worker_service_id uuid references public.worker_services (id) on delete set null,
  status public.booking_status not null default 'pending',
  scheduled_date date not null,
  scheduled_slot text not null,
  address text not null,
  notes text,
  service_price numeric(12, 2) not null check (service_price >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  commission_percent numeric(5, 2) not null check (commission_percent between 0 and 50),
  commission_amount numeric(12, 2) not null check (commission_amount >= 0),
  worker_payout numeric(12, 2) not null check (worker_payout >= 0),
  payment_status public.payment_status not null default 'unpaid',
  accepted_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bookings_customer_idx on public.bookings (customer_id, created_at desc);
create index if not exists bookings_worker_idx on public.bookings (worker_id, created_at desc);
create index if not exists bookings_status_idx on public.bookings (status);
create index if not exists bookings_payment_status_idx on public.bookings (payment_status);

drop trigger if exists bookings_set_updated_at on public.bookings;
create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- payments (written only by trusted server code / service role)
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  provider text not null,
  provider_ref text,
  transaction_id text,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'BDT',
  status public.payment_status not null default 'pending',
  method text,
  raw_payload jsonb,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, transaction_id)
);

create index if not exists payments_booking_idx on public.payments (booking_id);

drop trigger if exists payments_set_updated_at on public.payments;
create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- payouts (one per booking)
-- ---------------------------------------------------------------------------
create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  worker_id uuid not null references public.worker_profiles (id) on delete restrict,
  amount numeric(12, 2) not null check (amount >= 0),
  commission_amount numeric(12, 2) not null default 0 check (commission_amount >= 0),
  status public.payout_status not null default 'pending',
  bank_account_id uuid references public.bank_accounts (id) on delete set null,
  reference text,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payouts_worker_idx on public.payouts (worker_id, created_at desc);

drop trigger if exists payouts_set_updated_at on public.payouts;
create trigger payouts_set_updated_at
  before update on public.payouts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- refunds
-- ---------------------------------------------------------------------------
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  payment_id uuid not null references public.payments (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  reason text not null,
  status public.refund_status not null default 'requested',
  requested_by uuid references public.profiles (id),
  processed_by uuid references public.profiles (id),
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists refunds_booking_idx on public.refunds (booking_id);

drop trigger if exists refunds_set_updated_at on public.refunds;
create trigger refunds_set_updated_at
  before update on public.refunds
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- reviews (one per booking)
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  worker_id uuid not null references public.worker_profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create index if not exists reviews_worker_idx on public.reviews (worker_id, created_at desc);

-- ---------------------------------------------------------------------------
-- platform_settings (commission, payout policy)
-- ---------------------------------------------------------------------------
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

drop trigger if exists platform_settings_set_updated_at on public.platform_settings;
create trigger platform_settings_set_updated_at
  before update on public.platform_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- audit_logs
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- =============================================================================
-- Authorisation helpers (SECURITY DEFINER so policies never recurse)
-- =============================================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.is_blocked = false
  );
$$;

create or replace function public.is_approved_worker(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.worker_profiles w
    where w.id = p_id and w.status = 'approved'
  );
$$;

create or replace function public.has_booking_with(p_customer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.bookings b
    where b.worker_id = auth.uid() and b.customer_id = p_customer
  );
$$;

create or replace function public.owns_worker_service(p_service uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.worker_services s
    where s.id = p_service and s.worker_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- New auth user -> profile (+ pending worker profile when signing up as worker)
-- Role is derived from metadata but ADMIN CAN NEVER BE SELF-ASSIGNED.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  desired_role public.user_role;
  display_name text;
begin
  if meta->>'role' = 'worker' then
    desired_role := 'worker';
  else
    desired_role := 'customer';
  end if;

  display_name := coalesce(
    nullif(trim(meta->>'full_name'), ''),
    nullif(trim(meta->>'name'), ''),
    new.phone,
    new.email
  );

  insert into public.profiles (id, role, full_name, phone, email, preferred_language)
  values (
    new.id,
    desired_role,
    display_name,
    coalesce(new.phone, nullif(trim(meta->>'phone'), '')),
    new.email,
    case when meta->>'preferred_language' = 'bn' then 'bn' else 'en' end
  )
  on conflict (id) do nothing;

  if desired_role = 'worker' then
    insert into public.worker_profiles (id, city, area, skills)
    values (
      new.id,
      nullif(trim(meta->>'city'), ''),
      nullif(trim(meta->>'area'), ''),
      '{}'
    )
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Column guards: users may not change their own role / verification fields
-- ---------------------------------------------------------------------------
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.role <> old.role then
    raise exception 'Only an administrator can change a role';
  end if;
  if new.is_blocked <> old.is_blocked then
    raise exception 'Only an administrator can block an account';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

create or replace function public.protect_worker_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.status <> old.status
     or new.approved_at is distinct from old.approved_at
     or new.approved_by is distinct from old.approved_by
     or new.rating_avg <> old.rating_avg
     or new.rating_count <> old.rating_count
     or new.jobs_completed <> old.jobs_completed
     or new.rejection_reason is distinct from old.rejection_reason then
    raise exception 'Only an administrator can change approval or reputation fields';
  end if;
  return new;
end;
$$;

drop trigger if exists worker_profiles_protect_fields on public.worker_profiles;
create trigger worker_profiles_protect_fields
  before update on public.worker_profiles
  for each row execute function public.protect_worker_fields();

-- ---------------------------------------------------------------------------
-- Booking state machine enforced in the database
-- ---------------------------------------------------------------------------
create or replace function public.enforce_booking_transition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  allowed boolean := false;
begin
  if new.status = old.status then
    return new;
  end if;

  if public.is_admin() then
    allowed := true;
  elsif auth.uid() = old.worker_id then
    allowed := (old.status = 'pending' and new.status in ('accepted', 'rejected'))
            or (old.status = 'accepted' and new.status in ('in_progress', 'completed'))
            or (old.status = 'in_progress' and new.status = 'completed');
  elsif auth.uid() = old.customer_id then
    allowed := old.status in ('pending', 'accepted') and new.status = 'cancelled';
  end if;

  if not allowed then
    raise exception 'Illegal booking transition from % to %', old.status, new.status;
  end if;

  if new.status = 'accepted' and new.accepted_at is null then
    new.accepted_at := now();
  end if;
  if new.status = 'completed' and new.completed_at is null then
    new.completed_at := now();
  end if;
  if new.status = 'cancelled' and new.cancelled_at is null then
    new.cancelled_at := now();
  end if;

  -- Money fields are immutable once the booking exists.
  new.service_price := old.service_price;
  new.total_amount := old.total_amount;
  new.commission_percent := old.commission_percent;
  new.commission_amount := old.commission_amount;
  new.worker_payout := old.worker_payout;
  new.customer_id := old.customer_id;
  new.worker_id := old.worker_id;

  return new;
end;
$$;

drop trigger if exists bookings_enforce_transition on public.bookings;
create trigger bookings_enforce_transition
  before update on public.bookings
  for each row execute function public.enforce_booking_transition();

-- ---------------------------------------------------------------------------
-- Reviews -> worker rating aggregation
-- ---------------------------------------------------------------------------
create or replace function public.refresh_worker_rating(p_worker uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  avg_rating numeric(3, 2);
  total integer;
begin
  select coalesce(round(avg(r.rating)::numeric, 2), 0), count(*)
    into avg_rating, total
  from public.reviews r
  where r.worker_id = p_worker;

  update public.worker_profiles
     set rating_avg = avg_rating,
         rating_count = total,
         jobs_completed = (
           select count(*) from public.bookings b
           where b.worker_id = p_worker and b.status = 'completed'
         )
   where id = p_worker;
end;
$$;

create or replace function public.on_review_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.refresh_worker_rating(coalesce(new.worker_id, old.worker_id));
  return coalesce(new, old);
end;
$$;

drop trigger if exists reviews_refresh_rating on public.reviews;
create trigger reviews_refresh_rating
  after insert or update or delete on public.reviews
  for each row execute function public.on_review_change();

-- ---------------------------------------------------------------------------
-- Platform settings helpers
-- ---------------------------------------------------------------------------
create or replace function public.commission_percent()
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select (value #>> '{}')::numeric from public.platform_settings where key = 'commission_percent'), 15);
$$;

-- ---------------------------------------------------------------------------
-- release_payout — idempotent, server-only payout release.
-- Conditions: booking completed AND payment verified as paid.
-- ---------------------------------------------------------------------------
create or replace function public.release_payout(p_booking_id uuid, p_actor uuid default null)
returns public.payouts
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.bookings;
  bank uuid;
  existing public.payouts;
  created public.payouts;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;

  select * into existing from public.payouts where booking_id = p_booking_id;
  if found then
    return existing;
  end if;

  if b.status <> 'completed' then
    raise exception 'Payout requires a completed booking (status %)', b.status;
  end if;
  if b.payment_status <> 'paid' then
    raise exception 'Payout requires a verified payment (status %)', b.payment_status;
  end if;

  select id into bank from public.bank_accounts where worker_id = b.worker_id;

  insert into public.payouts (booking_id, worker_id, amount, commission_amount, status, bank_account_id, released_at, reference)
  values (
    b.id,
    b.worker_id,
    b.worker_payout,
    b.commission_amount,
    'released',
    bank,
    now(),
    'MBLS-PAYOUT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  )
  returning * into created;

  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  values (
    p_actor,
    case when p_actor is null then 'system' else 'admin' end,
    'payout.released',
    'payout',
    created.id::text,
    jsonb_build_object('booking_id', b.id, 'amount', created.amount, 'reference', created.reference)
  );

  return created;
end;
$$;

-- Only trusted server code (service role) may execute this.
revoke all on function public.release_payout(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public worker directory view — exposes only non-sensitive columns.
-- ---------------------------------------------------------------------------
drop view if exists public.worker_directory;
create view public.worker_directory as
select
  p.id,
  p.full_name,
  p.avatar_url,
  w.status,
  w.bio_en,
  w.bio_bn,
  w.skills,
  w.city,
  w.area,
  w.latitude,
  w.longitude,
  w.service_radius_km,
  w.experience_years,
  w.hourly_rate,
  w.rating_avg,
  w.rating_count,
  w.jobs_completed,
  w.created_at
from public.profiles p
join public.worker_profiles w on w.id = p.id
where w.status = 'approved';

grant select on public.worker_directory to anon, authenticated;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.service_categories enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.worker_services enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.payouts enable row level security;
alter table public.refunds enable row level security;
alter table public.reviews enable row level security;
alter table public.platform_settings enable row level security;
alter table public.audit_logs enable row level security;

-- profiles -------------------------------------------------------------------
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
    or public.is_approved_worker(id)
    or public.has_booking_with(id)
  );

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (id = auth.uid() or public.is_admin());

-- service_categories ---------------------------------------------------------
drop policy if exists categories_select on public.service_categories;
create policy categories_select on public.service_categories
  for select to anon, authenticated
  using (is_active = true or public.is_admin());

drop policy if exists categories_admin_write on public.service_categories;
create policy categories_admin_write on public.service_categories
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- worker_profiles ------------------------------------------------------------
drop policy if exists worker_profiles_select on public.worker_profiles;
create policy worker_profiles_select on public.worker_profiles
  for select to anon, authenticated
  using (status = 'approved' or id = auth.uid() or public.is_admin());

drop policy if exists worker_profiles_insert_self on public.worker_profiles;
create policy worker_profiles_insert_self on public.worker_profiles
  for insert to authenticated
  with check (id = auth.uid() or public.is_admin());

drop policy if exists worker_profiles_update on public.worker_profiles;
create policy worker_profiles_update on public.worker_profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- worker_services ------------------------------------------------------------
drop policy if exists worker_services_select on public.worker_services;
create policy worker_services_select on public.worker_services
  for select to anon, authenticated
  using (
    (is_active = true and public.is_approved_worker(worker_id))
    or worker_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists worker_services_write on public.worker_services;
create policy worker_services_write on public.worker_services
  for all to authenticated
  using (worker_id = auth.uid() or public.is_admin())
  with check (worker_id = auth.uid() or public.is_admin());

-- bank_accounts --------------------------------------------------------------
drop policy if exists bank_accounts_select on public.bank_accounts;
create policy bank_accounts_select on public.bank_accounts
  for select to authenticated
  using (worker_id = auth.uid() or public.is_admin());

drop policy if exists bank_accounts_write on public.bank_accounts;
create policy bank_accounts_write on public.bank_accounts
  for all to authenticated
  using (worker_id = auth.uid() or public.is_admin())
  with check (worker_id = auth.uid() or public.is_admin());

-- bookings -------------------------------------------------------------------
drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings
  for select to authenticated
  using (customer_id = auth.uid() or worker_id = auth.uid() or public.is_admin());

drop policy if exists bookings_insert_customer on public.bookings;
create policy bookings_insert_customer on public.bookings
  for insert to authenticated
  with check (
    customer_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'customer' and p.is_blocked = false
    )
    and public.is_approved_worker(worker_id)
  );

drop policy if exists bookings_update_parties on public.bookings;
create policy bookings_update_parties on public.bookings
  for update to authenticated
  using (customer_id = auth.uid() or worker_id = auth.uid() or public.is_admin())
  with check (customer_id = auth.uid() or worker_id = auth.uid() or public.is_admin());

-- payments -------------------------------------------------------------------
drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = payments.booking_id
        and (b.customer_id = auth.uid() or b.worker_id = auth.uid())
    )
  );
-- No insert/update policy: only the service role (server) writes payments.

-- payouts --------------------------------------------------------------------
drop policy if exists payouts_select on public.payouts;
create policy payouts_select on public.payouts
  for select to authenticated
  using (worker_id = auth.uid() or public.is_admin());

-- refunds --------------------------------------------------------------------
drop policy if exists refunds_select on public.refunds;
create policy refunds_select on public.refunds
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = refunds.booking_id
        and (b.customer_id = auth.uid() or b.worker_id = auth.uid())
    )
  );

drop policy if exists refunds_insert_customer on public.refunds;
create policy refunds_insert_customer on public.refunds
  for insert to authenticated
  with check (
    status = 'requested'
    and exists (
      select 1 from public.bookings b
      where b.id = refunds.booking_id
        and b.customer_id = auth.uid()
        and b.payment_status in ('paid', 'partially_refunded')
    )
  );

drop policy if exists refunds_admin_update on public.refunds;
create policy refunds_admin_update on public.refunds
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- reviews --------------------------------------------------------------------
drop policy if exists reviews_select on public.reviews;
create policy reviews_select on public.reviews
  for select to anon, authenticated
  using (true);

drop policy if exists reviews_insert_customer on public.reviews;
create policy reviews_insert_customer on public.reviews
  for insert to authenticated
  with check (
    customer_id = auth.uid()
    and exists (
      select 1 from public.bookings b
      where b.id = reviews.booking_id
        and b.customer_id = auth.uid()
        and b.worker_id = reviews.worker_id
        and b.status = 'completed'
        and b.payment_status = 'paid'
    )
  );

drop policy if exists reviews_admin_delete on public.reviews;
create policy reviews_admin_delete on public.reviews
  for delete to authenticated
  using (public.is_admin());

-- platform_settings ----------------------------------------------------------
drop policy if exists settings_select on public.platform_settings;
create policy settings_select on public.platform_settings
  for select to authenticated
  using (true);

drop policy if exists settings_admin_write on public.platform_settings;
create policy settings_admin_write on public.platform_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- audit_logs -----------------------------------------------------------------
drop policy if exists audit_admin_select on public.audit_logs;
create policy audit_admin_select on public.audit_logs
  for select to authenticated
  using (public.is_admin());
-- Inserts happen with the service role from server code only.

-- =============================================================================
-- Grants
-- =============================================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.service_categories, public.worker_profiles, public.worker_services, public.reviews to anon;

-- =============================================================================
-- Storage buckets: avatars (public read) and worker-documents (private)
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('worker-documents', 'worker-documents', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists avatars_public_read on storage.objects;
create policy avatars_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'avatars');

drop policy if exists avatars_owner_write on storage.objects;
create policy avatars_owner_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_owner_update on storage.objects;
create policy avatars_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists worker_docs_owner_read on storage.objects;
create policy worker_docs_owner_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'worker-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

drop policy if exists worker_docs_owner_write on storage.objects;
create policy worker_docs_owner_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'worker-documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- =============================================================================
-- Default platform settings
-- =============================================================================
insert into public.platform_settings (key, value, description)
values
  ('commission_percent', '15'::jsonb, 'Percentage of each booking retained by MBLS'),
  ('currency', '"BDT"'::jsonb, 'Settlement currency'),
  ('payout_hold_hours', '0'::jsonb, 'Hours to hold a payout after completion (0 = release immediately)'),
  ('min_payout_amount', '0'::jsonb, 'Minimum payout amount')
on conflict (key) do nothing;
