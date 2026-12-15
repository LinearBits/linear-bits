package calendly

import (
	"encoding/json"
	"testing"
)

func TestAdminEventTypeBodyDecodesSharedPatchFields(t *testing.T) {
	var body adminEventTypeBody
	raw := `{"ownerProfileId":"o","reason":"fix it","title":"  Intro  ","durationMinutes":100000,"status":"archived","linkEnabled":false}`
	if err := json.Unmarshal([]byte(raw), &body); err != nil {
		t.Fatal(err)
	}
	if body.OwnerProfileID != "o" || body.Reason != "fix it" {
		t.Fatalf("admin-only fields lost: %+v", body)
	}
	patch, msg := body.patch()
	if msg != "" {
		t.Fatalf("unexpected validation error %q", msg)
	}
	if patch.Title == nil || *patch.Title != "Intro" {
		t.Fatalf("title = %v", patch.Title)
	}
	if patch.DurationMinutes == nil || *patch.DurationMinutes != maxDuration {
		t.Fatalf("duration not clamped: %v", patch.DurationMinutes)
	}
	if patch.BufferBeforeMin != nil || patch.Kind != nil {
		t.Fatal("absent fields must stay nil")
	}
	if patch.Status == nil || *patch.Status != "archived" || patch.LinkEnabled == nil || *patch.LinkEnabled {
		t.Fatalf("status/link not carried: %+v", patch)
	}
}

func TestEventTypePatchRejectsUnknownStatus(t *testing.T) {
	status := "deleted"
	if _, msg := (eventTypePatchBody{Status: &status}).patch(); msg != "invalid status" {
		t.Fatalf("msg = %q", msg)
	}
}

func TestEventTypePatchApplyToKeepsDefaultsForAbsentFields(t *testing.T) {
	title, duration := "Screen", 45
	in := EventTypePatch{Title: &title, DurationMinutes: &duration}.applyTo(EventTypeInput{Title: "Meeting", DurationMinutes: 30, Timezone: "UTC", Kind: "meeting"})
	if in.Title != "Screen" || in.DurationMinutes != 45 || in.Timezone != "UTC" || in.Kind != "meeting" {
		t.Fatalf("applyTo = %+v", in)
	}
}
