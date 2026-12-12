-- =============================================================================
-- MBLS catalogue repair — idempotent, safe to run on an existing project
-- =============================================================================
-- /api/health on a project created from an older revision of 0001_schema.sql
-- reported:
--   * database.catalogue_table = "categories"  (service_categories was denied)
--   * category_count = 0                        (seed not applied)
--
-- Running this file restores the public read grants the app expects, and the
-- comment at the bottom names the seed file that fills the catalogue.
-- Nothing here deletes or rewrites existing rows.
-- =============================================================================

grant usage on schema public to anon, authenticated;

-- Anonymous visitors browse the catalogue, worker directory and reviews.
grant select on public.service_categories,
                public.worker_profiles,
                public.worker_services,
                public.reviews
  to anon;

-- Signed-in users keep the read/write grants that RLS then narrows.
grant select, insert, update, delete on all tables in schema public to authenticated;

grant execute on all functions in schema public to authenticated;

-- Verify after running:
--   select count(*) from public.service_categories;   -- expect > 0 after seeding
-- Then reload https://<app>/api/health: catalogue_table should read
-- service_categories with a non-zero category_count.
--
-- If the catalogue is still empty, run supabase/migrations/0002_seed_categories.sql
-- (it is idempotent: `on conflict (slug) do nothing`).
