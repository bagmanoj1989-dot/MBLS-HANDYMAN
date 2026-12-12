import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getPaymentGateway, paymentGatewayConfigured } from "@/lib/payments/gateway";
import { recordVerifiedPayment } from "@/app/actions/payment";
import { appUrlFromRequest } from "@/lib/config/app-url";
import { roundMoney } from "@/lib/money";

/**
 * Browser return URL from the hosted checkout (success / fail / cancel).
 * The redirect itself is never trusted: a payment is only recorded after the
 * server validates it with the provider.
 */
async function handle(request: Request) {
  const url = new URL(request.url);
  let valId = url.searchParams.get("val_id");
  let tranId = url.searchParams.get("tran_id");

  if (request.method === "POST") {
    const body = await request.text();
    const params = new URLSearchParams(body);
    valId = valId ?? params.get("val_id");
    tranId = tranId ?? params.get("tran_id");
  }

  const origin = appUrlFromRequest(request);

  if (!tranId) {
    return NextResponse.redirect(`${origin}/dashboard/customer?payment=unknown`, 303);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(`${origin}/dashboard/customer?payment=unconfigured`, 303);
  }

  const { data: booking } = await admin
    .from("bookings")
    .select("id, total_amount, payment_status")
    .eq("booking_code", tranId)
    .maybeSingle<{ id: string; total_amount: number; payment_status: string }>();

  const target = booking
    ? `${origin}/dashboard/customer/bookings/${booking.id}`
    : `${origin}/dashboard/customer`;

  if (!booking) return NextResponse.redirect(`${target}?payment=unknown`, 303);

  if (booking.payment_status === "paid") {
    return NextResponse.redirect(`${target}?payment=success`, 303);
  }

  if (!valId || !paymentGatewayConfigured()) {
    return NextResponse.redirect(`${target}?payment=pending`, 303);
  }

  const gateway = getPaymentGateway();
  try {
    const verification = await gateway.verify(valId);
    if (!verification.paid) {
      return NextResponse.redirect(`${target}?payment=failed`, 303);
    }

    const paidAmount = roundMoney(verification.amount ?? 0);
    if (paidAmount + 0.01 < roundMoney(Number(booking.total_amount))) {
      return NextResponse.redirect(`${target}?payment=mismatch`, 303);
    }

    const result = await recordVerifiedPayment({
      bookingId: booking.id,
      provider: gateway.id,
      transactionId: verification.transactionId ?? tranId,
      amount: paidAmount,
      currency: verification.currency ?? "BDT",
      method: verification.method,
      providerRef: valId,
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
