"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Razorpay Checkout loader.
 *
 * Receives only the PUBLIC key id and the server-created order id. The payment
 * signature returned by Checkout is posted to our callback route, where it is
 * verified with the key secret before the booking is marked paid.
 */

type RazorpaySuccess = {
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
};

type RazorpayFailure = {
  error?: { description?: string; code?: string; reason?: string };
};

type RazorpayInstance = {
  open: () => void;
  on: (event: string, handler: (payload: RazorpayFailure) => void) => void;
};

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no_window"));
  if (window.Razorpay) return Promise.resolve();

  const existing = document.querySelector<HTMLScriptElement>("script[data-mbls-razorpay]");
  if (existing) {
    return new Promise((resolve, reject) => {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("script_error")));
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.dataset.mblsRazorpay = "true";
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => reject(new Error("script_error")));
    document.body.appendChild(script);
  });
}

export type CheckoutClientProps = {
  publicKey: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  bookingId: string;
  bookingCode: string;
  description: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  callbackUrl: string;
  cancelUrl: string;
};

export function CheckoutClient(props: CheckoutClientProps) {
  const {
    publicKey,
    orderId,
    amountMinor,
    currency,
    bookingId,
    bookingCode,
    description,
    customerName,
    customerPhone,
    customerEmail,
    callbackUrl,
    cancelUrl,
  } = props;

  const [status, setStatus] = useState<"loading" | "ready" | "opening" | "error">("loading");
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(false);

  const postToCallback = useCallback(
    (fields: Record<string, string>) => {
      const form = document.createElement("form");
      form.method = "POST";
      form.action = callbackUrl;
      Object.entries(fields).forEach(([name, value]) => {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.appendChild(input);
      });
      document.body.appendChild(form);
      form.submit();
    },
    [callbackUrl],
  );

  const openCheckout = useCallback(() => {
    if (!window.Razorpay) {
      setStatus("error");
      setMessage("Checkout could not load. Check your connection and try again.");
      return;
    }

    setStatus("opening");
    const checkout = new window.Razorpay({
      key: publicKey,
      order_id: orderId,
      amount: amountMinor,
      currency,
      name: "MBLS",
      description,
      prefill: { name: customerName, contact: customerPhone, email: customerEmail },
      notes: { bookingId, bookingCode },
      theme: { color: "#0f766e" },
      handler: (response: RazorpaySuccess) => {
        if (!response.razorpay_payment_id || !response.razorpay_order_id || !response.razorpay_signature) {
          setStatus("error");
          setMessage("Payment response was incomplete. Contact support with your booking code.");
          return;
        }
        postToCallback({
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_order_id: response.razorpay_order_id,
          razorpay_signature: response.razorpay_signature,
          booking: bookingId,
        });
      },
      modal: {
        ondismiss: () => {
          window.location.href = cancelUrl;
        },
      },
    });

    checkout.on("payment.failed", (payload) => {
      setStatus("error");
      setMessage(
        payload?.error?.description ??
          payload?.error?.reason ??
          "The payment was declined. You can retry or pay cash after the job.",
      );
    });

    checkout.open();
  }, [
    amountMinor,
    bookingCode,
    bookingId,
    cancelUrl,
    currency,
    customerEmail,
    customerName,
    customerPhone,
    description,
    orderId,
    postToCallback,
    publicKey,
  ]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    loadScript()
      .then(() => {
        setStatus("ready");
        openCheckout();
      })
      .catch(() => {
        setStatus("error");
        setMessage("Checkout could not load. Check your connection and try again.");
      });
  }, [openCheckout]);

  return (
    <div className="mt-5">
      <button
        type="button"
        onClick={openCheckout}
        disabled={status === "loading" || status === "opening"}
        className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "opening"
          ? "Opening Razorpay… · খুলছে…"
          : status === "error"
            ? "Retry payment · আবার চেষ্টা করুন"
            : "Pay now · এখন পরিশোধ করুন"}
      </button>

      {status === "loading" && (
        <p className="mt-2 text-xs text-slate-500">Loading secure checkout… · চেকআউট লোড হচ্ছে…</p>
      )}

      {message && (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
