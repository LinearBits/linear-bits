package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type prereqAuditLimitStore struct {
	Store
	requested int
}

func (s *prereqAuditLimitStore) PrereqEdges(context.Context) ([]PrereqEdge, error) {
	return nil, nil
}

func (s *prereqAuditLimitStore) AttemptOutcomes(_ context.Context, limit int) ([]AttemptOutcome, error) {
	s.requested = limit
	out := make([]AttemptOutcome, limit)
	for i := range out {
		out[i] = AttemptOutcome{ProfileID: "learner", ProblemID: "arrays"}
	}
	return out, nil
}

func TestPrereqAuditFetchesSentinelRowBeforeReportingTruncation(t *testing.T) {
	store := &prereqAuditLimitStore{}
	handler := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{
		ID: "editor-1", AdminRole: "editor",
	}})
	recorder := httptest.NewRecorder()
	handler.handleGetPrereqAudit(recorder, httptest.NewRequest(http.MethodGet, "/api/learning/prereq-audit", nil))
	if recorder.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", recorder.Code, recorder.Body.String())
	}
	if store.requested != maxPrereqAuditOutcomes+1 {
		t.Fatalf("requested %d outcomes, want sentinel limit %d", store.requested, maxPrereqAuditOutcomes+1)
	}
	var body struct {
		SampleSize      int             `json:"sampleSize"`
		SampleTruncated bool            `json:"sampleTruncated"`
		Edges           json.RawMessage `json:"edges"`
		Suggestions     json.RawMessage `json:"suggestions"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.SampleSize != maxPrereqAuditOutcomes || !body.SampleTruncated {
		t.Fatalf("incorrect sample metadata: %+v", body)
	}
	if string(body.Edges) != "[]" || string(body.Suggestions) != "[]" {
		t.Fatalf("empty audit lists must be arrays: %s", recorder.Body.String())
	}
}

func TestEmptyPrereqAuditIncludesSampleMetadata(t *testing.T) {
	body := emptyPrereqAudit()
	if body["sampleSize"] != 0 || body["sampleTruncated"] != false {
		t.Fatalf("empty response omitted sample metadata: %+v", body)
	}
}
