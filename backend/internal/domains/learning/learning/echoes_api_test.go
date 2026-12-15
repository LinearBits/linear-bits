package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/padml"
)

type stubPadMLEchoes struct {
	hits      []padml.EchoHit
	err       error
	available bool
}

func (s stubPadMLEchoes) Available() bool { return s.available }
func (s stubPadMLEchoes) PredictDifficulty(context.Context, string, string, string) (padml.DifficultyPrediction, error) {
	return padml.DifficultyPrediction{}, nil
}
func (s stubPadMLEchoes) Recommend(context.Context, string, []map[string]any) ([]padml.RankCandidate, error) {
	return nil, nil
}
func (s stubPadMLEchoes) PredictEchoes(context.Context, string, string, int) ([]padml.EchoHit, error) {
	return s.hits, s.err
}
func (s stubPadMLEchoes) OptimizeFsrs(context.Context, string, []map[string]any) (padml.FsrsParams, error) {
	return padml.FsrsParams{}, nil
}
func (s stubPadMLEchoes) ModelInfo(context.Context, string) (map[string]any, error) {
	return nil, nil
}

type stubAuthEchoes struct {
	profile *identitykit.Profile
	code    int
	msg     string
}

func (a stubAuthEchoes) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if a.code != 0 {
		return nil, a.code, a.msg
	}
	if a.profile != nil {
		return a.profile, 0, ""
	}
	return &identitykit.Profile{ID: "user-1"}, 0, ""
}

func echoesHandler(pad PadMLClient, auth identitykit.Authenticator) http.Handler {
	h := &Handler{auth: auth, padML: pad, problemGate: openProblemGate{}}
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestHandleGetEchoesRejected(t *testing.T) {
	mux := echoesHandler(
		stubPadMLEchoes{
			available: true,
			hits:      []padml.EchoHit{{ProblemID: "p1", BlockID: "b1", Cosine: 0.9, ClusterID: 2}},
		},
		stubAuthEchoes{},
	)
	q := url.Values{"code": {"swap(a,b)"}, "lang": {"python"}, "topK": {"3"}}
	req := httptest.NewRequest(http.MethodGet, "/api/learning/echoes?"+q.Encode(), nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("status=%d want 405 body=%s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Allow"); got != http.MethodPost {
		t.Fatalf("Allow=%q want POST", got)
	}
}

func TestHandlePostEchoesUnauthorized(t *testing.T) {
	mux := echoesHandler(
		stubPadMLEchoes{available: true},
		stubAuthEchoes{code: http.StatusUnauthorized, msg: "sign in required"},
	)
	req := httptest.NewRequest(
		http.MethodPost,
		"/api/learning/echoes",
		strings.NewReader(`{"code":"x=1"}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d", rec.Code)
	}
}

func TestHandlePostEchoesReturnsCompatibilityEnvelope(t *testing.T) {
	mux := echoesHandler(stubPadMLEchoes{available: true}, stubAuthEchoes{})
	req := httptest.NewRequest(
		http.MethodPost,
		"/api/learning/echoes",
		strings.NewReader(`{"code":"x=1"}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d", rec.Code)
	}
	var body struct {
		PolicyVersion string `json:"policyVersion"`
		Hits          []any  `json:"hits"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &body)
	if body.PolicyVersion != "echoes-unavailable" || len(body.Hits) != 0 {
		t.Fatalf("body=%s", rec.Body.String())
	}
}
