import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth";
import { canPay, type BookingStatus, type PaymentStatus } from "@/lib/booking";
import { getPaymentGateway, paymentGatewayConfigured } from "@/lib/payments/gateway";
import { APP_URL } from "@/lib/supabase/config";
import { writeAudit } from "@/lib/audit";

function backToBooking(request: Request, bookingId: string, flag: string) {
  const origin = APP_URL || new URL(request.url).origin;
  return NextResponse.redirect(`${origin}/dashboard/customer/bookings/${bookingId}?payment=${flag}`, 303);
}

/**
 * Starts a hosted-checkout payment session.
 * The gateway credentials never leave the server; the browser only receives the
 * provider's redirect URL.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    const origin = APP_URL || new URL(request.url).origin;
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
  const origin = APP_URL || new URL(request.url).origin;

  try {
    const init = await gateway.initiate({
      bookingId: booking.id,
      bookingCode: booking.booking_code,
      amount: Number(booking.total_amount),
      currency: "BDT",
      customerName: user.profile?.full_name ?? "MBLS customer",
      customerPhone: user.profile?.phone ?? "",
      customerEmail: user.email,
      customerCity: user.profile?.city ?? null,
      productName: `MBLS booking ${booking.booking_code}`,
      productCategory: "Handyman services",
    });

    const admin = createSupabaseAdminClient();
    if (admin) {
      await admin.from("payments").insert({
        booking_id: booking.id,
        provider: gateway.id,
        provider_ref: init.providerRef,
        amount: Number(booking.total_amount),
        currency: "BDT",
        status: "pending",
      });
    }

    await writeAudit({
      actorId: user.id,
      actorRole: user.role,
      action: "payment.initiated",
      entityType: "booking",
      entityId: booking.id,
      metadata: { provider: gateway.id, amount: Number(booking.total_amount) },
    });

    return NextResponse.redirect(init.redirectUrl, 303);
  } catch (error) {
    console.error("[payments] initiate failed", error instanceof Error ? error.message : error);
    return backToBooking(request, booking.id, "error");
  }
}
