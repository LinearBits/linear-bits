package learning

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestPostAttemptsRejectsValuesThatCannotBePersisted(t *testing.T) {
	cases := []struct {
		name string
		body string
	}{
		{"empty problem id", `{"attempts":[{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3301","kind":"quiz"}]}`},
		{"malformed attempt id", `{"attempts":[{"id":"not-a-uuid","problemId":"two-sum","kind":"quiz"}]}`},
		{"nul problem id", `{"attempts":[{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3301","problemId":"bad\u0000id","kind":"quiz"}]}`},
		{"negative duration", `{"attempts":[{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3301","problemId":"two-sum","kind":"quiz","durationMs":-1}]}`},
		{"oversized duration", `{"attempts":[{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3301","problemId":"two-sum","kind":"quiz","durationMs":2147483648}]}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &attemptCaptureStore{}
			h := NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")})
			rec := postAttempts(h, tc.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
			}
			if len(store.got) != 0 {
				t.Fatalf("invalid attempt reached the store: %+v", store.got)
			}
		})
	}
}

// A quiz, recall or reassemble attempt stored its detail as posted, so one
// batch could park ~2 MB of arbitrary JSON. Only the mistake fields are read
// back; anything else is dropped and an oversized or non-object detail refused.
func TestPostAttemptsBoundsAndCanonicalizesAttemptDetail(t *testing.T) {
	store := &attemptCaptureStore{}
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	h.SetProblemGate(lockedSyncGate{})
	big := strings.Repeat("x", maxAttemptDetailBytes)
	rec := postAttempts(h, `{"attempts":[
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3501","problemId":"p1","kind":"quiz",
		 "detail":{"prompt":"2+2?","picked":"5","answer":"4","blob":"`+big[:100]+`","fsrsGrade":{"rating":4}}},
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3502","problemId":"p1","kind":"recall",
		 "detail":{"source":"public_problem","version":1}},
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3503","problemId":"p1","kind":"quiz",
		 "detail":{"prompt":"`+big+`"}},
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3504","problemId":"p1","kind":"reassemble",
		 "detail":["not","an","object"]}
	]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 2 {
		t.Fatalf("stored %d attempts, want the 2 with a usable detail: %+v", len(store.got), store.got)
	}
	if got := string(store.got[0].Detail); got != `{"prompt":"2+2?","picked":"5","answer":"4"}` {
		t.Fatalf("quiz detail = %s", got)
	}
	if got := string(store.got[1].Detail); got != `{"source":"public_problem","version":1}` {
		t.Fatalf("recall detail = %s", got)
	}
	var body struct {
		Rejected []rejectedRow `json:"rejected"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Rejected) != 2 || body.Rejected[0].Reason != "attempt detail too large" ||
		body.Rejected[1].Reason != "invalid attempt detail" {
		t.Fatalf("rejected = %+v", body.Rejected)
	}
}

func TestPutReviewsRejectsMissingDue(t *testing.T) {
	store := &memoryNamespaceWriteStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(`{
		"cards":[{"problemId":"two-sum","intervalDays":1,"reps":1}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutReviews(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 0 {
		t.Fatalf("review without due reached the store: %+v", store.reviews)
	}
}

func TestDecodeCollectionCursorPadded(t *testing.T) {
	c := collectionCursor{
		UpdatedAt: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC),
		ItemID:    "two-sum",
		Variant:   "note",
	}
	raw := encodeCollectionCursor(c)
	// Pad with equals signs
	padded := raw + "=="
	decoded, err := decodeCollectionCursor(padded)
	if err != nil {
		t.Fatalf("failed to decode padded cursor: %v", err)
	}
	if decoded.ItemID != "two-sum" {
		t.Fatalf("got ItemID=%s, want two-sum", decoded.ItemID)
	}
}
