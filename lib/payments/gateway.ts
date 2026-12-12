import "server-only";

import { resolveAppUrl } from "@/lib/config/app-url";
import { flagEnv, readEnv } from "@/lib/config/env";
import { CURRENCY, fromMinorUnits, toMinorUnits } from "@/lib/money";
import { verifyRazorpayCheckoutSignature } from "@/lib/payments/verify";

/**
 * Payment gateway abstraction — Razorpay, India (INR).
 *
 * Only a server-side implementation exists: key secret, order creation, capture
 * and verification calls never reach the browser. The browser receives nothing
 * but the public key id and an order id.
 *
 * Online payment is OPTIONAL and OFF by default. It becomes available only when
 * `PAYMENT_ENABLED=true` AND a key id/secret pair exist AND the key prefix
 * matches `PAYMENT_MODE` (rzp_test_ / rzp_live_). No placeholder credential is
 * ever assumed, so a half-configured deployment shows "not enabled" instead of
 * pretending to charge a customer.
 */

export type PaymentMode = "test" | "live";

export type PaymentInitInput = {
  bookingId: string;
  bookingCode: string;
  amount: number;
  currency: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  customerCity?: string | null;
  productName: string;
  productCategory?: string | null;
};

export type PaymentInitResult = {
  /** Where the browser goes next: our own page that opens Razorpay Checkout. */
  redirectUrl: string;
  /** Provider order id — stored as payments.provider_ref. */
  providerRef: string;
  orderId: string;
  /** Public key id only. The secret never leaves the server. */
  publicKey: string;
  mode: PaymentMode;
  amountMinor: number;
  currency: string;
};

export type PaymentRef = {
  orderId: string;
  paymentId: string;
  /** Razorpay checkout handoff signature; absent for webhook-sourced checks. */
  signature?: string | null;
  /** Booking amount we expect the provider to have collected. */
  expectedAmount?: number;
  expectedCurrency?: string;
};

export type PaymentVerification = {
  paid: boolean;
  transactionId: string | null;
  amount: number | null;
  currency: string | null;
  status: string;
  method: string | null;
  raw: unknown;
};

export interface PaymentGateway {
  readonly id: string;
  readonly label: string;
  isConfigured(): boolean;
  mode(): PaymentMode;
  initiate(input: PaymentInitInput): Promise<PaymentInitResult>;
  verify(ref: PaymentRef): Promise<PaymentVerification>;
}

const RAZORPAY_API = "https://api.razorpay.com/v1";

/** Razorpay's minimum chargeable amount is ₹1.00 (100 paise). */
const MIN_AMOUNT_MINOR = 100;

type RazorpayPayment = {
  id?: string;
  order_id?: string | null;
  status?: string;
  amount?: number;
  currency?: string;
  method?: string;
  card?: { network?: string; last4?: string };
  bank?: string;
  wallet?: string;
  vpa?: string;
  error_description?: string | null;
};

type RazorpayError = { error?: { code?: string; description?: string } };

function describeMethod(payment: RazorpayPayment): string | null {
  const method = (payment.method ?? "").trim();
  if (!method) return null;
  if (method === "card" && payment.card) {
    const network = payment.card.network ?? "card";
    return payment.card.last4 ? `${network} ••••${payment.card.last4}` : network;
  }
  if (method === "upi" && payment.vpa) return `upi ${payment.vpa}`;
  if (method === "netbanking" && payment.bank) return `netbanking ${payment.bank}`;
  if (method === "wallet" && payment.wallet) return `wallet ${payment.wallet}`;
  return method;
}

export class RazorpayGateway implements PaymentGateway {
  readonly id = "razorpay";
  readonly label = "Razorpay (India · INR)";

  private keyId(): string {
    return readEnv("RAZORPAY_KEY_ID");
  }

  /** Public key id handed to Razorpay Checkout in the browser. Never the secret. */
  keyIdForBrowser(): string {
    return this.keyId();
  }

  private keySecret(): string {
    return readEnv("RAZORPAY_KEY_SECRET");
  }

  webhookSecret(): string {
    return readEnv("RAZORPAY_WEBHOOK_SECRET");
  }

  mode(): PaymentMode {
    return readEnv("PAYMENT_MODE").toLowerCase() === "live" ? "live" : "test";
  }

  /**
   * Reasons checkout must stay disabled. Every entry is a configuration fact,
   * never a secret value.
   */
  blockers(): string[] {
    const list: string[] = [];
    if (!flagEnv("PAYMENT_ENABLED")) list.push("payment_disabled");

    const selected = readEnv("PAYMENT_GATEWAY").toLowerCase();
    if (selected && selected !== this.id) list.push("gateway_not_supported");

    const keyId = this.keyId();
    if (!keyId) list.push("missing_key_id");
    if (!this.keySecret()) list.push("missing_key_secret");

    if (keyId.startsWith("rzp_live_") && this.mode() === "test") list.push("live_key_in_test_mode");
    if (keyId.startsWith("rzp_test_") && this.mode() === "live") list.push("test_key_in_live_mode");

    return list;
  }

  /** Non-blocking gaps: checkout works, but the async confirmation channel is off. */
  warnings(): string[] {
    const list: string[] = [];
    if (!this.webhookSecret()) list.push("missing_webhook_secret");
    if (this.mode() === "test") list.push("test_mode");
    return list;
  }

  isConfigured(): boolean {
    return this.blockers().length === 0;
  }

  private authHeader(): string {
    const raw = `${this.keyId()}:${this.keySecret()}`;
    return `Basic ${Buffer.from(raw, "utf8").toString("base64")}`;
  }

  private async call(path: string, init?: RequestInit): Promise<Response> {
    return fetch(`${RAZORPAY_API}${path}`, {
      ...init,
      headers: {
        authorization: this.authHeader(),
        "content-type": "application/json",
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
  }

  async initiate(input: PaymentInitInput): Promise<PaymentInitResult> {
    if (!this.isConfigured()) {
      throw new Error(`PAYMENT_NOT_CONFIGURED: ${this.blockers().join(",")}`);
    }

    const currency = (input.currency || CURRENCY).toUpperCase();
    const amountMinor = toMinorUnits(input.amount);
    if (amountMinor < MIN_AMOUNT_MINOR) throw new Error("PAYMENT_AMOUNT_TOO_SMALL");

    const response = await this.call("/orders", {
      method: "POST",
      body: JSON.stringify({
        amount: amountMinor,
        currency,
        // Razorpay caps `receipt` at 40 characters.
        receipt: input.bookingCode.slice(0, 40),
        notes: {
          bookingId: input.bookingId,
          bookingCode: input.bookingCode,
          mode: this.mode(),
        },
      }),
    });

    const payload = (await response.json().catch(() => null)) as
      | (RazorpayPayment & RazorpayError & { id?: string })
      | null;

    if (!response.ok || !payload?.id) {
      const reason = payload?.error?.description ?? `http_${response.status}`;
      throw new Error(`PAYMENT_INIT_FAILED: ${reason}`);
    }

    const base = await resolveAppUrl();
    return {
      redirectUrl: `${base}/payments/checkout?order=${encodeURIComponent(payload.id)}&booking=${encodeURIComponent(input.bookingId)}`,
      providerRef: payload.id,
      orderId: payload.id,
      publicKey: this.keyId(),
      mode: this.mode(),
      amountMinor,
      currency,
    };
  }

  async verify(ref: PaymentRef): Promise<PaymentVerification> {
    if (!this.isConfigured()) throw new Error("PAYMENT_NOT_CONFIGURED");

    const { orderId, paymentId } = ref;
    if (!orderId || !paymentId) throw new Error("PAYMENT_REFERENCE_MISSING");

    // 1. Checkout handoff signature. Skipped for webhook-sourced checks, which
    //    are authenticated by the webhook signature plus the API lookup below.
    if (ref.signature) {
      const signatureOk = verifyRazorpayCheckoutSignature({
        orderId,
        paymentId,
        signature: ref.signature,
        keySecret: this.keySecret(),
      });
      if (!signatureOk) {
        return {
          paid: false,
          transactionId: paymentId,
          amount: null,
          currency: null,
          status: "SIGNATURE_MISMATCH",
          method: null,
          raw: null,
        };
      }
    }

    // 2. Server-to-server lookup. The browser response and the webhook body are
    //    both treated as claims; only this call decides whether money arrived.
    let payment = await this.fetchPayment(paymentId);
    if (!payment) {
      return {
        paid: false,
        transactionId: paymentId,
        amount: null,
        currency: null,
        status: "NOT_FOUND",
        method: null,
        raw: null,
      };
    }

    if (payment.order_id && payment.order_id !== orderId) {
      return {
        paid: false,
        transactionId: payment.id ?? paymentId,
        amount: fromMinorUnits(payment.amount ?? 0),
        currency: (payment.currency ?? "").toUpperCase() || null,
        status: "ORDER_MISMATCH",
        method: describeMethod(payment),
        raw: payment,
      };
    }

    // 3. Accounts without auto-capture return "authorized"; capture it now so a
    //    verified payment is immediately usable for payout release.
    if ((payment.status ?? "").toLowerCase() === "authorized") {
      const captured = await this.capture(payment);
      if (captured) payment = captured;
    }

    const amountMinor = payment.amount ?? 0;
    const currency = (payment.currency ?? "").toUpperCase();
    const expectedCurrency = (ref.expectedCurrency ?? CURRENCY).toUpperCase();
    const amountOk =
      ref.expectedAmount === undefined || Math.abs(amountMinor - toMinorUnits(ref.expectedAmount)) <= 1;
    const status = (payment.status ?? "unknown").toUpperCase();
    const paid = status === "CAPTURED" && currency === expectedCurrency && amountOk;

    return {
      paid,
      transactionId: payment.id ?? paymentId,
      amount: fromMinorUnits(amountMinor),
      currency: currency || null,
      status,
      method: describeMethod(payment),
      raw: payment,
    };
  }

  private async fetchPayment(paymentId: string): Promise<RazorpayPayment | null> {
    const response = await this.call(`/payments/${encodeURIComponent(paymentId)}`);
    if (!response.ok) return null;
    return (await response.json().catch(() => null)) as RazorpayPayment | null;
  }

  private async capture(payment: RazorpayPayment): Promise<RazorpayPayment | null> {
    if (!payment.id || !payment.amount) return null;
    const response = await this.call(`/payments/${encodeURIComponent(payment.id)}/capture`, {
      method: "POST",
      body: JSON.stringify({ amount: payment.amount, currency: payment.currency ?? CURRENCY }),
    });
    if (!response.ok) {
      console.error("[payments] capture failed", response.status);
      return null;
    }
    return (await response.json().catch(() => null)) as RazorpayPayment | null;
  }
}

let cachedGateway: RazorpayGateway | null = null;

export function getPaymentGateway(): RazorpayGateway {
  if (!cachedGateway) cachedGateway = new RazorpayGateway();
  return cachedGateway;
}

/** True only when checkout may actually charge: flag + keys + matching mode. */
export function paymentGatewayConfigured(): boolean {
  return getPaymentGateway().isConfigured();
}

/** Human readable gateway name for the admin settings screen. */
export function getGatewayLabel(): string {
  return getPaymentGateway().label;
}

/** "test" until an operator explicitly sets PAYMENT_MODE=live. */
export function getGatewayMode(): PaymentMode {
  return getPaymentGateway().mode();
}

/** Safe, secret-free status for the admin screen and the health endpoint. */
export function paymentGatewayStatus(): {
  provider: string;
  label: string;
  enabled: boolean;
  mode: PaymentMode;
  blockers: string[];
  warnings: string[];
} {
  const gateway = getPaymentGateway();
  return {
    provider: gateway.id,
    label: gateway.label,
    enabled: gateway.isConfigured(),
    mode: gateway.mode(),
    blockers: gateway.blockers(),
    warnings: gateway.warnings(),
  };
}
