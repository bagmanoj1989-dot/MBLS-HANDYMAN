"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import {
  adminCancelBookingAction,
  markPayoutPaidAction,
  releasePayoutAdminAction,
  reviewRefundAction,
  reviewWorkerAction,
  toggleCustomerBlockAction,
  verifyBankAction,
} from "@/app/actions/admin";

type Labels = {
  approve: string;
  reject: string;
  suspend: string;
  reinstate: string;
  reason: string;
  verify: string;
  unverify: string;
  block: string;
  unblock: string;
  release: string;
  markPaid: string;
  approveRefund: string;
  rejectRefund: string;
  processRefund: string;
  cancelBooking: string;
};

export function WorkerReviewButtons({
  workerId,
  status,
  labels,
}: {
  workerId: string;
  status: string;
  labels: Labels;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "approved" ? (
        <ActionForm action={reviewWorkerAction}>
          <input type="hidden" name="workerId" value={workerId} />
          <input type="hidden" name="decision" value="approve" />
          <SubmitButton className="btn btn-primary btn-sm">{labels.approve}</SubmitButton>
        </ActionForm>
      ) : null}
      {status === "pending" ? (
        <ActionForm action={reviewWorkerAction} className="flex items-center gap-2">
          <input type="hidden" name="workerId" value={workerId} />
          <input type="hidden" name="decision" value="reject" />
          <input name="reason" className="input h-9 w-40 text-sm" placeholder={labels.reason} maxLength={200} />
          <SubmitButton className="btn btn-outline btn-sm">{labels.reject}</SubmitButton>
        </ActionForm>
      ) : null}
      {status === "approved" ? (
        <ActionForm action={reviewWorkerAction}>
          <input type="hidden" name="workerId" value={workerId} />
          <input type="hidden" name="decision" value="suspend" />
          <SubmitButton className="btn btn-outline btn-sm">{labels.suspend}</SubmitButton>
        </ActionForm>
      ) : null}
      {status === "suspended" || status === "rejected" ? (
        <ActionForm action={reviewWorkerAction}>
          <input type="hidden" name="workerId" value={workerId} />
          <input type="hidden" name="decision" value="reinstate" />
          <SubmitButton className="btn btn-outline btn-sm">{labels.reinstate}</SubmitButton>
        </ActionForm>
      ) : null}
    </div>
  );
}

export function BankVerifyButton({
  workerId,
  verified,
  labels,
}: {
  workerId: string;
  verified: boolean;
  labels: Labels;
}) {
  return (
    <ActionForm action={verifyBankAction}>
      <input type="hidden" name="workerId" value={workerId} />
      <input type="hidden" name="verify" value={String(!verified)} />
      <SubmitButton className="btn btn-outline btn-sm">{verified ? labels.unverify : labels.verify}</SubmitButton>
    </ActionForm>
  );
}

export function CustomerBlockButton({
  customerId,
  blocked,
  labels,
}: {
  customerId: string;
  blocked: boolean;
  labels: Labels;
}) {
  return (
    <ActionForm action={toggleCustomerBlockAction}>
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="isBlocked" value={String(blocked)} />
      <SubmitButton className="btn btn-outline btn-sm">{blocked ? labels.unblock : labels.block}</SubmitButton>
    </ActionForm>
  );
}

export function AdminCancelBookingButton({ bookingId, labels }: { bookingId: string; labels: Labels }) {
  return (
    <ActionForm action={adminCancelBookingAction} confirm={labels.cancelBooking}>
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="reason" value="Cancelled by MBLS admin" />
      <SubmitButton className="btn btn-outline btn-sm">{labels.cancelBooking}</SubmitButton>
    </ActionForm>
  );
}

export function RefundReviewButtons({
  refundId,
  status,
  labels,
}: {
  refundId: string;
  status: string;
  labels: Labels;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {status === "requested" ? (
        <>
          <ActionForm action={reviewRefundAction}>
            <input type="hidden" name="refundId" value={refundId} />
            <input type="hidden" name="decision" value="approve" />
            <SubmitButton className="btn btn-primary btn-sm">{labels.approveRefund}</SubmitButton>
          </ActionForm>
          <ActionForm action={reviewRefundAction}>
            <input type="hidden" name="refundId" value={refundId} />
            <input type="hidden" name="decision" value="reject" />
            <SubmitButton className="btn btn-outline btn-sm">{labels.rejectRefund}</SubmitButton>
          </ActionForm>
        </>
      ) : null}
      {status === "approved" ? (
        <ActionForm action={reviewRefundAction}>
          <input type="hidden" name="refundId" value={refundId} />
          <input type="hidden" name="decision" value="process" />
          <SubmitButton className="btn btn-primary btn-sm">{labels.processRefund}</SubmitButton>
        </ActionForm>
      ) : null}
    </div>
  );
}

export function PayoutButtons({
  bookingId,
  payoutId,
  payoutStatus,
  labels,
}: {
  bookingId: string;
  payoutId?: string;
  payoutStatus?: string;
  labels: Labels;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {!payoutId ? (
        <ActionForm action={releasePayoutAdminAction}>
          <input type="hidden" name="bookingId" value={bookingId} />
          <SubmitButton className="btn btn-primary btn-sm">{labels.release}</SubmitButton>
        </ActionForm>
      ) : null}
      {payoutId && payoutStatus === "released" ? (
        <ActionForm action={markPayoutPaidAction}>
          <input type="hidden" name="payoutId" value={payoutId} />
          <SubmitButton className="btn btn-outline btn-sm">{labels.markPaid}</SubmitButton>
        </ActionForm>
      ) : null}
    </div>
  );
}
