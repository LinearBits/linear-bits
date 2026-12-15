package content

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func personalizedContentHandler(t *testing.T, auth stubAuth, item *ContentItem) *Handler {
	t.Helper()
	itemCopy := *item
	itemCopy.LessonBody = append(json.RawMessage(nil), item.LessonBody...)
	h := NewHandler(&stubStore{
		courses: positionalTestCourses(),
		item:    &itemCopy,
		problem: premiumProblemForTest(),
		itemIDsByProb: map[string][]string{
			"two-sum": {"p2"},
		},
	}, auth)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(curatedSet())
	return h
}

func servePersonalizedContent(t *testing.T, h *Handler, path string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("%s status=%d body=%s", path, rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "private, no-store" {
		t.Fatalf("%s Cache-Control=%q", path, got)
	}
	if !strings.Contains(rec.Header().Get("Vary"), "Cookie") {
		t.Fatalf("%s Vary=%q, want Cookie", path, rec.Header().Get("Vary"))
	}
	return rec
}

func TestPersonalizedContentResponsesNeverEnterSharedCaches(t *testing.T) {
	problemID := "two-sum"
	problemItem := publishedContentItemForTest(&ContentItem{
		ID: "p2", CourseID: "arrays", Kind: "problem", Title: "Two Sum",
		ProblemID: &problemID, PluginID: "two-sum",
		LessonBody: json.RawMessage(`{"paid":"item-secret"}`),
	})
	checkpointItem := publishedContentItemForTest(&ContentItem{
		ID: "checkpoint", CourseID: "arrays", Kind: "quiz", Title: "Checkpoint",
		LessonBody: json.RawMessage(`{
			"questions": [{
				"id": "q1",
				"prompt": "Which invariant matters?",
				"choices": [
					{"label": "Window validity", "isCorrect": true},
					{"label": "Random order", "isCorrect": false}
				]
			}]
		}`),
	})
	viewers := []struct {
		name string
		auth stubAuth
	}{
		{name: "guest", auth: freeSetGuest},
		{name: "free", auth: freeSetFree},
		{name: "pro", auth: freeSetPro},
	}

	itemBodies := make(map[string]string, len(viewers))
	problemBodies := make(map[string]string, len(viewers))
	for _, viewer := range viewers {
		t.Run(viewer.name, func(t *testing.T) {
			itemBodies[viewer.name] = servePersonalizedContent(
				t,
				personalizedContentHandler(t, viewer.auth, problemItem),
				"/api/content/items/p2",
			).Body.String()
			problemBodies[viewer.name] = servePersonalizedContent(
				t,
				personalizedContentHandler(t, viewer.auth, problemItem),
				"/api/content/problems/two-sum",
			).Body.String()
			servePersonalizedContent(
				t,
				personalizedContentHandler(t, viewer.auth, checkpointItem),
				"/api/content/checkpoints/checkpoint",
			)
		})
	}

	if itemBodies["free"] == itemBodies["guest"] || problemBodies["free"] == problemBodies["guest"] {
		t.Fatal("guest and signed-in representations unexpectedly match")
	}
}
