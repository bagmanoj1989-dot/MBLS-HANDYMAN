import { z } from "zod";
import { MAX_COMMISSION_PERCENT, MIN_COMMISSION_PERCENT } from "./money";

/** Bangladeshi/international E.164 mobile numbers. */
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, "Use international format, e.g. +8801712345678");

export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code");

export const emailSchema = z.email("Enter a valid email address");

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Too long");

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(80),
  phone: phoneSchema,
  role: z.enum(["customer", "worker"]),
  city: z.string().trim().max(60).optional().or(z.literal("")),
  area: z.string().trim().max(60).optional().or(z.literal("")),
});

export const bookingSchema = z.object({
  workerId: z.uuid("Choose a worker"),
  workerServiceId: z.uuid("Choose a service"),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  scheduledSlot: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time"),
  address: z.string().trim().min(10, "Enter a complete address").max(400),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const workerProfileSchema = z.object({
  bio: z.string().trim().max(1000).optional().or(z.literal("")),
  skills: z.string().trim().max(300).optional().or(z.literal("")),
  city: z.string().trim().max(60).optional().or(z.literal("")),
  area: z.string().trim().max(60).optional().or(z.literal("")),
  experienceYears: z.coerce.number().int().min(0).max(60),
  hourlyRate: z.coerce.number().min(0).max(1_000_000),
  serviceRadiusKm: z.coerce.number().int().min(1).max(100),
  nidNumber: z
    .string()
    .trim()
    .regex(/^(\d{10}|\d{13}|)$/, "National ID must be 10 or 13 digits")
    .optional()
    .or(z.literal("")),
});

export const workerServiceSchema = z.object({
  categoryId: z.uuid("Choose a category"),
  title: z.string().trim().min(3, "Enter a service title").max(120),
  price: z.coerce.number().min(1, "Price must be greater than zero").max(1_000_000),
  durationMinutes: z.coerce.number().int().min(15).max(1440),
});

export const bankAccountSchema = z.object({
  accountHolderName: z.string().trim().min(3, "Enter the account holder name").max(120),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{8,20}$/, "Account number must be 8-20 digits"),
  bankName: z.string().trim().min(2, "Enter the bank name").max(120),
  branchName: z.string().trim().max(120).optional().or(z.literal("")),
  routingNumber: z
    .string()
    .trim()
    .regex(/^(\d{9}|)$/, "Routing number must be 9 digits")
    .optional()
    .or(z.literal("")),
  accountType: z.enum(["savings", "current"]),
});

export const categorySchema = z.object({
  nameEn: z.string().trim().min(2, "Enter an English name").max(80),
  nameBn: z.string().trim().max(80).optional().or(z.literal("")),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes")
    .max(60),
  icon: z.string().trim().max(8).optional().or(z.literal("")),
  basePrice: z.coerce.number().min(0).max(1_000_000),
  sortOrder: z.coerce.number().int().min(0).max(9999),
  descriptionEn: z.string().trim().max(400).optional().or(z.literal("")),
  descriptionBn: z.string().trim().max(400).optional().or(z.literal("")),
});

export const commissionSchema = z.object({
  percent: z.coerce
    .number()
    .min(MIN_COMMISSION_PERCENT, "Commission cannot be negative")
    .max(MAX_COMMISSION_PERCENT, `Commission cannot exceed ${MAX_COMMISSION_PERCENT}%`),
});

export const refundSchema = z.object({
  bookingId: z.uuid(),
  amount: z.coerce.number().min(1, "Refund must be greater than zero"),
  reason: z.string().trim().min(5, "Explain the refund reason").max(400),
});

export const reviewSchema = z.object({
  bookingId: z.uuid(),
  rating: z.coerce.number().int().min(1, "Choose a rating").max(5),
  comment: z.string().trim().max(600).optional().or(z.literal("")),
});

export const cancelBookingSchema = z.object({
  bookingId: z.uuid(),
  reason: z.string().trim().max(300).optional().or(z.literal("")),
});

/** Alias used by the customer booking actions. */
export const cancelSchema = cancelBookingSchema;

/** Admin release of a completed booking's payout. */
export const payoutReleaseSchema = z.object({
  bookingId: z.uuid("Choose a booking"),
});

export type FieldErrors = Record<string, string>;

/** Convert a ZodError into a flat { field: message } map for form rendering. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}

export type ActionResult = {
  ok: boolean;
  /** Human readable error (present when ok === false). */
  error?: string;
  message?: string;
  errors?: FieldErrors;
  data?: Record<string, unknown>;
};
