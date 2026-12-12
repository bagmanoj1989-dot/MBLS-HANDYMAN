import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth";
import { canPay, type BookingStatus, type PaymentStatus } from "@/lib/booking";
import { getPaymentGateway, paymentGatewayConfigured } from "@/lib/payments/gateway";
import { appUrlFromRequest } from "@/lib/config/app-url";
import { writeAudit } from "@/lib/audit";
import { CURRENCY } from "@/lib/money";

function backToBooking(request: Request, bookingId: string, flag: string) {
  const origin = appUrlFromRequest(request);
  return NextResponse.redirect(`${origin}/dashboard/customer/bookings/${bookingId}?payment=${flag}`, 303);
}

/**
 * Starts a Razorpay (INR) checkout session.
 *
 * The key secret never leaves the server: the browser only ever receives the
 * public key id and an order id, both handed to our own /payments/checkout page.
 * Payments stay disabled unless PAYMENT_ENABLED=true and the test/live key pair
 * matches PAYMENT_MODE.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    const origin = appUrlFromRequest(request);
    return NextResponse.redirect(`${origin}/login?next=/dashboard/customer`, 303);
  }

  const form = await request.formData();
  const bookingId = String(form.get("bookingId") ?? "");
  if (!bookingId) return backToBooking(request, "", "invalid");

  const supabase = await createSupabaseServerClient();
  if (!supabase) return backToBooking(request, bookingId, "unconfigured");

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, booking_code, customer_id, worker_id, status, payment_status, total_amount, scheduled_date")
    .eq("id", bookingId)
    .maybeSingle<{
      id: string;
      booking_code: string;
      customer_id: string;
      worker_id: string;
      status: BookingStatus;
      payment_status: PaymentStatus;
      total_amount: number;
      scheduled_date: string;
    }>();

  if (!booking || booking.customer_id !== user.id) {
    return backToBooking(request, bookingId, "notfound");
  }

  if (!canPay({ bookingStatus: booking.status, paymentStatus: booking.payment_status })) {
    return backToBooking(request, booking.id, "notpayable");
  }

  if (!paymentGatewayConfigured()) {
    return backToBooking(request, booking.id, "unconfigured");
  }

  const gateway = getPaymentGateway();

  try {
    const init = await gateway.initiate({
      bookingId: booking.id,
      bookingCode: booking.booking_code,
      amount: Number(booking.total_amount),
      currency: CURRENCY,
      customerName: user.profile?.full_name ?? "MBLS customer",
      customerPhone: user.profile?.phone ?? "",
      customerEmail: user.email,
      customerCity: user.profile?.city ?? null,
      productName: `MBLS booking ${booking.booking_code}`,
      productCategory: "Handyman services",
    });

    const admin = createSupabaseAdminClient();
    if (admin) {
      const baseRow = {
        booking_id: booking.id,
        provider: gateway.id,
        provider_ref: init.providerRef,
        amount: Number(booking.total_amount),
        currency: init.currency,
        status: "pending" as PaymentStatus,
      };
      // gateway_mode is added by 0004_razorpay_inr.sql; fall back to the base row
      // so an un-migrated database never blocks the customer flow.
      const { error } = await admin
        .from("payments")
        .insert({ ...baseRow, gateway_mode: init.mode });
      if (error) await admin.from("payments").insert(baseRow);
    }

    await writeAudit({
      actorId: user.id,
      actorRole: user.role,
      action: "payment.initiated",
      entityType: "booking",
      entityId: booking.id,
      metadata: {
        provider: gateway.id,
        mode: init.mode,
        orderId: init.orderId,
        amount: Number(booking.total_amount),
        currency: init.currency,
      },
    });

    return NextResponse.redirect(init.redirectUrl, 303);
  } catch (error) {
    console.error("[payments] initiate failed", error instanceof Error ? error.message : error);
    return backToBooking(request, booking.id, "error");
  }
}
