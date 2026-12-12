import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * HMAC-SHA256 helpers for payment provider signatures.
 *
 * Lives outside the `"use server"` action module because Server Action files may
 * only export async functions. All comparisons are constant time.
 */

/** Lowercase hex HMAC-SHA256 of `payload` keyed with `secret`. */
export function hmacSha256Hex(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * Verifies an HMAC-SHA256 signature produced by a provider over the raw body
 * (Razorpay sends `x-razorpay-signature` as plain lowercase hex).
 */
export function verifyHmacSha256(rawBody: string, signature: string | null, secret: string): boolean {
  if (!secret || !signature) return false;
  const expected = hmacSha256Hex(rawBody, secret);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature.trim().replace(/^sha256=/, "").toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** @deprecated legacy name kept for existing imports. */
export const verifyWebhookSignature = verifyHmacSha256;

/**
 * Razorpay checkout handoff signature.
 *
 * Razorpay Checkout returns `razorpay_payment_id`, `razorpay_order_id` and
 * `razorpay_signature`; the signature is HMAC-SHA256 of
 * `"<order_id>|<payment_id>"` keyed with the API key secret. A browser cannot
 * forge this without the secret, which never leaves the server.
 */
export function verifyRazorpayCheckoutSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string | null;
  keySecret: string;
}): boolean {
  const { orderId, paymentId, signature, keySecret } = input;
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  return verifyHmacSha256(`${orderId}|${paymentId}`, signature, keySecret);
}
