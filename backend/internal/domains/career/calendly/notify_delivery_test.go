package calendly

import (
	"context"
	"errors"
	"testing"
)

// A channel that had nothing to send is not a channel that sent something.
//
// The bug: with Twilio configured and an invitee who left the phone field
// blank, a failing email plus a no-op SMS reported success. The outbox stamped
// delivered_at, the reminder claim was kept, and the booking confirmation was
// never sent and never retried — silently, for every such booking during a mail
// outage.

type stubChannel struct {
	err   error
	calls int
}

func (s *stubChannel) Notify(context.Context, NotificationEvent) {}

func (s *stubChannel) Deliver(context.Context, NotificationEvent) error {
	s.calls++
	return s.err
}

func TestFanOutFailsWhenTheOnlyRealAttemptFailed(t *testing.T) {
	mailFailure := errors.New("resend unavailable")
	email := &stubChannel{err: mailFailure}
	sms := &stubChannel{err: errNothingToSend} // no phone number on the booking

	err := multiNotifier{channels: []Notifier{email, sms}}.Deliver(
		context.Background(), NotificationEvent{})

	if err == nil {
		t.Fatal("fan-out reported success when the email failed and the SMS had no " +
			"number — the outbox would mark this delivered and never retry")
	}
	if !errors.Is(err, mailFailure) {
		t.Fatalf("error does not carry the mail failure: %v", err)
	}
}

// The deliberate trade-off, kept: Twilio has no idempotency contract, so a
// successful SMS still suppresses a retry that would duplicate it.
func TestASuccessfulChannelStillSuppressesRetry(t *testing.T) {
	email := &stubChannel{err: errors.New("resend unavailable")}
	sms := &stubChannel{}

	if err := (multiNotifier{channels: []Notifier{email, sms}}).Deliver(
		context.Background(), NotificationEvent{}); err != nil {
		t.Fatalf("a delivered SMS should suppress the retry, got %v", err)
	}
}

// An event with no recipient at all is finished, not failed. Returning an error
// here would make the outbox retry it until it dead-lettered.
func TestFanOutWithNothingToSendSucceeds(t *testing.T) {
	email := &stubChannel{err: errNothingToSend}
	sms := &stubChannel{err: errNothingToSend}

	if err := (multiNotifier{channels: []Notifier{email, sms}}).Deliver(
		context.Background(), NotificationEvent{}); err != nil {
		t.Fatalf("a fan-out with no recipients should not fail, got %v", err)
	}
}

// The two channels have to report "nothing to send" for the fan-out to tell the
// difference. These pin the contract at the source.
func TestSMSReportsNothingToSendWithoutAPhoneNumber(t *testing.T) {
	sms := &smsNotifier{}
	err := sms.Deliver(context.Background(), NotificationEvent{})
	if !errors.Is(err, errNothingToSend) {
		t.Fatalf("no phone number reported as %v, want errNothingToSend", err)
	}
}

func TestEmailReportsNothingToSendWithoutAddresses(t *testing.T) {
	// Configured mail, but the event carries neither an invitee nor an owner.
	email := &emailNotifier{}
	if err := email.Deliver(context.Background(), NotificationEvent{}); !errors.Is(err, errNothingToSend) {
		t.Fatalf("unconfigured mail reported as %v, want errNothingToSend", err)
	}
}
