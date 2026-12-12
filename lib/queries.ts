import "server-only";

import { createSupabaseServerClient } from "./supabase/server";
import { DEFAULT_COMMISSION_PERCENT, roundMoney } from "./money";
import type {
  AdminStats,
  AuditLog,
  BankAccount,
  Booking,
  Payment,
  Payout,
  Profile,
  Refund,
  Review,
  ServiceCategory,
  WorkerProfile,
  WorkerService,
} from "./types";

/* -------------------------------------------------------------------------- */
/* helpers                                                                    */
/* -------------------------------------------------------------------------- */

function asArray<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

function first<T>(data: unknown): T | null {
  if (Array.isArray(data)) return (data[0] as T) ?? null;
  return (data as T) ?? null;
}

const BOOKING_SELECT = `
  *,
  category:service_categories(*),
  service:worker_services(*),
  customer:profiles!bookings_customer_id_fkey(id, full_name, phone, email, role),
  worker_profile:worker_profiles!bookings_worker_id_fkey(
    id, status, rating_avg, rating_count, jobs_completed, city, area,
    profile:profiles!worker_profiles_id_fkey(id, full_name, phone, email, role)
  ),
  review:reviews(*)
`;

function mapBooking(row: any): Booking {
  const workerProfile = row?.worker_profile ?? null;
  return {
    ...row,
    worker: workerProfile?.profile ?? null,
    worker_profile: workerProfile,
    review: Array.isArray(row?.review) ? row.review[0] ?? null : row?.review ?? null,
  } as Booking;
}

/* -------------------------------------------------------------------------- */
/* public catalogue                                                           */
/* -------------------------------------------------------------------------- */

export async function getCategories(activeOnly = true): Promise<ServiceCategory[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  let query = supabase.from("service_categories").select("*").order("sort_order", { ascending: true });
  if (activeOnly) query = query.eq("is_active", true);
  const { data } = await query;
  return asArray<ServiceCategory>(data);
}

export async function getCategoryBySlug(slug: string): Promise<ServiceCategory | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("service_categories")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  return first<ServiceCategory>(data);
}

export type WorkerCard = {
  id: string;
  status?: string;
  full_name: string | null;
  avatar_url: string | null;
  bio_en: string | null;
  bio_bn: string | null;
  skills: string[] | null;
  city: string | null;
  area: string | null;
  service_radius_km: number;
  experience_years: number;
  hourly_rate: number;
  rating_avg: number;
  rating_count: number;
  jobs_completed: number;
  created_at: string;
  min_price?: number;
  category_names?: string[];
};

export async function searchWorkers(params: {
  q?: string;
  categorySlug?: string;
  sort?: "rating" | "price";
  limit?: number;
}): Promise<WorkerCard[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  let categoryId: string | null = null;
  if (params.categorySlug) {
    const category = await getCategoryBySlug(params.categorySlug);
    if (!category) return [];
    categoryId = category.id;
  }

  let allowedWorkerIds: string[] | null = null;
  if (categoryId) {
    const { data: services } = await supabase
      .from("worker_services")
      .select("worker_id")
      .eq("category_id", categoryId)
      .eq("is_active", true);
    allowedWorkerIds = Array.from(new Set(asArray<{ worker_id: string }>(services).map((s) => s.worker_id)));
    if (allowedWorkerIds.length === 0) return [];
  }

  let query = supabase.from("worker_directory").select("*");
  if (allowedWorkerIds) query = query.in("id", allowedWorkerIds);
  if (params.q && params.q.trim()) {
    const term = params.q.trim().replace(/[%,]/g, "");
    query = query.or(`full_name.ilike.%${term}%,city.ilike.%${term}%,area.ilike.%${term}%`);
  }
  if (params.sort === "price") query = query.order("hourly_rate", { ascending: true });
  else query = query.order("rating_avg", { ascending: false }).order("jobs_completed", { ascending: false });
  query = query.limit(params.limit ?? 60);

  const { data } = await query;
  const workers = asArray<WorkerCard>(data);
  if (workers.length === 0) return [];

  const ids = workers.map((w) => w.id);
  const { data: services } = await supabase
    .from("worker_services")
    .select("worker_id, price, category_id")
    .in("worker_id", ids)
    .eq("is_active", true);

  const serviceRows = asArray<{ worker_id: string; price: number; category_id: string }>(services);
  const categories = await getCategories(false);
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name_en]));

  return workers.map((worker) => {
    const own = serviceRows.filter((s) => s.worker_id === worker.id);
    return {
      ...worker,
      min_price: own.length ? roundMoney(Math.min(...own.map((s) => Number(s.price)))) : Number(worker.hourly_rate ?? 0),
      category_names: Array.from(
        new Set(own.map((s) => categoryNameById.get(s.category_id)).filter(Boolean) as string[]),
      ),
    };
  });
}

export async function getWorkerDetail(id: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: worker } = await supabase
    .from("worker_directory")
    .select("*")
    .eq("id", id)
    .maybeSingle<WorkerCard>();
  if (!worker) return null;

  const { data: services } = await supabase
    .from("worker_services")
    .select("*, category:service_categories(*)")
    .eq("worker_id", id)
    .eq("is_active", true)
    .order("price", { ascending: true });

  const { data: reviews } = await supabase
    .from("reviews")
    .select("*, customer:profiles!reviews_customer_id_fkey(id, full_name, avatar_url)")
    .eq("worker_id", id)
    .order("created_at", { ascending: false })
    .limit(10);

  return {
    worker,
    services: asArray<WorkerService & { category: ServiceCategory | null }>(services),
    reviews: asArray<Review & { customer: Profile | null }>(reviews),
  };
}

export async function getWorkerServiceById(id: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("worker_services")
    .select("*, category:service_categories(*), worker:worker_directory!worker_services_worker_id_fkey(*)")
    .eq("id", id)
    .maybeSingle();

  return first<WorkerService & { category: ServiceCategory | null; worker: WorkerCard | null }>(data);
}

export async function getCategoriesWithWorkerCounts() {
  const categories = await getCategories(true);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return categories.map((c) => ({ ...c, worker_count: 0 }));

  const { data } = await supabase.from("worker_services").select("category_id, worker_id").eq("is_active", true);
  const rows = asArray<{ category_id: string; worker_id: string }>(data);
  return categories.map((category) => ({
    ...category,
    worker_count: new Set(rows.filter((r) => r.category_id === category.id).map((r) => r.worker_id)).size,
  }));
}

export async function getPlatformStats() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { workers: 0, categories: 0, jobs: 0, rating: 0 };
  }
  const [{ count: workers }, { count: categories }, { count: jobs }, { data: ratingRows }] = await Promise.all([
    supabase.from("worker_profiles").select("id", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("service_categories").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "completed"),
    supabase.from("worker_profiles").select("rating_avg").eq("status", "approved"),
  ]);

  const ratings = asArray<{ rating_avg: number }>(ratingRows).map((r) => Number(r.rating_avg)).filter((r) => r > 0);
  const rating = ratings.length ? roundMoney(ratings.reduce((a, b) => a + b, 0) / ratings.length) : 0;

  return { workers: workers ?? 0, categories: categories ?? 0, jobs: jobs ?? 0, rating };
}

/* -------------------------------------------------------------------------- */
/* customer                                                                   */
/* -------------------------------------------------------------------------- */

export async function getCustomerBookings(customerId: string): Promise<Booking[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("bookings")
    .select(BOOKING_SELECT)
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false });
  return asArray<any>(data).map(mapBooking);
}

export async function getBookingById(id: string): Promise<Booking | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.from("bookings").select(BOOKING_SELECT).eq("id", id).maybeSingle();
  return data ? mapBooking(data) : null;
}

export async function getPaymentsForBooking(bookingId: string): Promise<Payment[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("payments")
    .select("*")
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });
  return asArray<Payment>(data);
}

export async function getRefundsForBooking(bookingId: string): Promise<Refund[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("refunds")
    .select("*")
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });
  return asArray<Refund>(data);
}

/* -------------------------------------------------------------------------- */
/* worker                                                                     */
/* -------------------------------------------------------------------------- */

export async function getWorkerProfile(workerId: string): Promise<WorkerProfile | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("worker_profiles")
    .select("*, profile:profiles!worker_profiles_id_fkey(*)")
    .eq("id", workerId)
    .maybeSingle();
  return first<WorkerProfile>(data);
}

export async function getWorkerBookings(workerId: string): Promise<Booking[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("bookings")
    .select(BOOKING_SELECT)
    .eq("worker_id", workerId)
    .order("created_at", { ascending: false });
  return asArray<any>(data).map(mapBooking);
}

export async function getWorkerServices(workerId: string): Promise<WorkerService[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("worker_services")
    .select("*, category:service_categories(*)")
    .eq("worker_id", workerId)
    .order("created_at", { ascending: true });
  return asArray<WorkerService>(data);
}

export async function getBankAccount(workerId: string): Promise<BankAccount | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("bank_accounts")
    .select("id, worker_id, account_holder_name, account_number_last4, bank_name, branch_name, routing_number, account_type, is_verified, verified_at, created_at")
    .eq("worker_id", workerId)
    .maybeSingle();
  return first<BankAccount>(data);
}

export async function getWorkerPayouts(workerId: string): Promise<Payout[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("payouts")
    .select("*, booking:bookings!payouts_booking_id_fkey(code, scheduled_date, service_price, total_amount)")
    .eq("worker_id", workerId)
    .order("created_at", { ascending: false });
  return asArray<Payout>(data);
}

/* -------------------------------------------------------------------------- */
/* admin                                                                      */
/* -------------------------------------------------------------------------- */

export async function getCommissionPercent(): Promise<number> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return DEFAULT_COMMISSION_PERCENT;
  const { data } = await supabase
    .from("platform_settings")
    .select("value")
    .eq("key", "commission_percent")
    .maybeSingle();
  const raw = (data as { value?: unknown } | null)?.value;
  const parsed = typeof raw === "string" ? Number(raw) : Number(raw ?? NaN);
  return Number.isFinite(parsed) ? parsed : DEFAULT_COMMISSION_PERCENT;
}

export async function getAdminStats(): Promise<AdminStats> {
  const supabase = await createSupabaseServerClient();
  const empty: AdminStats = {
    grossBookings: 0,
    commissionRevenue: 0,
    payoutsReleased: 0,
    payoutsPending: 0,
    refundedAmount: 0,
    totalBookings: 0,
    completedBookings: 0,
    activeWorkers: 0,
    pendingWorkers: 0,
    customers: 0,
    monthlyRevenue: [],
    topCategories: [],
  };
  if (!supabase) return empty;

  const [{ data: bookings }, { data: payouts }, { data: refunds }, { data: workers }, { data: customers }, { data: categories }] =
    await Promise.all([
      supabase.from("bookings").select("id, status, payment_status, total_amount, commission_amount, created_at, category_id"),
      supabase.from("payouts").select("amount, status"),
      supabase.from("refunds").select("amount, status"),
      supabase.from("worker_profiles").select("id, status"),
      supabase.from("profiles").select("id").eq("role", "customer"),
      supabase.from("service_categories").select("id, name_en"),
    ]);

  const bookingRows = asArray<{
    id: string;
    status: string;
    payment_status: string;
    total_amount: number;
    commission_amount: number;
    created_at: string;
    category_id: string;
  }>(bookings);
  const payoutRows = asArray<{ amount: number; status: string }>(payouts);
  const refundRows = asArray<{ amount: number; status: string }>(refunds);
  const workerRows = asArray<{ id: string; status: string }>(workers);
  const categoryRows = asArray<{ id: string; name_en: string }>(categories);

  const paidBookings = bookingRows.filter(
    (b) => b.payment_status === "paid" || b.payment_status === "partially_refunded",
  );

  const monthly = new Map<string, number>();
  for (const booking of paidBookings) {
    const key = new Date(booking.created_at).toISOString().slice(0, 7);
    monthly.set(key, roundMoney((monthly.get(key) ?? 0) + Number(booking.total_amount)));
  }

  const categoryCounts = new Map<string, number>();
  for (const booking of bookingRows) {
    categoryCounts.set(booking.category_id, (categoryCounts.get(booking.category_id) ?? 0) + 1);
  }
  const nameById = new Map(categoryRows.map((c) => [c.id, c.name_en]));

  return {
    grossBookings: roundMoney(paidBookings.reduce((sum, b) => sum + Number(b.total_amount), 0)),
    commissionRevenue: roundMoney(paidBookings.reduce((sum, b) => sum + Number(b.commission_amount), 0)),
    payoutsReleased: roundMoney(
      payoutRows.filter((p) => p.status === "released").reduce((sum, p) => sum + Number(p.amount), 0),
    ),
    payoutsPending: roundMoney(
      payoutRows.filter((p) => p.status === "pending").reduce((sum, p) => sum + Number(p.amount), 0),
    ),
    refundedAmount: roundMoney(
      refundRows
        .filter((r) => r.status === "processed" || r.status === "approved")
        .reduce((sum, r) => sum + Number(r.amount), 0),
    ),
    totalBookings: bookingRows.length,
    completedBookings: bookingRows.filter((b) => b.status === "completed").length,
    activeWorkers: workerRows.filter((w) => w.status === "approved").length,
    pendingWorkers: workerRows.filter((w) => w.status === "pending").length,
    customers: asArray(customers).length,
    monthlyRevenue: Array.from(monthly.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, amount]) => ({ month, amount })),
    topCategories: Array.from(categoryCounts.entries())
      .map(([id, count]) => ({ name: nameById.get(id) ?? "—", bookings: count }))
      .sort((a, b) => b.bookings - a.bookings)
      .slice(0, 5),
  };
}

export async function getAdminWorkers(status?: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  let query = supabase
    .from("worker_profiles")
    .select("*, profile:profiles!worker_profiles_id_fkey(id, full_name, phone, email, is_blocked, created_at), bank:bank_accounts(is_verified, bank_name, account_number_last4)")
    .order("created_at", { ascending: false });
  if (status && status !== "all") query = query.eq("status", status);
  const { data } = await query;
  return asArray<WorkerProfile & { bank: { is_verified: boolean; bank_name: string; account_number_last4: string }[] }>(
    data,
  );
}

export async function getAdminCustomers(q?: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  let query = supabase
    .from("profiles")
    .select("*, bookings(count)")
    .eq("role", "customer")
    .order("created_at", { ascending: false })
    .limit(200);
  if (q && q.trim()) {
    const term = q.trim().replace(/[%,]/g, "");
    query = query.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%`);
  }
  const { data } = await query;
  return asArray<Profile & { bookings: { count: number }[] }>(data);
}

export async function getAdminBookings(status?: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  let query = supabase.from("bookings").select(BOOKING_SELECT).order("created_at", { ascending: false }).limit(200);
  if (status && status !== "all") query = query.eq("status", status as Booking["status"]);
  const { data } = await query;
  return asArray<any>(data).map(mapBooking);
}

export async function getAdminPayments() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("payments")
    .select("*, booking:bookings!payments_booking_id_fkey(code, customer_id, worker_id, status, worker_payout, commission_amount)")
    .order("created_at", { ascending: false })
    .limit(200);
  return asArray<Payment>(data);
}

export async function getAdminPayouts() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("payouts")
    .select("*, booking:bookings!payouts_booking_id_fkey(code, scheduled_date, total_amount, commission_amount)")
    .order("created_at", { ascending: false })
    .limit(200);
  return asArray<Payout>(data);
}

export async function getAdminRefunds() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("refunds")
    .select("*, booking:bookings!refunds_booking_id_fkey(code, customer_id, worker_id)")
    .order("created_at", { ascending: false })
    .limit(200);
  return asArray<Refund>(data);
}

export async function getAuditLogs(limit = 100): Promise<AuditLog[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  return asArray<AuditLog>(data);
}

export async function getCategoriesForAdmin(): Promise<ServiceCategory[]> {
  return getCategories(false);
}
