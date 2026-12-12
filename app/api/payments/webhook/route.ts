import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getPaymentGateway, paymentGatewayConfigured } from "@/lib/payments/gateway";
import { verifyHmacSha256 } from "@/lib/payments/verify";
import { recordVerifiedPayment } from "@/app/actions/payment";
import { CURRENCY, roundMoney } from "@/lib/money";

/**
 * Razorpay webhook: the asynchronous confirmation channel.
 *
 * Authenticated by the `x-razorpay-signature` HMAC over the RAW request body
 * using RAZORPAY_WEBHOOK_SECRET. The body is treated as a claim only — the
 * payment is always re-read from the Razorpay API before anything is recorded.
 * Retried/unrelated events answer 200 so Razorpay stops redelivering them.
 */

type RazorpayEvent = {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string | null;
        amount?: number;
        currency?: string;
        status?: string;
        method?: string;
      };
    };
    order?: { entity?: { id?: string; status?: string } };
  };
};

const HANDLED_EVENTS = new Set(["payment.captured", "payment.authorized", "order.paid", "payment.failed"]);

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!paymentGatewayConfigured()) {
    console.error("[payments] webhook rejected: gateway not enabled");
    return NextResponse.json({ ok: false, error: "gateway_not_enabled" }, { status: 503 });
  }

  const gateway = getPaymentGateway();
  const secret = gateway.webhookSecret();
  if (!secret) {
    console.error("[payments] webhook rejected: RAZORPAY_WEBHOOK_SECRET missing");
    return NextResponse.json({ ok: false, error: "webhook_secret_missing" }, { status: 503 });
  }

  if (!verifyHmacSha256(rawBody, signature, secret)) {
    console.error("[payments] webhook rejected: invalid signature");
    return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
  }

  let event: RazorpayEvent;
  try {
    event = JSON.parse(rawBody) as RazorpayEvent;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const eventName = (event.event ?? "").toLowerCase();
  if (eventName && !HANDLED_EVENTS.has(eventName)) {
    return NextResponse.json({ ok: true, ignored: "unhandled_event", event: eventName });
  }

  const payment = event.payload?.payment?.entity;
  const orderId = payment?.order_id ?? event.payload?.order?.entity?.id ?? null;
  const paymentId = payment?.id ?? null;

  if (!orderId || !paymentId) {
    return NextResponse.json({ ok: true, ignored: "missing_reference" });
  }

  const paymentStatus = (payment?.status ?? "").toLowerCase();
  if (paymentStatus && paymentStatus !== "captured" && paymentStatus !== "authorized") {
    return NextResponse.json({ ok: true, ignored: "not_captured", status: paymentStatus || "unknown" });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    console.error("[payments] webhook: service role client unavailable");
    return NextResponse.json({ ok: false, error: "server_not_configured" }, { status: 503 });
  }

  const { data: row } = await admin
    .from("payments")
    .select("booking_id")
    .eq("provider", gateway.id)
    .eq("provider_ref", orderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ booking_id: string }>();

  if (!row?.booking_id) {
    return NextResponse.json({ ok: true, ignored: "unknown_order" });
  }

  const { data: booking } = await admin
    .from("bookings")
    .select("id, total_amount, payment_status")
    .eq("id", row.booking_id)
    .maybeSingle<{ id: string; total_amount: number; payment_status: string }>();

  if (!booking) return NextResponse.json({ ok: true, ignored: "unknown_booking" });
  if (booking.payment_status === "paid") {
    return NextResponse.json({ ok: true, ignored: "already_paid" });
  }

  try {
    const verification = await gateway.verify({
      orderId,
      paymentId,
      expectedAmount: Number(booking.total_amount),
      expectedCurrency: CURRENCY,
    });

    if (!verification.paid) {
      console.error("[payments] webhook verification not paid", verification.status);
      return NextResponse.json({ ok: true, ignored: "not_verified", status: verification.status });
    }

    const paidAmount = roundMoney(verification.amount ?? 0);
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

    if (!result.ok) {
      console.error("[payments] webhook could not record payment", result.error);
      return NextResponse.json({ ok: false, error: "record_failed" }, { status: 500 });
    }

    return NextResponse.json({ ok: true, recorded: true });
  } catch (error) {
    console.error("[payments] webhook verification error", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "verification_error" }, { status: 500 });
  }
}
