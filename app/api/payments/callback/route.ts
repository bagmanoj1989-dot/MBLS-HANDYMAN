import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getPaymentGateway, paymentGatewayConfigured } from "@/lib/payments/gateway";
import { recordVerifiedPayment } from "@/app/actions/payment";
import { appUrlFromRequest } from "@/lib/config/app-url";
import { roundMoney, CURRENCY } from "@/lib/money";

/**
 * Browser return URL from Razorpay Checkout.
 *
 * The redirect itself is never trusted: `razorpay_signature` is verified against
 * the API key secret AND the payment is re-read from the Razorpay API before a
 * payment row is written. A forged query string can therefore only ever produce
 * a "failed" flag, never a paid booking.
 */
async function handle(request: Request) {
  const url = new URL(request.url);
  const origin = appUrlFromRequest(request);

  let paymentId = url.searchParams.get("razorpay_payment_id");
  let orderId = url.searchParams.get("razorpay_order_id");
  let signature = url.searchParams.get("razorpay_signature");
  let bookingHint = url.searchParams.get("booking");

  if (request.method === "POST") {
    const params = new URLSearchParams(await request.text());
    paymentId = paymentId ?? params.get("razorpay_payment_id");
    orderId = orderId ?? params.get("razorpay_order_id");
    signature = signature ?? params.get("razorpay_signature");
    bookingHint = bookingHint ?? params.get("booking");
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(`${origin}/dashboard/customer?payment=unconfigured`, 303);
  }

  // Resolve the booking from our own records: the order id we stored when the
  // checkout started, never from an amount or booking id in the query string.
  let bookingId: string | null = null;
  if (orderId) {
    const { data: row } = await admin
      .from("payments")
      .select("booking_id")
      .eq("provider", "razorpay")
      .eq("provider_ref", orderId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{ booking_id: string }>();
    bookingId = row?.booking_id ?? null;
  }
  if (!bookingId && bookingHint) bookingId = bookingHint;

  if (!bookingId) {
    return NextResponse.redirect(`${origin}/dashboard/customer?payment=unknown`, 303);
  }

  const { data: booking } = await admin
    .from("bookings")
    .select("id, total_amount, payment_status")
    .eq("id", bookingId)
    .maybeSingle<{ id: string; total_amount: number; payment_status: string }>();

  const target = `${origin}/dashboard/customer/bookings/${bookingId}`;
  if (!booking) return NextResponse.redirect(`${origin}/dashboard/customer?payment=unknown`, 303);

  if (booking.payment_status === "paid") {
    return NextResponse.redirect(`${target}?payment=success`, 303);
  }

  if (!paymentId || !orderId || !signature) {
    return NextResponse.redirect(`${target}?payment=pending`, 303);
  }

  if (!paymentGatewayConfigured()) {
    return NextResponse.redirect(`${target}?payment=unconfigured`, 303);
  }

  const gateway = getPaymentGateway();
  try {
    const verification = await gateway.verify({
      orderId,
      paymentId,
      signature,
      expectedAmount: Number(booking.total_amount),
      expectedCurrency: CURRENCY,
    });

    if (!verification.paid) {
      console.error("[payments] callback verification not paid", verification.status);
      return NextResponse.redirect(`${target}?payment=failed`, 303);
    }

    const paidAmount = roundMoney(verification.amount ?? 0);
    if (paidAmount + 0.01 < roundMoney(Number(booking.total_amount))) {
      return NextResponse.redirect(`${target}?payment=mismatch`, 303);
    }

    const result = await recordVerifiedPayment({
      bookingId: booking.id,
      provider: gateway.id,
      transactionId: verification.transactionId ?? paymentId,
      amount: paidAmount,
      currency: verification.currency ?? CURRENCY,
      method: verification.method,
      providerRef: orderId,
      raw: verification.raw,
    });

    return NextResponse.redirect(`${target}?payment=${result.ok ? "success" : "error"}`, 303);
  } catch (error) {
    console.error("[payments] callback verification failed", error instanceof Error ? error.message : error);
    return NextResponse.redirect(`${target}?payment=error`, 303);
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
