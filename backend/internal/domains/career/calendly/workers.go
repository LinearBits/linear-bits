package calendly

import "context"

// StartWorkers declares the scheduling background loops: the durable booking
// notifications and interview provisioning queued in the booking transaction,
// the availability copied to connected calendars, and the booking reminders (24h/1h emails + SMS by default; override with
// CALENDLY_REMINDER_MINUTES).
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	run("calendly-effects", h.RunBookingEffectWorker)
	run("calendly-availability-sync", h.RunAvailabilitySyncWorker)
	run("calendly-reminders", h.RunReminderWorker)
}
