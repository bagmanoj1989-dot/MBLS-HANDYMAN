"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { respondToJobAction, updateJobStatusAction } from "@/app/actions/worker";

export function JobDecisionButtons({
  bookingId,
  labels,
}: {
  bookingId: string;
  labels: { accept: string; reject: string };
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionForm action={respondToJobAction} className="flex gap-2">
        <input type="hidden" name="bookingId" value={bookingId} />
        <input type="hidden" name="decision" value="accept" />
        <SubmitButton className="btn btn-primary btn-sm">{labels.accept}</SubmitButton>
      </ActionForm>
      <ActionForm action={respondToJobAction} className="flex gap-2" confirm={labels.reject}>
        <input type="hidden" name="bookingId" value={bookingId} />
        <input type="hidden" name="decision" value="reject" />
        <SubmitButton className="btn btn-outline btn-sm">{labels.reject}</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function JobStatusButtons({
  bookingId,
  next,
  label,
}: {
  bookingId: string;
  next: "in_progress" | "completed";
  label: string;
}) {
  return (
    <ActionForm action={updateJobStatusAction} className="flex gap-2">
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="status" value={next} />
      <SubmitButton className="btn btn-outline btn-sm">{label}</SubmitButton>
    </ActionForm>
  );
}
