package calendly

import (
	"testing"
	"time"
)

func TestSanitizeKind(t *testing.T) {
	for in, want := range map[string]string{
		"interview":  "interview",
		" interview": "interview",
		"meeting":    "meeting",
		"":           "meeting",
		"bogus":      "meeting",
	} {
		if got := sanitizeKind(in); got != want {
			t.Errorf("sanitizeKind(%q)=%q want %q", in, got, want)
		}
	}
}

func TestPublicLocationLabel(t *testing.T) {
	tests := map[string]string{
		"https://meet.google.com/secret-room":         "Google Meet",
		"meet.google.com/secret-room":                 "Google Meet",
		"//meet.google.com/secret-room":               "Google Meet",
		"https://company.zoom.us/j/123?pwd=secret":    "Zoom",
		"company.zoom.us/j/123?pwd=secret":            "Zoom",
		"https://teams.microsoft.com/l/meetup/secret": "Microsoft Teams",
		"https://emea.teams.microsoft.com/secret":     "Microsoft Teams",
		"https://video.example/private/token":         "Online meeting",
		"video.example/private/token":                 "Online meeting",
		"https://zoom.us.evil.example/j/secret":       "Online meeting",
		"https://notzoom.us/j/secret":                 "Online meeting",
		"https://teams.microsoft.com.evil.example/x":  "Online meeting",
		"meet.google.com.evil.example/secret":         "Online meeting",
		"tel:+15551234567":                            "Phone call",
		"+1 (555) 123-4567":                           "Phone call",
		"Building A, room 12":                         "In person",
		"https:// private.example/secret":             "In person",
		"private host instructions":                   "In person",
		"":                                            "Location shared after booking",
	}
	for input, want := range tests {
		if got := publicLocationLabel(input); got != want {
			t.Errorf("publicLocationLabel(%q) = %q, want %q", input, got, want)
		}
	}
}

func TestBookingHasEndedUsesMeetingEnd(t *testing.T) {
	now := time.Date(2026, 8, 28, 12, 0, 0, 0, time.UTC)
	inProgress := &Booking{StartsAt: now.Add(-15 * time.Minute), EndsAt: now.Add(15 * time.Minute)}
	finished := &Booking{StartsAt: now.Add(-45 * time.Minute), EndsAt: now.Add(-15 * time.Minute)}
	if bookingHasEnded(inProgress, now) {
		t.Fatal("meeting that started but has not ended must remain in progress")
	}
	if !bookingHasEnded(finished, now) {
		t.Fatal("meeting whose end passed must be eligible for attendance outcome")
	}
}

func TestClampStrKeepsValidUTF8(t *testing.T) {
	got := clampStr("abéd", 3)
	if got != "abé" {
		t.Fatalf("clampStr split a rune: %q", got)
	}
}
