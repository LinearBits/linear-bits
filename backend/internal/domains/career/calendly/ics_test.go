package calendly

import (
	"strings"
	"testing"
	"time"
)

func sampleBooking() Booking {
	return Booking{
		ID:              "11111111-1111-1111-1111-111111111111",
		ManageToken:     "tok",
		StartsAt:        time.Date(2026, 8, 1, 15, 0, 0, 0, time.UTC),
		EndsAt:          time.Date(2026, 8, 1, 15, 30, 0, 0, time.UTC),
		InviteeName:     "Ada, Lovelace",
		InviteeEmail:    "ada@example.com",
		InviteeNotes:    "Discuss: pipelines; and more",
		InviteeTimezone: "America/New_York",
		Status:          "confirmed",
	}
}

func TestBuildICS_Request(t *testing.T) {
	et := EventType{Title: "Intro Call", Location: "https://meet.example.com/x", Description: "A chat", OwnerProfileID: "owner"}
	got := string(BuildICS(ICSInput{
		Booking:       sampleBooking(),
		EventType:     et,
		OrganizerName: "Grace Hopper",
		OrganizerMail: "grace@example.com",
		ManageURL:     "https://app.example.com/manage/tok",
		Method:        ICSRequest,
		Sequence:      0,
	}))

	for _, want := range []string{
		"BEGIN:VCALENDAR",
		"METHOD:REQUEST",
		"BEGIN:VEVENT",
		"UID:calendly-11111111-1111-1111-1111-111111111111@linearbits",
		"DTSTART:20260801T150000Z",
		"DTEND:20260801T153000Z",
		"SUMMARY:Intro Call",
		"STATUS:CONFIRMED",
		"ORGANIZER;CN=Grace Hopper:mailto:grace@example.com",
		"ATTENDEE;CN=Ada",
		"BEGIN:VALARM",
		"TRIGGER:-PT30M",
		"END:VCALENDAR",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("ICS missing %q\n---\n%s", want, got)
		}
	}
	if unfolded := strings.ReplaceAll(got, "\r\n ", ""); !strings.Contains(unfolded, "Scheduling provided by LinearBits.") {
		t.Errorf("ICS is missing the LinearBits service identity:\n%s", got)
	}
	// Reserved chars in TEXT values must be escaped.
	if !strings.Contains(got, `Discuss: pipelines\; and more`) {
		t.Errorf("notes semicolon not escaped:\n%s", got)
	}
	// Every physical line must be CRLF-terminated.
	if strings.Contains(strings.ReplaceAll(got, "\r\n", ""), "\n") {
		t.Errorf("ICS contains a bare LF (must be CRLF)")
	}
}

func TestBuildICS_Cancel(t *testing.T) {
	got := string(BuildICS(ICSInput{
		Booking:   sampleBooking(),
		EventType: EventType{Title: "Intro Call"},
		ManageURL: "https://app.example.com/manage/secret-token",
		Method:    ICSCancel,
		Sequence:  2,
	}))
	if !strings.Contains(got, "METHOD:CANCEL") || !strings.Contains(got, "STATUS:CANCELLED") {
		t.Errorf("cancel ICS missing CANCEL/CANCELLED:\n%s", got)
	}
	if !strings.Contains(got, "SEQUENCE:2") {
		t.Errorf("cancel ICS should carry the bumped SEQUENCE:\n%s", got)
	}
	if strings.Contains(got, "BEGIN:VALARM") {
		t.Errorf("cancel ICS should not include an alarm")
	}
	if strings.Contains(got, "secret-token") || strings.Contains(got, "Reschedule or cancel") {
		t.Errorf("cancel ICS should not advertise booking management:\n%s", got)
	}
}

func TestMethodForKind(t *testing.T) {
	for kind, want := range map[NotificationKind]ICSMethod{
		NotifyCreated:     ICSRequest,
		NotifyReminder:    ICSRequest,
		NotifyRescheduled: ICSRequest,
		NotifyCanceled:    ICSCancel,
	} {
		if got := methodForKind(kind); got != want {
			t.Errorf("methodForKind(%s)=%s want %s", kind, got, want)
		}
	}
}

func TestICSSequence(t *testing.T) {
	if got := icsSequence(Booking{}, ICSRequest); got != 0 {
		t.Errorf("icsSequence(zero time)=%d want 0 (clamped)", got)
	}
	// Sequence must increase across revisions so a later reschedule wins.
	early := Booking{UpdatedAt: time.Date(2026, 7, 20, 12, 0, 0, 0, time.UTC)}
	later := Booking{UpdatedAt: time.Date(2026, 7, 20, 12, 5, 0, 0, time.UTC)}
	if icsSequence(later, ICSRequest) <= icsSequence(early, ICSRequest) {
		t.Errorf("icsSequence not monotonic: early=%d later=%d", icsSequence(early, ICSRequest), icsSequence(later, ICSRequest))
	}
	// A cancel in the same second as the reschedule before it still outranks it.
	sameSecond := Booking{UpdatedAt: early.UpdatedAt.Add(400 * time.Millisecond)}
	if icsSequence(sameSecond, ICSCancel) <= icsSequence(early, ICSRequest) {
		t.Errorf("same-second CANCEL sequence %d does not outrank REQUEST %d", icsSequence(sameSecond, ICSCancel), icsSequence(early, ICSRequest))
	}
}

func TestBuildICS_EmailInjection(t *testing.T) {
	bk := sampleBooking()
	// Attacker-controlled invitee email carrying a CRLF that tries to inject a
	// second ATTENDEE property line.
	bk.InviteeEmail = "x@x.com\r\nATTENDEE;PARTSTAT=ACCEPTED;ROLE=CHAIR:mailto:ceo@victim.com"
	got := string(BuildICS(ICSInput{
		Booking:   bk,
		EventType: EventType{Title: "X"},
		Method:    ICSRequest,
	}))
	// Exactly one real ATTENDEE property line may exist (line starts are "\r\n"
	// with no leading space; folded continuations start with a space).
	if n := strings.Count(got, "\r\nATTENDEE"); n != 1 {
		t.Errorf("expected 1 ATTENDEE line, found %d — injection leaked:\n%s", n, got)
	}
	if strings.Contains(got, "\r\nATTENDEE;PARTSTAT=ACCEPTED;ROLE=CHAIR:mailto:ceo@victim.com") {
		t.Errorf("injected ATTENDEE line survived:\n%s", got)
	}
}

func TestBuildICS_IsStableAcrossRetries(t *testing.T) {
	bk := sampleBooking()
	bk.UpdatedAt = time.Date(2026, 7, 20, 9, 30, 0, 0, time.UTC)
	in := ICSInput{Booking: bk, EventType: EventType{Title: "Intro Call"}, Method: ICSRequest}
	first := string(BuildICS(in))
	if !strings.Contains(first, "DTSTAMP:20260720T093000Z") {
		t.Fatalf("DTSTAMP is not the booking revision time:\n%s", first)
	}
}
