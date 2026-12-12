import type { BookingStatus, PaymentStatus, PayoutStatus, WorkerStatus } from "./booking";

export type UserRole = "customer" | "worker" | "admin";

export type Profile = {
  id: string;
  role: UserRole;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  avatar_url: string | null;
  preferred_language: "en" | "bn";
  is_blocked: boolean;
  created_at: string;
};

export type ServiceCategory = {
  id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  description_en: string | null;
  description_bn: string | null;
  icon: string | null;
  base_price: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
};

export type WorkerProfile = {
  id: string;
  status: WorkerStatus;
  bio_en: string | null;
  bio_bn: string | null;
  skills: string[] | null;
  city: string | null;
  area: string | null;
  latitude: number | null;
  longitude: number | null;
  service_radius_km: number;
  experience_years: number;
  hourly_rate: number;
  rating_avg: number;
  rating_count: number;
  jobs_completed: number;
  nid_number: string | null;
  approved_at: string | null;
  approved_by: string | null;
  rejection_reason: string | null;
  created_at: string;
  profile?: Profile | null;
};

export type WorkerService = {
  id: string;
  worker_id: string;
  category_id: string;
  title_en: string;
  title_bn: string | null;
  description: string | null;
  price: number;
  duration_minutes: number;
  is_active: boolean;
  created_at: string;
  category?: ServiceCategory | null;
  worker?: WorkerProfile | null;
};

export type BankAccount = {
  id: string;
  worker_id: string;
  account_holder_name: string;
  account_number_last4: string;
  bank_name: string;
  branch_name: string | null;
  routing_number: string | null;
  account_type: "savings" | "current";
  is_verified: boolean;
  verified_at: string | null;
  created_at: string;
};

export type Booking = {
  id: string;
  code: string;
  customer_id: string;
  worker_id: string;
  category_id: string;
  worker_service_id: string | null;
  status: BookingStatus;
  scheduled_date: string;
  scheduled_slot: string;
  address: string;
  notes: string | null;
  service_price: number;
  total_amount: number;
  commission_percent: number;
  commission_amount: number;
  worker_payout: number;
  payment_status: PaymentStatus;
  accepted_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  customer?: Profile | null;
  worker?: Profile | null;
  category?: ServiceCategory | null;
  service?: WorkerService | null;
  review?: Review | null;
  payouts?: Payout[] | null;
};

export type Payment = {
  id: string;
  booking_id: string;
  provider: string;
  provider_ref: string | null;
  transaction_id: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  method: string | null;
  verified_at: string | null;
  created_at: string;
  booking?: Booking | null;
};

export type Payout = {
  id: string;
  booking_id: string;
  worker_id: string;
  amount: number;
  commission_amount: number;
  status: PayoutStatus;
  bank_account_id: string | null;
  reference: string | null;
  released_at: string | null;
  created_at: string;
  booking?: Booking | null;
};

export type Refund = {
  id: string;
  booking_id: string;
  payment_id: string;
  amount: number;
  reason: string;
  status: "requested" | "approved" | "rejected" | "processed";
  requested_by: string | null;
  processed_by: string | null;
  processed_at: string | null;
  created_at: string;
  booking?: Booking | null;
};

export type Review = {
  id: string;
  booking_id: string;
  customer_id: string;
  worker_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  customer?: Profile | null;
};

export type AuditLog = {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export type SessionUser = {
  id: string;
  role: UserRole;
  fullName: string;
  phone: string | null;
  email: string | null;
  locale: "en" | "bn";
  /** Raw profile row fields needed by the payment gateway payload. */
  profile: {
    full_name: string | null;
    phone: string | null;
    city: string | null;
  };
};

export type AdminStats = {
  grossBookings: number;
  commissionRevenue: number;
  payoutsReleased: number;
  payoutsPending: number;
  refundedAmount: number;
  totalBookings: number;
  completedBookings: number;
  activeWorkers: number;
  pendingWorkers: number;
  customers: number;
  monthlyRevenue: { month: string; amount: number }[];
  topCategories: { name: string; bookings: number }[];
};

export function displayName(profile?: Profile | null, fallback = "MBLS user"): string {
  return profile?.full_name?.trim() || profile?.phone || fallback;
}
