package youtubestudio

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memberCreativeFake struct {
	records map[string]map[string]memberCreativeDocument
}

func creativeKey(kind, id string) string { return kind + ":" + id }

func (s *memberCreativeFake) List(_ context.Context, owner, kind string) ([]memberCreativeDocument, error) {
	out := []memberCreativeDocument{}
	for key, record := range s.records[owner] {
		if strings.HasPrefix(key, kind+":") {
			out = append(out, record)
		}
	}
	return out, nil
}

func (s *memberCreativeFake) Put(_ context.Context, owner, kind, id string, doc json.RawMessage, revision int64) (int64, error) {
	if s.records[owner] == nil {
		s.records[owner] = map[string]memberCreativeDocument{}
	}
	key := creativeKey(kind, id)
	if s.records[owner][key].Revision != revision {
		return 0, errMemberScriptConflict
	}
	result := memberCreativeDocument{ID: id, Document: doc, Revision: revision + 1}
	s.records[owner][key] = result
	return result.Revision, nil
}

func (s *memberCreativeFake) Delete(_ context.Context, owner, kind, id string, revision int64) error {
	key := creativeKey(kind, id)
	if s.records[owner][key].Revision != revision {
		return errMemberScriptConflict
	}
	delete(s.records[owner], key)
	return nil
}

func creativeRequest(store memberCreativeDocumentStore, auth bookAuth, method, path, body string) *httptest.ResponseRecorder {
	h := NewHandler(nil, nil, auth)
	h.memberCreativeStore = store
	h.SetEntitlementEngine(memberStudioEngine())
	mux := http.NewServeMux()
	h.registerMemberCreativeDocumentRoutes(mux)
	w := httptest.NewRecorder()
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	if auth.profile != nil {
		r.Header.Set("X-LinearBits-Studio-Account", auth.profile.ID)
	}
	mux.ServeHTTP(w, r)
	return w
}

func TestMemberCreativeDocumentsStayPrivateAndProGated(t *testing.T) {
	store := &memberCreativeFake{records: map[string]map[string]memberCreativeDocument{}}
	alice := bookAuth{profile: memberProProfile("alice")}
	bob := bookAuth{profile: memberProProfile("bob")}
	free := bookAuth{profile: &identitykit.Profile{ID: "free", PlanID: "free"}}
	path := "/api/studio/youtube/documents/article/my-article"
	article := `{"revision":0,"document":{"slug":"my-article","title":"Private draft"}}`
	if got := creativeRequest(store, alice, http.MethodPut, path, article); got.Code != http.StatusOK {
		t.Fatalf("save: %d %s", got.Code, got.Body.String())
	}
	if got := creativeRequest(store, alice, http.MethodPut, path, article); got.Code != http.StatusConflict {
		t.Fatalf("stale save: %d", got.Code)
	}
	if got := creativeRequest(store, bob, http.MethodGet, "/api/studio/youtube/documents/article", ""); got.Code != http.StatusOK || strings.Contains(got.Body.String(), "Private draft") {
		t.Fatalf("other account saw draft: %d %s", got.Code, got.Body.String())
	}
	if got := creativeRequest(store, alice, http.MethodGet, "/api/studio/youtube/documents/article", ""); got.Code != http.StatusOK || !strings.Contains(got.Body.String(), "Private draft") {
		t.Fatalf("owner cannot read draft: %d %s", got.Code, got.Body.String())
	}
	if got := creativeRequest(store, free, http.MethodPut, path, article); got.Code != http.StatusPaymentRequired {
		t.Fatalf("free save: %d, want Pro gate", got.Code)
	}
	downgraded := bookAuth{profile: &identitykit.Profile{ID: "alice", PlanID: "free"}}
	if got := creativeRequest(store, downgraded, http.MethodGet, "/api/studio/youtube/documents/article", ""); got.Code != http.StatusOK || !strings.Contains(got.Body.String(), "Private draft") {
		t.Fatalf("downgraded owner cannot read their draft: %d %s", got.Code, got.Body.String())
	}
	for _, actor := range []bookAuth{{}, {profile: memberProProfile("alice"), impersonating: true}} {
		if got := creativeRequest(store, actor, http.MethodGet, "/api/studio/youtube/documents/article", ""); got.Code == http.StatusOK {
			t.Fatal("unauthorized account read documents")
		}
	}
	if got := creativeRequest(store, downgraded, http.MethodDelete, path, `{"revision":1}`); got.Code != http.StatusNoContent {
		t.Fatalf("delete: %d %s", got.Code, got.Body.String())
	}
}

func TestMemberCreativeDocumentValidation(t *testing.T) {
	store := &memberCreativeFake{records: map[string]map[string]memberCreativeDocument{}}
	actor := bookAuth{profile: memberProProfile("alice")}
	for _, pathAndBody := range [][2]string{
		{"/api/studio/youtube/documents/article/draft", `{"revision":0,"document":{"slug":"other","title":"Wrong id"}}`},
		{"/api/studio/youtube/documents/resource/link", `{"revision":0,"document":{"id":"link","name":"Insecure","url":"http://example.com"}}`},
		{"/api/studio/youtube/documents/publication/draft", `{"revision":0,"document":{"slug":"draft","title":"No public kind"}}`},
	} {
		if got := creativeRequest(store, actor, http.MethodPut, pathAndBody[0], pathAndBody[1]); got.Code != http.StatusBadRequest {
			t.Fatalf("accepted invalid document: %d %s", got.Code, pathAndBody[0])
		}
	}
}
