//go:build integration

package reminders

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// The server never invents a zone: with nothing saved it answers an empty one
// so the client fills in the browser's, and a save without a zone keeps the
// one on file. UTC is only the last resort for a row created without one.
func TestEngagementPreferencesNeverInventUTCAgainstPostgres(t *testing.T) {
	url := os.Getenv("ENGAGEMENT_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set ENGAGEMENT_TEST_DATABASE_URL to an isolated migrated database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	newProfile := func(name string) string {
		t.Helper()
		var id string
		if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous) values ($1, false) returning id::text`, name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, id)
		})
		return id
	}
	call := func(profileID, method, body string) engagementEmailPreferences {
		t.Helper()
		h := NewEngagementEmailHandler(pool, engagementPreferenceTestAuth{profileID: profileID}, true)
		r := httptest.NewRequest(method, "https://learn.example.test/api/learning-email/preferences", strings.NewReader(body))
		r.Header.Set("Origin", "https://learn.example.test")
		w := httptest.NewRecorder()
		if method == http.MethodGet {
			h.handleGet(w, r)
		} else {
			h.handlePut(w, r)
		}
		if w.Code != http.StatusOK {
			t.Fatalf("%s status=%d body=%s", method, w.Code, w.Body.String())
		}
		var out engagementEmailPreferences
		if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}

	visitor := newProfile("Engagement zone visitor")
	if got := call(visitor, http.MethodGet, ""); got.Timezone != "" {
		t.Fatalf("unsaved zone = %q, want empty so the client supplies the browser's", got.Timezone)
	}
	saved := call(visitor, http.MethodPut, `{"productUpdates":false,"progressSummary":true,"timezone":"America/Chicago"}`)
	if saved.Timezone != "America/Chicago" {
		t.Fatalf("saved zone = %q", saved.Timezone)
	}
	kept := call(visitor, http.MethodPut, `{"productUpdates":true,"progressSummary":true,"timezone":""}`)
	if kept.Timezone != "America/Chicago" || !kept.ProductUpdates {
		t.Fatalf("a save without a zone replaced the saved one: %+v", kept)
	}

	blank := newProfile("Engagement zone blank")
	if got := call(blank, http.MethodPut, `{"productUpdates":true,"progressSummary":false,"timezone":""}`); got.Timezone != "UTC" {
		t.Fatalf("new row without a zone = %q, want the UTC last resort", got.Timezone)
	}
}
