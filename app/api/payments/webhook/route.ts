import { NextResponse } from "next/server";
import { getPaymentGateway, paymentGatewayConfigured } from "@/lib/payments/gateway";
import { recordVerifiedPayment } from "@/app/actions/payment";
import { verifyWebhookSignature } from "@/lib/payments/verify";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { roundMoney } from "@/lib/money";
import { readEnv } from "@/lib/config/env";

/**
 * Provider webhook / IPN endpoint.
 *
 * Two accepted shapes:
 * 1. Hosted gateway IPN (SSLCommerz): form-encoded `val_id` (+ `tran_id`, `store_id`).
 *    The payment is confirmed by an outbound server-to-server validation call, never
 *    by trusting the request body.
 * 2. Signed JSON webhook: `x-mbls-signature: sha256=<hmac>` over the raw body using
 *    PAYMENT_WEBHOOK_SECRET, for gateways that push a signed event.
 */
export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  const rawBody = await request.text();

  if (contentType.includes("application/json")) {
    return handleSignedJson(request, rawBody);
  }

  const params = new URLSearchParams(rawBody);
  const valId = params.get("val_id");
  const tranId = params.get("tran_id");
  const storeId = params.get("store_id");

  if (!valId || !tranId) {
    return NextResponse.json({ ok: false, error: "missing_val_id" }, { status: 400 });
  }

  if (!paymentGatewayConfigured()) {
    return NextResponse.json({ ok: false, error: "gateway_not_configured" }, { status: 503 });
  }

  const expectedStore = readEnv("SSLCOMMERZ_STORE_ID");
  if (storeId && expectedStore && storeId !== expectedStore) {
    return NextResponse.json({ ok: false, error: "store_mismatch" }, { status: 400 });
  }

  const gateway = getPaymentGateway();
  let verification;
  try {
    verification = await gateway.verify(valId);
  } catch (error) {
    console.error("[payments] ipn validation failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "validation_failed" }, { status: 502 });
  }

  if (!verification.paid) {
    return NextResponse.json({ ok: true, ignored: true, status: verification.status });
  }

  // Resolve the booking from our own records, never from the posted amount.
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ ok: false, error: "server_not_configured" }, { status: 503 });

  const { data: booking } = await admin
    .from("bookings")
    .select("id, total_amount")
    .eq("booking_code", tranId)
    .maybeSingle<{ id: string; total_amount: number }>();

  if (!booking) return NextResponse.json({ ok: false, error: "booking_not_found" }, { status: 404 });

  const paidAmount = roundMoney(verification.amount ?? 0);
  if (paidAmount + 0.01 < roundMoney(Number(booking.total_amount))) {
    console.error("[payments] amount mismatch", { tranId, paidAmount, expected: booking.total_amount });
    return NextResponse.json({ ok: false, error: "amount_mismatch" }, { status: 400 });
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

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 500 });
  }

  return NextResponse.json({ ok: true, alreadyRecorded: result.alreadyRecorded ?? false });
}

async function handleSignedJson(request: Request, rawBody: string) {
  const secret = readEnv("PAYMENT_WEBHOOK_SECRET");
  const header = request.headers.get("x-mbls-signature");
  const signature = header?.replace(/^sha256=/, "") ?? null;

  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
  }

  let payload: {
    bookingId?: string;
    transactionId?: string;
    amount?: number;
    currency?: string;
    status?: string;
    method?: string;
    provider?: string;
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  if (!payload.bookingId || !payload.transactionId) {
    return NextResponse.json({ ok: false, error: "missing_fields" }, { status: 400 });
  }
  if ((payload.status ?? "").toLowerCase() !== "paid" && (payload.status ?? "").toLowerCase() !== "success") {
    return NextResponse.json({ ok: true, ignored: true, status: payload.status ?? "unknown" });
  }

  const result = await recordVerifiedPayment({
    bookingId: payload.bookingId,
    provider: payload.provider ?? "signed-webhook",
    transactionId: payload.transactionId,
    amount: Number(payload.amount ?? 0),
    currency: payload.currency ?? "BDT",
    method: payload.method ?? null,
    raw: payload,
  });

  if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: 500 });
  return NextResponse.json({ ok: true, alreadyRecorded: result.alreadyRecorded ?? false });
}
