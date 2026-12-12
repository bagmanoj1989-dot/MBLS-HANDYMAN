# MBLS — Multi Business Local Services

Production-ready full-stack handyman service marketplace for Bangladesh: customers book
verified local workers, workers accept jobs and get paid out, admins run approvals,
commission, payments and refunds. Bengali + English, installable PWA.

| | |
|---|---|
| Framework | Next.js 16 (App Router, Server Actions, Turbopack) |
| Language | TypeScript (strict) |
| UI | Tailwind CSS v4, mobile-first, dark-safe neutral palette |
| Database | Supabase PostgreSQL with Row Level Security |
| Auth | Supabase Auth — mobile OTP (SMS) + email/password |
| Storage | Supabase Storage (`avatars`, `documents` buckets) |
| Payments | Razorpay hosted checkout — India (INR), server-side order creation + signature verification |
| Hosting | Any Node host / Docker (Alpine), `PORT` aware |

---

## 1. What is implemented

### Customer
- Mobile OTP registration/login and email sign-up
- Browse categories (`/services`), search nearby workers by category/city/area (`/workers`)
- Worker profile with services, ratings and reviews (`/workers/[id]`)
- Booking with date + time slot + address (`/dashboard/customer`)
- Booking status timeline, cancel, pay online, booking history
- Ratings and reviews for completed, paid bookings

### Worker
- Registration → admin approval gate (unapproved workers cannot accept jobs)
- Profile, skills, service area, experience, NID, hourly rate
- Service catalogue management (price + duration per category)
- Bank account details for payouts (stored server-side, shown masked as `••••1234`)
- Accept / reject jobs, advance status (`accepted → in_progress → completed`)
- Earnings dashboard: gross, commission, released and pending payouts
- Payout history

### Admin
- Secure role-gated console (`/dashboard/admin`), admin role is never self-assignable
- Customer management (search, block/unblock)
- Worker approval / rejection / suspension
- Category management with English + Bengali names
- Booking management and admin cancellation
- Commission management (platform percentage, clamped 0–50 %)
- Payment management, manual payout release, refund approval/rejection
- Reports: revenue, monthly trend, top categories, pending payouts
- Audit log of every privileged action

### Payment flow
1. Customer presses **Pay** → `POST /api/payments/initiate` creates a `pending` payment row
   with the booking amount and returns the gateway checkout URL.
2. Customer pays on the gateway; the provider calls back
   `POST /api/payments/webhook` (IPN) and `GET|POST /api/payments/callback`.
3. The server **validates the transaction with the gateway** (never trusting the browser),
   compares the received amount with the booking total (1 poisha tolerance) and marks the
   payment `paid` idempotently.
4. Commission is snapshotted on the booking (`commission_percent`, `commission_amount`,
   `worker_payout`) at payment time; the worker payout is released only when the job is
   `completed` **and** the payment is `paid`.
5. Secrets (`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, service-role key) are used
   only in server code — never bundled into the client.

> Online payment stays **disabled** until real gateway credentials are configured. With no
> credentials the UI says "Online payment is not enabled yet" instead of faking a charge.

---

## 2. Local setup

```bash
git clone <your-repo> && cd MBLS-HANDYMAN
npm install
cp .env.example .env.local     # then fill in the values
npm run dev                    # http://localhost:3000
```

### Supabase
1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor** → run the four migrations in exactly this order:
   - `supabase/migrations/0001_schema.sql` — tables, enums, triggers, RLS policies,
     authorisation helpers, `worker_directory` view, storage buckets, default
     `platform_settings`, `release_payout` function (revoked from clients)
   - `supabase/migrations/0002_seed_categories.sql` — the 10 service categories,
     idempotent upsert on `slug`
   - `supabase/migrations/0003_catalogue_grants.sql` — restores the public read grants
     the app expects; idempotent and touches no rows
   - Then re-run `revoke all on function public.release_payout(uuid, uuid) from public,
     anon, authenticated;` because 0003's `grant execute on all functions` re-opens it
   - `supabase/migrations/0004_razorpay_inr.sql` — settles in INR (new default plus a
     relabel of existing rows), adds `payments.gateway_mode` (test/live) and a
     `provider_ref` index for the Razorpay callback/webhook; idempotent, deletes nothing
   - Verify: `select count(*) from public.service_categories;` → expect `10`
3. **Authentication → Providers**: enable *Email* and *Phone* (SMS provider, e.g. Twilio).
4. **Authentication → URL Configuration**: Site URL = your app URL, redirect allow-list
   `https://your-app/auth/callback`.
5. Copy *Project URL*, *anon key* and *service_role key* into the environment.
6. Promote your own account to admin (server-side only, run in the SQL editor):
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
   New sign-ups always default to `customer`/`worker` — there is no admin self-registration.

### Environment variables
See [`.env.example`](./.env.example). **Only three variables are required** — the app deploys and runs without a payment provider:

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key (RLS enforced) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only: audit logs, payout release, admin reads |

Optional — absent values disable a feature, never the deployment:

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Optional canonical URL. When unset, the app uses the public URL the platform forwards for each request (`x-forwarded-host`/`x-forwarded-proto`), so no domain has to be invented. Set it only to force one (e.g. a custom domain). |
| `PAYMENT_ENABLED` | `true` turns online payment on. Anything else (including unset) keeps checkout disabled — the safe default. |
| `PAYMENT_GATEWAY` | `razorpay` (the only supported provider). Unset or a different value keeps checkout disabled. |
| `PAYMENT_MODE` | `test` (default) or `live`. A key id whose prefix disagrees with this value disables checkout instead of charging. |
| `RAZORPAY_KEY_ID` | Public key id from Razorpay Dashboard → Settings → API Keys (`rzp_test_…` in test mode). |
| `RAZORPAY_KEY_SECRET` | Server-only key secret. Never sent to the browser; used to create orders, capture and verify signatures. |
| `RAZORPAY_WEBHOOK_SECRET` | Optional. Verifies `x-razorpay-signature` on `/api/payments/webhook`. Missing it is reported as a warning, not a blocker. |

Never commit credentials. Add them in **Settings → Environment variables** (or `.env.local` locally).
`GET /api/health` reports which names are present (booleans only) plus database, service-role and auth-provider status.

---

## 3. Security model

- **RLS on every table.** Customers read only their own bookings/payments; workers read only
  jobs assigned to them; admins read everything through policies that call
  `public.is_admin()`.
- **Role-based access control** in `lib/auth.ts` (`requireRole`) guards every dashboard route
  and every server action; the role comes from the `profiles` table, never from form data.
- **Payout release** runs through the `release_payout` SQL function and is executed with the
  service-role client only — `authenticated` has no execute grant, so a worker cannot pay
  themselves.
- **Payment verification is server-side**: amounts are compared with the booking total and
  the gateway transaction is validated before any status change.
- **Input validation** with Zod schemas (`lib/validation.ts`) on every action and API route.
- **Audit logs** (`audit_logs`) record actor, role, action, entity and metadata for
  approvals, commission changes, refunds, payout releases and admin cancellations.
- Bank account numbers are stored server-side and exposed to the UI only as last 4 digits.

---

## 4. Tests & checks

```bash
npm run typecheck    # tsc --noEmit
npm test             # node:test unit tests (money, commission, booking lifecycle, validation)
npm run build        # production build
```

Unit tests cover the pure business rules that must never regress:
commission split and poisha rounding, payout eligibility, booking status transitions,
review/payment guards, earnings summary and schema validation.

---

## 5. Deployment

### Docker
```bash
docker build -t mbls .
docker run -p 3000:3000 --env-file .env.production mbls
```
The server listens on `0.0.0.0:$PORT` (default 3000). Set the environment variables from
`.env.example` in your host, and point the Supabase Site URL + payment callback URLs at the
deployed domain (`https://your-domain/api/payments/callback`,
`https://your-domain/api/payments/webhook`).

### Vercel / Node host
`npm run build` then `npm start`. Remember to add all environment variables to the host and
to run all three SQL migrations (`0001`, `0002`, `0003`) against the production Supabase project.

### Post-deploy checklist
1. `update public.profiles set role='admin'` for the admin account.
2. Register a worker → approve it from `/dashboard/admin/workers`.
3. Add a worker service → book it as a customer → check the commission on the booking.
4. Configure the gateway and confirm a sandbox payment end-to-end before going live.

---

## 6. Project layout

```
app/
  page.tsx                 landing page
  services, workers        public browse + worker profile
  login, register          OTP / email auth
  dashboard/               role router + customer / worker / admin consoles
  api/payments/            initiate, webhook (IPN), callback
  actions/                 server actions: auth, booking, payment, worker, admin, locale
components/                UI kit, site chrome, role-specific forms and buttons
lib/
  supabase/                browser, server and service-role clients
  payments/gateway.ts      Razorpay order creation + verification (server only)
  payments/verify.ts       webhook + checkout signature verification
  money.ts, booking.ts     pure business rules (unit tested)
  queries.ts, auth.ts, audit.ts, validation.ts, i18n/
supabase/migrations/       schema, RLS, functions, seed data
tests/                     node:test unit tests
```
