package calendly

import (
	"context"
	"errors"
	"strings"
	"testing"
)

type notifierResult struct {
	err   error
	calls int
}

func (n *notifierResult) Notify(ctx context.Context, event NotificationEvent) {
	_ = n.Deliver(ctx, event)
}

func (n *notifierResult) Deliver(context.Context, NotificationEvent) error {
	n.calls++
	return n.err
}

func TestMultiNotifierRetriesOnlyWhenEveryReportingChannelFails(t *testing.T) {
	failing := &notifierResult{err: errors.New("provider unavailable")}
	successful := &notifierResult{}
	notifier := multiNotifier{channels: []Notifier{failing, successful}}
	if err := notifier.Deliver(t.Context(), NotificationEvent{}); err != nil {
		t.Fatalf("partial delivery error = %v, want nil", err)
	}
	if failing.calls != 1 || successful.calls != 1 {
		t.Fatalf("delivery calls = (%d, %d), want (1, 1)", failing.calls, successful.calls)
	}

	secondFailure := &notifierResult{err: errors.New("second provider unavailable")}
	if err := (multiNotifier{channels: []Notifier{failing, secondFailure}}).Deliver(t.Context(), NotificationEvent{}); err == nil {
		t.Fatal("all-channel failure must remain retryable")
	}
}

func completeNotificationEvent(kind NotificationKind) NotificationEvent {
	bk := sampleBooking()
	bk.InviteePhone = "+15551234567"
	return NotificationEvent{
		Kind:    kind,
		Booking: bk,
		EventType: EventType{
			Title:           "Intro Call",
			Description:     "A focused introduction.",
			DurationMinutes: 30,
			Timezone:        "UTC",
			Location:        "https://meet.example.com/intro",
		},
		OwnerName:  "Grace Hopper",
		OwnerEmail: "grace@example.com",
		ManageURL:  "https://app.example.com/manage/secret-token",
	}
}

func TestBookingEmailCopyMatrixIncludesOnlyUsefulVerifiedFacts(t *testing.T) {
	tests := []struct {
		name        string
		kind        NotificationKind
		forOwner    bool
		wantSubject string
		wantLead    string
		wantTime    string
	}{
		{"created invitee", NotifyCreated, false, "Booking confirmed: Intro Call", "Your booking is confirmed.", "When:"},
		{"created owner", NotifyCreated, true, "New booking: Intro Call", "A new booking has been confirmed.", "When:"},
		{"reminder invitee", NotifyReminder, false, "Upcoming booking: Intro Call", "Here is a reminder for your upcoming booking.", "When:"},
		{"reminder owner", NotifyReminder, true, "Upcoming booking: Intro Call", "This booking is coming up.", "When:"},
		{"rescheduled invitee", NotifyRescheduled, false, "Booking rescheduled: Intro Call", "Your booking has been rescheduled.", "New time:"},
		{"rescheduled owner", NotifyRescheduled, true, "Booking rescheduled: Intro Call", "A booking has been rescheduled.", "New time:"},
		{"canceled invitee", NotifyCanceled, false, "Booking canceled: Intro Call", "Your booking has been canceled.", "Scheduled time:"},
		{"canceled owner", NotifyCanceled, true, "Booking canceled: Intro Call", "A booking has been canceled.", "Scheduled time:"},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			ev := completeNotificationEvent(tc.kind)
			subject, body := emailSubjectAndBody(ev, tc.forOwner)
			if subject != tc.wantSubject {
				t.Fatalf("subject = %q, want %q", subject, tc.wantSubject)
			}
			for _, want := range []string{
				tc.wantLead,
				"Event: Intro Call",
				tc.wantTime,
				"Duration: 30 minutes",
				"Location: https://meet.example.com/intro",
				"Details: A focused introduction.",
				"Scheduling provided by LinearBits.",
			} {
				if !strings.Contains(body, want) {
					t.Errorf("body missing %q:\n%s", want, body)
				}
			}
			if tc.forOwner {
				for _, want := range []string{
					"Guest: Ada, Lovelace",
					"Guest email: ada@example.com",
					"Guest phone: +15551234567",
					"Guest notes: Discuss: pipelines; and more",
				} {
					if !strings.Contains(body, want) {
						t.Errorf("owner body missing %q:\n%s", want, body)
					}
				}
				if strings.Contains(body, "secret-token") || strings.Contains(body, "Manage your booking") {
					t.Errorf("owner body leaked invitee management capability:\n%s", body)
				}
			} else {
				if !strings.Contains(body, "Host: Grace Hopper") {
					t.Errorf("invitee body is missing the host:\n%s", body)
				}
				hasManageURL := strings.Contains(body, "Manage your booking: https://app.example.com/manage/secret-token")
				if wantManageURL := tc.kind != NotifyCanceled; hasManageURL != wantManageURL {
					t.Errorf("invitee manage URL presence = %t, want %t:\n%s", hasManageURL, wantManageURL, body)
				}
			}
		})
	}
}

func TestBookingEmailCopyOmitsEmptyLabelsAndSanitizesSubjects(t *testing.T) {
	ev := NotificationEvent{
		Kind:      NotifyCreated,
		EventType: EventType{Title: "  Intro\r\nBcc: attacker@example.com  "},
	}
	subject, body := emailSubjectAndBody(ev, false)
	if strings.ContainsAny(subject, "\r\n") {
		t.Fatalf("subject contains a line break: %q", subject)
	}
	if subject != "Booking confirmed: Intro Bcc: attacker@example.com" {
		t.Fatalf("sanitized subject = %q", subject)
	}
	for _, emptyLabel := range []string{
		"Host:", "When:", "Duration:", "Location:", "Details:", "Manage your booking:",
	} {
		if strings.Contains(body, emptyLabel) {
			t.Errorf("body emitted empty label %q:\n%s", emptyLabel, body)
		}
	}

	_, ownerBody := emailSubjectAndBody(NotificationEvent{Kind: NotifyCreated}, true)
	for _, emptyLabel := range []string{"Guest:", "Guest email:", "Guest phone:", "Guest notes:"} {
		if strings.Contains(ownerBody, emptyLabel) {
			t.Errorf("owner body emitted empty label %q:\n%s", emptyLabel, ownerBody)
		}
	}
}

func TestBookingSMSCopyStaysConciseAndIndependentFromEmail(t *testing.T) {
	for _, kind := range []NotificationKind{NotifyCreated, NotifyReminder, NotifyRescheduled, NotifyCanceled} {
		t.Run(string(kind), func(t *testing.T) {
			ev := completeNotificationEvent(kind)
			body := smsBody(ev)
			for _, want := range []string{"LinearBits:", "Intro Call", "Grace Hopper", "2026"} {
				if !strings.Contains(body, want) {
					t.Errorf("SMS missing %q: %s", want, body)
				}
			}
			if strings.Contains(body, "\n") || strings.Contains(body, "Guest notes:") || strings.Contains(body, "Details:") {
				t.Errorf("SMS reused structured email content: %q", body)
			}
			hasManageURL := strings.Contains(body, "secret-token")
			if wantManageURL := kind != NotifyCanceled; hasManageURL != wantManageURL {
				t.Errorf("SMS manage URL presence = %t, want %t: %s", hasManageURL, wantManageURL, body)
			}
		})
	}
}

func TestICSAttachmentsSeparateOwnerAndInviteeCapabilities(t *testing.T) {
	ev := completeNotificationEvent(NotifyCreated)
	inviteeICS := string(icsAttachment(ev, true).Content)
	ownerICS := string(icsAttachment(ev, false).Content)
	if !strings.Contains(inviteeICS, "secret-token") || !strings.Contains(inviteeICS, "Reschedule or cancel") {
		t.Fatalf("invitee ICS is missing its management capability:\n%s", inviteeICS)
	}
	if strings.Contains(ownerICS, "secret-token") || strings.Contains(ownerICS, "Reschedule or cancel") {
		t.Fatalf("owner ICS leaked the invitee management capability:\n%s", ownerICS)
	}

	ev.Kind = NotifyCanceled
	canceledICS := string(icsAttachment(ev, true).Content)
	if strings.Contains(canceledICS, "secret-token") || strings.Contains(canceledICS, "Reschedule or cancel") {
		t.Fatalf("canceled ICS advertises an unavailable action:\n%s", canceledICS)
	}
	if !strings.Contains(canceledICS, "METHOD:CANCEL") || !strings.Contains(canceledICS, "STATUS:CANCELLED") {
		t.Fatalf("canceled ICS lost cancellation semantics:\n%s", canceledICS)
	}
}
