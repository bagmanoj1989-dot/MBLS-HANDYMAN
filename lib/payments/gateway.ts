import "server-only";

import { resolveAppUrl } from "@/lib/config/app-url";
import { readEnv } from "@/lib/config/env";

/**
 * Payment gateway abstraction. Only a server-side implementation exists:
 * store credentials and verification calls never reach the browser.
 *
 * The gateway is OPTIONAL: without real store credentials every entry point
 * reports "not configured" and the customer flows continue to work (pay on
 * completion / offline settlement). No placeholder credential is ever assumed.
 */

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
  redirectUrl: string;
  providerRef: string;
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
  initiate(input: PaymentInitInput): Promise<PaymentInitResult>;
  verify(valId: string): Promise<PaymentVerification>;
}

const SANDBOX_BASE = "https://sandbox.sslcommerz.com";
const LIVE_BASE = "https://securepay.sslcommerz.com";

/** Live endpoints are only used when an operator explicitly sets SSLCOMMERZ_SANDBOX=false. */
function gatewayBase(): string {
  return readEnv("SSLCOMMERZ_SANDBOX") === "false" ? LIVE_BASE : SANDBOX_BASE;
}

function storeId(): string {
  return readEnv("SSLCOMMERZ_STORE_ID");
}

function storePassword(): string {
  return readEnv("SSLCOMMERZ_STORE_PASSWORD");
}

export class SslcommerzGateway implements PaymentGateway {
  readonly id = "sslcommerz";
  readonly label = "SSLCommerz";

  isConfigured(): boolean {
    return Boolean(storeId() && storePassword());
  }

  async initiate(input: PaymentInitInput): Promise<PaymentInitResult> {
    if (!this.isConfigured()) throw new Error("PAYMENT_NOT_CONFIGURED");

    // Canonical URL: explicit setting, otherwise the public URL of this request.
    const base = await resolveAppUrl();
    const callbackToken = readEnv("PAYMENT_WEBHOOK_SECRET");
    const tokenQuery = callbackToken ? `?token=${encodeURIComponent(callbackToken)}` : "";

    const body = new URLSearchParams({
      store_id: storeId(),
      store_passwd: storePassword(),
      total_amount: input.amount.toFixed(2),
      currency: input.currency || "BDT",
      tran_id: input.bookingCode,
      success_url: `${base}/payments/return?result=success${tokenQuery ? "&" + tokenQuery.slice(1) : ""}`,
      fail_url: `${base}/payments/return?result=fail${tokenQuery ? "&" + tokenQuery.slice(1) : ""}`,
      cancel_url: `${base}/payments/return?result=cancel${tokenQuery ? "&" + tokenQuery.slice(1) : ""}`,
      ipn_url: `${base}/api/payments/ipn${tokenQuery}`,
      cus_name: input.customerName || "MBLS customer",
      cus_email: input.customerEmail || "customer@mbls.local",
      cus_add1: "Dhaka",
      cus_city: input.customerCity || "Dhaka",
      cus_country: "Bangladesh",
      cus_phone: input.customerPhone || "01700000000",
      shipping_method: "NO",
      product_name: input.productName,
      product_category: input.productCategory || "Home service",
      product_profile: "general",
      value_a: input.bookingId,
    });

    const response = await fetch(`${gatewayBase()}/gwprocess/v4/api.php`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });

    if (!response.ok) throw new Error(`PAYMENT_GATEWAY_HTTP_${response.status}`);

    const payload = (await response.json()) as {
      status?: string;
      GatewayPageURL?: string;
      sessionkey?: string;
      failedreason?: string;
    };

    if (payload.status !== "SUCCESS" || !payload.GatewayPageURL) {
      throw new Error(`PAYMENT_INIT_FAILED: ${payload.failedreason ?? payload.status ?? "unknown"}`);
    }

    return { redirectUrl: payload.GatewayPageURL, providerRef: payload.sessionkey ?? input.bookingCode };
  }

  async verify(valId: string): Promise<PaymentVerification> {
    if (!this.isConfigured()) throw new Error("PAYMENT_NOT_CONFIGURED");
    if (!valId) throw new Error("PAYMENT_VAL_ID_MISSING");

    const url = new URL(`${gatewayBase()}/validator/api/validationserverAPI.php`);
    url.searchParams.set("val_id", valId);
    url.searchParams.set("store_id", storeId());
    url.searchParams.set("store_passwd", storePassword());
    url.searchParams.set("format", "json");

    const response = await fetch(url.toString(), { cache: "no-store" });
    if (!response.ok) throw new Error(`PAYMENT_VERIFY_HTTP_${response.status}`);

    const payload = (await response.json()) as {
      status?: string;
      amount?: string;
      currency?: string;
      tran_id?: string;
      bank_tran_id?: string;
      card_type?: string;
      card_issuer?: string;
      risk_level?: string;
    };

    const status = (payload.status ?? "").toUpperCase();
    const paid = status === "VALID" || status === "VALIDATED";

    return {
      paid,
      transactionId: payload.bank_tran_id ?? payload.tran_id ?? null,
      amount: payload.amount ? Number(payload.amount) : null,
      currency: payload.currency ?? null,
      status: status || "UNKNOWN",
      method: payload.card_type ?? payload.card_issuer ?? null,
      raw: payload,
    };
  }
}

let cachedGateway: PaymentGateway | null = null;

export function getPaymentGateway(): PaymentGateway {
  if (!cachedGateway) cachedGateway = new SslcommerzGateway();
  return cachedGateway;
}

export function paymentGatewayConfigured(): boolean {
  return getPaymentGateway().isConfigured();
}

/** Human readable gateway name for the admin settings screen. */
export function getGatewayLabel(): string {
  return getPaymentGateway().label;
}
