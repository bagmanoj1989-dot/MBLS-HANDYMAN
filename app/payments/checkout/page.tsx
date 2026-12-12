import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { canPay, type BookingStatus, type PaymentStatus } from "@/lib/booking";
import { getPaymentGateway, paymentGatewayConfigured, getGatewayMode } from "@/lib/payments/gateway";
import { resolveAppUrl } from "@/lib/config/app-url";
import { CURRENCY, formatMoney, toMinorUnits } from "@/lib/money";
import { CheckoutClient } from "./checkout-client";

export const metadata = { title: "Secure payment · MBLS" };
export const dynamic = "force-dynamic";

/**
 * Razorpay Checkout host page.
 *
 * The browser only ever receives the PUBLIC key id and the order id created
 * server-side in /api/payments/initiate. The key secret stays on the server.
 */
export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; booking?: string }>;
}) {
  const { order, booking: bookingParam } = await searchParams;

  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/payments/checkout?order=${order ?? ""}`)}`);
  }

  if (!order || !bookingParam) redirect("/dashboard/customer?payment=unknown");

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/dashboard/customer?payment=unconfigured");

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, booking_code, customer_id, status, payment_status, total_amount")
    .eq("id", bookingParam)
    .maybeSingle<{
      id: string;
      booking_code: string;
      customer_id: string;
      status: BookingStatus;
      payment_status: PaymentStatus;
      total_amount: number;
    }>();

  if (!booking || booking.customer_id !== user.id) redirect("/dashboard/customer?payment=notfound");
  if (booking.payment_status === "paid") {
    redirect(`/dashboard/customer/bookings/${booking.id}?payment=success`);
  }
  if (!canPay({ bookingStatus: booking.status, paymentStatus: booking.payment_status })) {
    redirect(`/dashboard/customer/bookings/${booking.id}?payment=notpayable`);
  }

  const bookingUrl = `/dashboard/customer/bookings/${booking.id}`;

  if (!paymentGatewayConfigured()) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-12">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 shadow-sm">
          <h1 className="text-lg font-semibold text-amber-900">
            Online payment is not enabled yet · অনলাইন পেমেন্ট এখনো চালু হয়নি
          </h1>
          <p className="mt-2 text-sm text-amber-800">
            The Razorpay test credentials are not configured for this deployment, so no money can be
            charged. Your booking is saved — you can pay in cash after the job is completed.
          </p>
          <p className="mt-1 text-sm text-amber-800">
            Razorpay টেস্ট কী সেট করা নেই, তাই কোনো টাকা কাটা হবে না। কাজ শেষে নগদ পরিশোধ করতে পারবেন।
          </p>
          <Link
            href={bookingUrl}
            className="mt-4 inline-flex rounded-lg bg-amber-900 px-4 py-2 text-sm font-medium text-white"
          >
            Back to booking · বুকিংয়ে ফিরুন
          </Link>
        </div>
      </main>
    );
  }

  const gateway = getPaymentGateway();
  const base = await resolveAppUrl();

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">
          Secure payment · নিরাপদ পেমেন্ট
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Booking {booking.booking_code} · বুকিং {booking.booking_code}
        </p>

        <dl className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-600">Amount · পরিমাণ</dt>
            <dd className="font-semibold text-slate-900">
              {formatMoney(Number(booking.total_amount))}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-600">Gateway · গেটওয়ে</dt>
            <dd className="font-medium text-slate-900">{gateway.label}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-600">Mode · মোড</dt>
            <dd className="font-medium text-slate-900">
              {getGatewayMode() === "test" ? "Test · টেস্ট" : "Live · লাইভ"}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-600">Currency · মুদ্রা</dt>
            <dd className="font-medium text-slate-900">{CURRENCY}</dd>
          </div>
        </dl>

        <CheckoutClient
          publicKey={gateway.keyIdForBrowser()}
          orderId={order}
          amountMinor={toMinorUnits(Number(booking.total_amount))}
          currency={CURRENCY}
          bookingId={booking.id}
          bookingCode={booking.booking_code}
          description={`MBLS booking ${booking.booking_code}`}
          customerName={user.profile?.full_name ?? ""}
          customerPhone={user.profile?.phone ?? ""}
          customerEmail={user.email ?? ""}
          callbackUrl={`${base}/api/payments/callback`}
          cancelUrl={`${base}${bookingUrl}?payment=pending`}
        />

        <p className="mt-4 text-xs text-slate-500">
          Your card details are entered on Razorpay&apos;s servers and never touch MBLS. The payment is
          verified server-side before your booking is marked paid.
        </p>
        <Link href={bookingUrl} className="mt-3 inline-block text-sm text-slate-600 underline">
          Cancel · বাতিল করুন
        </Link>
      </div>
    </main>
  );
}
