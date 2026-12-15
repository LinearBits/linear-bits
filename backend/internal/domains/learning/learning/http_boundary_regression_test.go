package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type httpBoundaryAuth struct {
	profile *identitykit.Profile
}

func (a httpBoundaryAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}

type legacyBoundaryStore struct {
	Store
	calls  int
	drafts []CodeDraftDTO
}

func (s *legacyBoundaryStore) UpsertProgress(
	_ context.Context, _ string, items []ProblemProgressDTO,
) ([]ProblemProgressDTO, error) {
	s.calls++
	return items, nil
}

func (s *legacyBoundaryStore) ListProgress(context.Context, string, int) ([]ProblemProgressDTO, error) {
	return nil, nil
}

func (s *legacyBoundaryStore) ListReviews(context.Context, string, int) ([]ReviewCardDTO, error) {
	return nil, nil
}

func (s *legacyBoundaryStore) UpsertReviews(
	_ context.Context, _ string, items []ReviewCardDTO,
) ([]ReviewCardDTO, error) {
	s.calls++
	return items, nil
}

func (s *legacyBoundaryStore) UpsertNotes(
	_ context.Context, _ string, items []NoteDTO,
) ([]NoteDTO, error) {
	s.calls++
	return items, nil
}

// The PUT handler reads the stored rows before it writes: nothing stored yet.
func (s *legacyBoundaryStore) ListEnrollments(context.Context, string, int) ([]EnrollmentDTO, error) {
	return nil, nil
}

func (s *legacyBoundaryStore) UpsertEnrollments(
	_ context.Context, _ string, items []EnrollmentDTO,
) ([]EnrollmentDTO, error) {
	s.calls++
	return items, nil
}

func (s *legacyBoundaryStore) UpsertReads(
	_ context.Context, _ string, items []LessonReadDTO,
) ([]LessonReadDTO, error) {
	s.calls++
	return items, nil
}

func (s *legacyBoundaryStore) PublishedReadingIDs(
	_ context.Context, itemIDs []string,
) (map[string]struct{}, error) {
	out := make(map[string]struct{}, len(itemIDs))
	for _, id := range itemIDs {
		out[id] = struct{}{}
	}
	return out, nil
}

func (s *legacyBoundaryStore) UpsertAssessments(
	_ context.Context, _ string, items []AssessmentResultDTO,
) ([]AssessmentResultDTO, error) {
	s.calls++
	return items, nil
}

func (s *legacyBoundaryStore) UpsertActivity(
	_ context.Context, _ string, items []ActivityDayDTO,
) ([]ActivityDayDTO, error) {
	s.calls++
	return items, nil
}

func (s *legacyBoundaryStore) UpsertDrafts(
	_ context.Context, _ string, items []CodeDraftDTO,
) ([]CodeDraftDTO, error) {
	s.calls++
	s.drafts = append(s.drafts, items...)
	return items, nil
}

func (s *legacyBoundaryStore) ListDueReviews(
	context.Context, string, time.Time, int,
) ([]ReviewCardDTO, error) {
	s.calls++
	return nil, nil
}

func TestPutActivityAcceptsLocalDayAheadOfUTC(t *testing.T) {
	store := &legacyBoundaryStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	localDay := time.Now().UTC().AddDate(0, 0, 1).Format(dayLayout)
	req := httptest.NewRequest(http.MethodPut, "/api/activity", strings.NewReader(
		`{"days":[{"date":"`+localDay+`","count":1}]}`,
	))
	rec := httptest.NewRecorder()
	h.handlePutActivity(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if store.calls != 1 {
		t.Fatalf("local activity reached persistence %d times, want 1", store.calls)
	}
}

func TestPutActivityRejectsFutureDaysBeforePersistence(t *testing.T) {
	store := &legacyBoundaryStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	future := time.Now().UTC().AddDate(0, 0, 2).Format(dayLayout)
	req := httptest.NewRequest(http.MethodPut, "/api/activity", strings.NewReader(
		`{"days":[{"date":"`+future+`","count":1}]}`,
	))
	rec := httptest.NewRecorder()
	h.handlePutActivity(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.calls != 0 {
		t.Fatalf("future activity reached persistence %d times", store.calls)
	}
}

// PUT and guest import clamp the same day to the same cap; the greatest() merge
// otherwise kept whichever path allowed more.
func TestPutActivityClampsLikeGuestImport(t *testing.T) {
	store := &legacyBoundaryStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	day := time.Now().UTC().Format(dayLayout)
	req := httptest.NewRequest(http.MethodPut, "/api/activity", strings.NewReader(
		`{"days":[{"date":"`+day+`","count":5000}]}`,
	))
	rec := httptest.NewRecorder()
	h.handlePutActivity(rec, req)
	var body struct {
		Days []ActivityDayDTO `json:"days"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || len(body.Days) != 1 {
		t.Fatalf("status=%d body=%s err=%v", rec.Code, rec.Body.String(), err)
	}
	imported := clampImportedActivity([]ActivityDayDTO{{Date: day, Count: 5000}})
	if body.Days[0].Count != imported[0].Count || body.Days[0].Count != 200 {
		t.Fatalf("PUT clamped to %d, import to %d; want both 200", body.Days[0].Count, imported[0].Count)
	}
}

func TestOwnerScopedRoutesFailClosedWhenAuthenticationIsUnavailable(t *testing.T) {
	store := &legacyBoundaryStore{}
	h := NewHandler(store, nil)
	rec := httptest.NewRecorder()
	h.handleGetProgress(rec, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d want 401 body=%s", rec.Code, rec.Body.String())
	}
	if store.calls != 0 {
		t.Fatalf("unauthenticated request reached persistence %d times", store.calls)
	}

	h = NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{}})
	rec = httptest.NewRecorder()
	h.handleGetProgress(rec, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("empty profile id status=%d want 401 body=%s", rec.Code, rec.Body.String())
	}
}

func TestLearningJSONDecoderRejectsTrailingValuesAndReportsBodyLimit(t *testing.T) {
	t.Run("trailing value", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPut, "/api/bookmarks", strings.NewReader(`{"itemIds":[]} {}`))
		rec := httptest.NewRecorder()
		var body any
		if decode(rec, req, &body) {
			t.Fatal("decoder accepted a second JSON value")
		}
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
		}
	})

	t.Run("optional body trailing value", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/learning/daily/complete", strings.NewReader(`{} {}`))
		rec := httptest.NewRecorder()
		var body any
		if decodeOptional(rec, req, &body) {
			t.Fatal("optional decoder accepted a second JSON value")
		}
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
		}
	})

	t.Run("body limit", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPut, "/api/bookmarks", strings.NewReader(`{"itemIds":["two-sum"]}`))
		rec := httptest.NewRecorder()
		req.Body = http.MaxBytesReader(rec, req.Body, 8)
		var body any
		if decode(rec, req, &body) {
			t.Fatal("decoder accepted a body beyond MaxBytesReader")
		}
		if rec.Code != http.StatusRequestEntityTooLarge {
			t.Fatalf("status=%d want 413 body=%s", rec.Code, rec.Body.String())
		}
	})
}

func TestCollectionCursorRejectsNULKeys(t *testing.T) {
	for _, cursor := range []collectionCursor{
		{UpdatedAt: time.Now().UTC(), ItemID: "bad\x00item", Variant: "note"},
		{UpdatedAt: time.Now().UTC(), ItemID: "two-sum", Variant: "bad\x00variant"},
	} {
		raw := encodeCollectionCursor(cursor)
		if raw == "" {
			t.Fatal("failed to encode test cursor")
		}
		if _, err := decodeCollectionCursor(raw); err == nil {
			t.Fatalf("decoded cursor with NUL key: %+v", cursor)
		}
	}
}

func TestLegacyStateRejectsInvalidKeysBeforePersistence(t *testing.T) {
	tests := []struct {
		name string
		body string
		call func(*Handler, http.ResponseWriter, *http.Request)
	}{
		{"blank note item", `{"notes":[{"itemId":" ","kind":"note"}]}`, (*Handler).handlePutNotes},
		{"unknown note kind", `{"notes":[{"itemId":"two-sum","kind":"typo"}]}`, (*Handler).handlePutNotes},
		{"blank course", `{"enrollments":[{"courseId":" "}]}`, (*Handler).handlePutEnrollments},
		{"blank checkpoint", `{"results":[{"checkpointId":" "}]}`, (*Handler).handlePutAssessments},
		{"invalid activity date", `{"days":[{"date":"2026-02-31","count":1}]}`, (*Handler).handlePutActivity},
		{"nonpositive activity count", `{"days":[{"date":"2026-02-28","count":0}]}`, (*Handler).handlePutActivity},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := &legacyBoundaryStore{}
			h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPut, "/api/state", strings.NewReader(tc.body))
			tc.call(h, rec, req)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
			}
			if store.calls != 0 {
				t.Fatalf("invalid input reached persistence %d times", store.calls)
			}
		})
	}

	// Blank read ids are skipped (same class as type-along), not a hard 400.
	t.Run("blank read skipped", func(t *testing.T) {
		store := &legacyBoundaryStore{}
		h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut, "/api/reads", strings.NewReader(`{"reads":[{"itemId":" "}]}`))
		h.handlePutReads(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
		}
		if store.calls != 0 {
			t.Fatalf("blank read reached persistence %d times", store.calls)
		}
	})
}

func TestLegacyStateTrimsDraftKeysBeforePersistence(t *testing.T) {
	store := &legacyBoundaryStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	h.SetMemoryRoomItemGate(openLearningItemGate{})
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPut, "/api/drafts", strings.NewReader(
		`{"drafts":[{"itemId":" two-sum ","language":" go ","code":"package main"}]}`,
	))
	h.handlePutDrafts(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.drafts) != 1 || store.drafts[0].ItemID != "two-sum" || store.drafts[0].Language != "go" {
		t.Fatalf("draft keys were not normalized: %+v", store.drafts)
	}
}

// A device clock far ahead used to 400 the whole batch, and the client treats
// 400 as permanent: nothing synced from that device until real time caught up.
// The stamp is pulled back to now instead, so it still cannot win LWW forever.
func TestLegacyStateClampsFutureMergeClocks(t *testing.T) {
	tests := []struct {
		name  string
		body  string
		call  func(*Handler, http.ResponseWriter, *http.Request)
		stamp func(body []byte) (time.Time, error)
	}{
		{
			"progress last attempt",
			`{"problems":[{"problemId":"two-sum","lastAttemptAt":"2126-01-01T00:00:00Z"}]}`,
			(*Handler).handlePutProgress,
			func(body []byte) (time.Time, error) {
				var out struct{ Problems []ProblemProgressDTO }
				if err := json.Unmarshal(body, &out); err != nil || len(out.Problems) != 1 || out.Problems[0].LastAttemptAt == nil {
					return time.Time{}, fmt.Errorf("unexpected body %s (%v)", body, err)
				}
				return *out.Problems[0].LastAttemptAt, nil
			},
		},
		{
			"note update",
			`{"notes":[{"itemId":"two-sum","kind":"note","body":"x","updatedAt":"2126-01-01T00:00:00Z"}]}`,
			(*Handler).handlePutNotes,
			func(body []byte) (time.Time, error) {
				var out struct{ Notes []NoteDTO }
				if err := json.Unmarshal(body, &out); err != nil || len(out.Notes) != 1 {
					return time.Time{}, fmt.Errorf("unexpected body %s (%v)", body, err)
				}
				return out.Notes[0].UpdatedAt, nil
			},
		},
		{
			"draft update",
			`{"drafts":[{"itemId":"two-sum","language":"go","updatedAt":"2126-01-01T00:00:00Z"}]}`,
			(*Handler).handlePutDrafts,
			func(body []byte) (time.Time, error) {
				var out struct{ Drafts []CodeDraftDTO }
				if err := json.Unmarshal(body, &out); err != nil || len(out.Drafts) != 1 {
					return time.Time{}, fmt.Errorf("unexpected body %s (%v)", body, err)
				}
				return out.Drafts[0].UpdatedAt, nil
			},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := &legacyBoundaryStore{}
			h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
			h.SetMemoryRoomItemGate(openLearningItemGate{})
			h.SetProblemGate(openProblemGate{})
			rec := httptest.NewRecorder()
			tc.call(h, rec, httptest.NewRequest(http.MethodPut, "/api/state", strings.NewReader(tc.body)))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
			}
			stamp, err := tc.stamp(rec.Body.Bytes())
			if err != nil {
				t.Fatal(err)
			}
			if stamp.After(time.Now().Add(time.Minute)) {
				t.Fatalf("future stamp was stored unclamped: %s", stamp)
			}
		})
	}
}

func TestDueReviewsRejectsMalformedTimestamp(t *testing.T) {
	store := &legacyBoundaryStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1", IsAdmin: true}})
	rec := httptest.NewRecorder()
	h.handleGetDueReviews(rec, httptest.NewRequest(http.MethodGet, "/api/reviews/due?at=not-a-time", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.calls != 0 {
		t.Fatalf("invalid timestamp reached persistence %d times", store.calls)
	}
}

func TestCoachingRejectsBlankPathIDBeforePersistence(t *testing.T) {
	store := &coachingTestStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	req := httptest.NewRequest(http.MethodPut, "/api/coaching/sharing/blank", strings.NewReader(`{"scopes":["progress"]}`))
	req.SetPathValue("educatorId", " ")
	rec := httptest.NewRecorder()
	h.handlePutCoachingShare(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.shareEducatorID != "" {
		t.Fatalf("blank educator id reached persistence as %q", store.shareEducatorID)
	}
}

func TestLearningAIRejectsNULIdentifiersBeforeGrounding(t *testing.T) {
	h := NewHandler(&legacyBoundaryStore{}, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.AICoach: true, featureflags.AICoachCustomers: true})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/ai", strings.NewReader(
		`{"requestId":"request-1","optIn":true,"mode":"review_brief","itemId":"bad\u0000id"}`,
	))
	rec := httptest.NewRecorder()
	h.handleLearningAI(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
}
