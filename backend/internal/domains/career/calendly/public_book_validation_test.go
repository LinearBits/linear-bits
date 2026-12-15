package calendly

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type reserveValidationStore struct {
	Store
	availabilityCalls int
}

func (*reserveValidationStore) GetEventTypeByToken(context.Context, string) (*EventType, error) {
	return &EventType{ID: "event-1", OwnerProfileID: "owner-1", Status: "active", LinkEnabled: true}, nil
}

func (s *reserveValidationStore) RulesForOwner(context.Context, string) ([]AvailabilityRule, error) {
	s.availabilityCalls++
	return nil, nil
}

func (s *reserveValidationStore) OverridesForOwner(context.Context, string) ([]Override, error) {
	s.availabilityCalls++
	return nil, nil
}

func TestPublicReserveRejectsInvalidInviteeFieldsBeforeAvailabilityLookup(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(map[string]any)
	}{
		{name: "missing name", mutate: func(body map[string]any) { body["name"] = "   " }},
		{name: "name with control character", mutate: func(body map[string]any) { body["name"] = "Ada\nInjected" }},
		{name: "name over limit", mutate: func(body map[string]any) { body["name"] = strings.Repeat("n", maxName+1) }},
		{name: "email header injection", mutate: func(body map[string]any) { body["email"] = "ada@example.com\r\nBcc: attacker@example.com" }},
		{name: "email display address", mutate: func(body map[string]any) { body["email"] = "Ada <ada@example.com>" }},
		{name: "email over limit", mutate: func(body map[string]any) { body["email"] = strings.Repeat("e", maxEmail) + "@example.com" }},
		{name: "phone markup", mutate: func(body map[string]any) { body["phone"] = "<script>123" }},
		{name: "phone over limit", mutate: func(body map[string]any) { body["phone"] = strings.Repeat("1", maxPhone+1) }},
		{name: "notes with null", mutate: func(body map[string]any) { body["notes"] = "hello\x00world" }},
		{name: "notes over limit", mutate: func(body map[string]any) { body["notes"] = strings.Repeat("n", maxNotes+1) }},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			body := map[string]any{
				"startsAt": time.Now().UTC().Add(24 * time.Hour).Format(time.RFC3339),
				"name":     "Ada Lovelace",
				"email":    "ada@example.com",
				"phone":    "+44 (0)20 1234 5678 ext. 9",
				"notes":    "First line\nSecond line",
			}
			tt.mutate(body)
			payload, err := json.Marshal(body)
			if err != nil {
				t.Fatalf("marshal request: %v", err)
			}
			store := &reserveValidationStore{}
			h := NewHandler(store, nil, nil, nil)
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(
				http.MethodPost,
				"/api/calendly/book/public-token/reserve",
				strings.NewReader(string(payload)),
			))
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
			}
			if store.availabilityCalls != 0 {
				t.Fatalf("availability calls=%d want 0", store.availabilityCalls)
			}
		})
	}
}

func TestValidateInviteeDetailsAcceptsInternationalPhoneAndMultilineNotes(t *testing.T) {
	details, err := validateInviteeDetails(
		" Ada Lovelace ",
		"ada@example.com",
		" +44 (0)20 1234 5678 ext. 9 ",
		" First line\nSecond line ",
	)
	if err != nil {
		t.Fatalf("validate invitee: %v", err)
	}
	if details.name != "Ada Lovelace" || details.phone != "+44 (0)20 1234 5678 ext. 9" || details.notes != "First line\nSecond line" {
		t.Fatalf("unexpected normalized details: %+v", details)
	}
}
