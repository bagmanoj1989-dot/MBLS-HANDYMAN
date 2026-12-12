"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { createBookingAction } from "@/app/actions/booking";

type ServiceOption = { id: string; label: string };
type Slot = { value: string; label: string };

export function BookingForm({
  workerId,
  services,
  slots,
  labels,
  today,
}: {
  workerId: string;
  services: ServiceOption[];
  slots: Slot[];
  today: string;
  labels: {
    service: string;
    date: string;
    slot: string;
    address: string;
    addressPlaceholder: string;
    notes: string;
    submit: string;
  };
}) {
  return (
    <ActionForm action={createBookingAction} className="mt-4 space-y-4">
      <input type="hidden" name="workerId" value={workerId} />
      <div>
        <label className="label" htmlFor="workerServiceId">
          {labels.service}
        </label>
        <select id="workerServiceId" name="workerServiceId" className="input" required>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="scheduledDate">
            {labels.date}
          </label>
          <input
            id="scheduledDate"
            name="scheduledDate"
            type="date"
            className="input"
            min={today}
            defaultValue={today}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="scheduledSlot">
            {labels.slot}
          </label>
          <select id="scheduledSlot" name="scheduledSlot" className="input" required>
            {slots.map((slot) => (
              <option key={slot.value} value={slot.value}>
                {slot.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="address">
          {labels.address}
        </label>
        <textarea
          id="address"
          name="address"
          className="input min-h-20"
          placeholder={labels.addressPlaceholder}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="notes">
          {labels.notes}
        </label>
        <textarea id="notes" name="notes" className="input min-h-16" />
      </div>
      <SubmitButton className="btn btn-primary w-full justify-center">{labels.submit}</SubmitButton>
    </ActionForm>
  );
}
