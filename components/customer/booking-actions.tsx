"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { cancelBookingAction, submitReviewAction } from "@/app/actions/booking";
import { requestRefundAction } from "@/app/actions/payment";

export function PayNowForm({
  bookingId,
  label,
  disabledNote,
}: {
  bookingId: string;
  label: string;
  disabledNote?: string;
}) {
  return (
    <form action="/api/payments/initiate" method="post">
      <input type="hidden" name="bookingId" value={bookingId} />
      <button type="submit" className="btn btn-primary w-full justify-center">
        {label}
      </button>
      {disabledNote ? <p className="mt-2 text-xs text-ink-500">{disabledNote}</p> : null}
    </form>
  );
}

export function CancelBookingForm({
  bookingId,
  labels,
}: {
  bookingId: string;
  labels: { reason: string; submit: string; confirm: string };
}) {
  return (
    <ActionForm action={cancelBookingAction} confirm={labels.confirm} className="space-y-3">
      <input type="hidden" name="bookingId" value={bookingId} />
      <div>
        <label className="label" htmlFor="cancelReason">
          {labels.reason}
        </label>
        <input id="cancelReason" name="reason" className="input" maxLength={280} />
      </div>
      <SubmitButton className="btn btn-danger">{labels.submit}</SubmitButton>
    </ActionForm>
  );
}

export function ReviewForm({
  bookingId,
  labels,
}: {
  bookingId: string;
  labels: { rating: string; comment: string; submit: string };
}) {
  return (
    <ActionForm action={submitReviewAction} resetOnSuccess className="space-y-3">
      <input type="hidden" name="bookingId" value={bookingId} />
      <div>
        <label className="label" htmlFor="rating">
          {labels.rating}
        </label>
        <select id="rating" name="rating" className="input" defaultValue="5" required>
          {[5, 4, 3, 2, 1].map((value) => (
            <option key={value} value={value}>
              {"★".repeat(value)} ({value})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="comment">
          {labels.comment}
        </label>
        <textarea id="comment" name="comment" className="input min-h-20" maxLength={600} />
      </div>
      <SubmitButton className="btn btn-primary">{labels.submit}</SubmitButton>
    </ActionForm>
  );
}

export function RefundRequestForm({
  bookingId,
  max,
  labels,
}: {
  bookingId: string;
  max: number;
  labels: { amount: string; reason: string; submit: string };
}) {
  return (
    <ActionForm action={requestRefundAction} className="space-y-3">
      <input type="hidden" name="bookingId" value={bookingId} />
      <div>
        <label className="label" htmlFor="refundAmount">
          {labels.amount}
        </label>
        <input
          id="refundAmount"
          name="amount"
          type="number"
          step="0.01"
          min="1"
          max={max}
          defaultValue={max}
          className="input"
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="refundReason">
          {labels.reason}
        </label>
        <textarea id="refundReason" name="reason" className="input min-h-16" required minLength={5} />
      </div>
      <SubmitButton className="btn btn-outline">{labels.submit}</SubmitButton>
    </ActionForm>
  );
}
