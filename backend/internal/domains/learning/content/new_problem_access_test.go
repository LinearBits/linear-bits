package content

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type problemCreateCapture struct {
	*stubStore
	problem *ProblemInput
}

func (s *problemCreateCapture) UpsertProblem(ctx context.Context, in ProblemInput) (*ContentProblem, error) {
	s.problem = &in
	return s.stubStore.UpsertProblem(ctx, in)
}

// A problem created without a tier is Pro: under migration 330 a missing
// paywall row means Free, so every new problem used to open to Free and
// signed-out learners and grow the 20-problem Free set.
func TestNewProblemPaywallRowsDefaultFromDifficultyAndAcceptOverride(t *testing.T) {
	post := func(mux http.Handler, path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, strings.NewReader(body)))
		return rec
	}

	t.Run("item that creates its problem", func(t *testing.T) {
		for _, tc := range []struct {
			payload string
			want    string
		}{
			{`,"difficulty":"Easy"`, newProblemAccessFree},
			{`,"difficulty":"Medium"`, newProblemAccessPro},
			{``, newProblemAccessPro},
			{`,"difficulty":"Easy","access":"pro"`, newProblemAccessPro},
			{`,"difficulty":"Medium","access":" Free "`, newProblemAccessFree},
		} {
			store := &stubStore{}
			rec := post(editorHandler(store), "/api/content/items",
				`{"id":"new-problem","courseId":"course","topicId":"topic","kind":"problem","title":"New","problemId":"new-problem","createProblem":true`+tc.payload+`}`)
			if rec.Code != http.StatusOK || !store.createdItemWithProblem {
				t.Fatalf("payload %q: status=%d body=%s", tc.payload, rec.Code, rec.Body.String())
			}
			if store.lastItemInput.Access != tc.want {
				t.Fatalf("payload %q: stored tier %q, want %q", tc.payload, store.lastItemInput.Access, tc.want)
			}
		}
		for _, body := range []string{
			`{"id":"new-problem","courseId":"course","topicId":"topic","kind":"problem","title":"New","problemId":"new-problem","createProblem":true,"access":"gold"}`,
			// A reading has no problem to tier.
			`{"id":"new-reading","courseId":"course","topicId":"topic","kind":"reading","title":"New","access":"free"}`,
		} {
			store := &stubStore{}
			rec := post(editorHandler(store), "/api/content/items", body)
			if rec.Code != http.StatusBadRequest || store.createdItemWithProblem {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
		}
	})

	t.Run("problem create", func(t *testing.T) {
		for _, tc := range []struct {
			payload string
			want    string
		}{
			{`,"difficulty":"Easy"`, newProblemAccessFree},
			{`,"difficulty":"Hard"`, newProblemAccessPro},
			{``, newProblemAccessPro},
			{`,"difficulty":"Hard","access":"free"`, newProblemAccessFree},
			{`,"difficulty":"Easy","access":"pro"`, newProblemAccessPro},
		} {
			store := &problemCreateCapture{stubStore: &stubStore{}}
			rec := post(editorHandler(store), "/api/content/problems", `{"id":"p1","title":"T"`+tc.payload+`}`)
			if rec.Code != http.StatusOK || store.problem == nil {
				t.Fatalf("payload %q: status=%d body=%s", tc.payload, rec.Code, rec.Body.String())
			}
			if store.problem.Access != tc.want {
				t.Fatalf("payload %q: stored tier %q, want %q", tc.payload, store.problem.Access, tc.want)
			}
		}
		store := &problemCreateCapture{stubStore: &stubStore{}}
		if rec := post(editorHandler(store), "/api/content/problems", `{"id":"p1","title":"T","access":"premium"}`); rec.Code != http.StatusBadRequest || store.problem != nil {
			t.Fatalf("unknown tier status=%d body=%s", rec.Code, rec.Body.String())
		}
	})

	t.Run("content import", func(t *testing.T) {
		actor := &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner}
		store := &stubContentImporter{stubStore: &stubStore{}}
		rec := postContentImport(contentImportMux(store, actor), `{"rows":[
			{"type":"problem","id":"easy-default","title":"Easy","courseId":"c","topicId":"t","difficulty":"Easy"},
			{"type":"problem","id":"medium-default","title":"Medium","courseId":"c","topicId":"t","difficulty":"Medium"},
			{"type":"problem","id":"override-free","title":"Override","courseId":"c","topicId":"t","difficulty":"Hard","access":"free"}
		]}`)
		if rec.Code != http.StatusCreated || len(store.rows) != 3 {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		if store.rows[0].Access != newProblemAccessFree || store.rows[1].Access != newProblemAccessPro || store.rows[2].Access != newProblemAccessFree {
			t.Fatalf("tiers = %q, %q, %q", store.rows[0].Access, store.rows[1].Access, store.rows[2].Access)
		}
		for _, body := range []string{
			`{"rows":[{"type":"problem","id":"p","title":"P","courseId":"c","topicId":"t","access":"gold"}]}`,
			`{"rows":[{"type":"course","id":"c","title":"C","access":"free"}]}`,
			`{"rows":[{"type":"topic","id":"t","title":"T","courseId":"c","access":"pro"}]}`,
		} {
			store.rows = nil
			if rec := postContentImport(contentImportMux(store, actor), body); rec.Code != http.StatusBadRequest || store.rows != nil {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
		}
	})
}

func TestResolveNewProblemAccess(t *testing.T) {
	for _, tc := range []struct {
		raw, diff, want string
	}{
		{"", "Easy", "free"},
		{"", "easy", "free"},
		{"", "Medium", "pro"},
		{"", "Hard", "pro"},
		{"", "", "pro"},
		{"pro", "Easy", "pro"},
		{"PRO", "Easy", "pro"},
		{" free ", "Medium", "free"},
	} {
		if got, err := resolveNewProblemAccess(tc.raw, tc.diff); err != nil || got != tc.want {
			t.Fatalf("resolveNewProblemAccess(%q, %q) = %q, %v; want %q", tc.raw, tc.diff, got, err, tc.want)
		}
	}
	for _, raw := range []string{"premium", "starter", "0"} {
		if _, err := resolveNewProblemAccess(raw, "Easy"); err == nil {
			t.Fatalf("resolveNewProblemAccess(%q, Easy) accepted an unknown tier", raw)
		}
	}
}
