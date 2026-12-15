package problemcanvas

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// Every study-canvas route, as Register mounts it, with its `study_canvas`
// decision. A route added there without a row here fails the count below, so
// the list cannot rot.
var studyCanvasRoutes = []struct {
	method, path string
	closed       bool
}{
	{http.MethodGet, "/api/problem-canvases", false},
	{http.MethodGet, "/api/problem-canvases/two-sum", false},
	{http.MethodPut, "/api/problem-canvases/two-sum", true},
	{http.MethodDelete, "/api/problem-canvases/two-sum", false},
}

func isStudyCanvasReleaseRefusal(rec *httptest.ResponseRecorder) bool {
	return rec.Code == http.StatusServiceUnavailable &&
		rec.Header().Get("Retry-After") == "60" &&
		strings.Contains(rec.Body.String(), "feature temporarily unavailable")
}

func serveStudyCanvas(store *memStore, gate featureflags.Gate, method, path string) *httptest.ResponseRecorder {
	h := NewHandler(store, stubAuth{p: signedIn()})
	h.SetFeatureGate(gate)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(putBody([]byte("doc"), false))))
	return rec
}

// With the flag off the write refuses before it reaches the store, and the
// reads still serve what the learner already has.
func TestStudyCanvasFlagOffStopsWritesAndKeepsReads(t *testing.T) {
	gate := featureflags.StaticGate{featureflags.StudyCanvas: false}
	for _, route := range studyCanvasRoutes {
		t.Run(route.method+" "+route.path, func(t *testing.T) {
			store := newMemStore()
			store.rows["two-sum"] = &Canvas{Summary: Summary{ItemID: "two-sum", UpdatedAt: store.clock}, Doc: []byte("kept")}
			rec := serveStudyCanvas(store, gate, route.method, route.path)
			if got := isStudyCanvasReleaseRefusal(rec); got != route.closed {
				t.Fatalf("closed=%v but refusal=%v: status=%d retry-after=%q body=%s",
					route.closed, got, rec.Code, rec.Header().Get("Retry-After"), rec.Body.String())
			}
			if string(store.rows["two-sum"].Doc) != "kept" {
				t.Fatalf("the stored canvas changed while study_canvas was off: %q", store.rows["two-sum"].Doc)
			}
			if !route.closed && route.method == http.MethodGet && rec.Code != http.StatusOK {
				t.Fatalf("read must still serve while the flag is off: status=%d body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestStudyCanvasFlagOnSavesTheWrite(t *testing.T) {
	store := newMemStore()
	rec := serveStudyCanvas(store, featureflags.StaticGate{featureflags.StudyCanvas: true},
		http.MethodPut, "/api/problem-canvases/two-sum")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.rows["two-sum"] == nil {
		t.Fatal("the write was answered but not saved")
	}
}

func TestStudyCanvasRouteListMatchesRegister(t *testing.T) {
	store := newMemStore()
	store.rows["two-sum"] = &Canvas{Summary: Summary{ItemID: "two-sum", UpdatedAt: store.clock}, Doc: []byte("kept")}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: signedIn()}).Register(mux)
	// A mounted route answers something other than the mux's 404/405 for its
	// method (the seeded row keeps the item GET off its own 404). DELETE is a
	// 405 by design, so it must carry its own explanation, not the mux's.
	for _, route := range studyCanvasRoutes {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(route.method, route.path, nil))
		if rec.Code == http.StatusNotFound ||
			rec.Code == http.StatusMethodNotAllowed && !strings.Contains(rec.Body.String(), "reset instead") {
			t.Fatalf("%s %s is not mounted (status %d)", route.method, route.path, rec.Code)
		}
	}
	raw, err := os.ReadFile("api.go")
	if err != nil {
		t.Fatalf("read api.go: %v", err)
	}
	if got := strings.Count(string(raw), ".HandleFunc(\""); got != len(studyCanvasRoutes) {
		t.Fatalf("Register mounts %d routes but the release list names %d — decide the new one", got, len(studyCanvasRoutes))
	}
}
