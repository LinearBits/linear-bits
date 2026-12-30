//go:build integration

package techskills

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestQuestionSetSharing(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	verified := time.Now()
	owner := &identitykit.Profile{ID: uuid.NewString(), DisplayName: "Interviewer"}
	candidate := &identitykit.Profile{ID: uuid.NewString(), Email: "Candidate@example.org", EmailVerifiedAt: &verified}
	unverified := &identitykit.Profile{ID: uuid.NewString(), Email: candidate.Email}
	other := &identitykit.Profile{ID: uuid.NewString(), Email: "other@example.org", EmailVerifiedAt: &verified}
	t.Cleanup(func() {
		if _, err := pool.Exec(ctx, "delete from learn.tech_question_sets where owner_profile_id = $1", owner.ID); err != nil {
			t.Error(err)
		}
	})
	repo := NewRepository(database.NewDB(pool))
	request := func(p *identitykit.Profile, method, path, body, kind string, status int) string {
		t.Helper()
		h := NewHandler(repo, viewerAuth{profile: p}, WithFeatureGate(featureflags.StaticGate{featureflags.Tech: true}),
			WithIncidentAccess(func(_ context.Context, p *identitykit.Profile) bool { return p.ID == owner.ID }))
		mux := http.NewServeMux()
		h.Register(mux)
		r := httptest.NewRequest(method, questionSetsPath+path, strings.NewReader(body))
		r.Header.Set("Content-Type", kind)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != status || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatalf("%s %s: got %d, want %d, body %s", method, path, w.Code, status, w.Body.String())
		}
		return w.Body.String()
	}
	const question = "big-o-amortized-analysis-core"
	const jsonType = "application/json"
	create := func(mode, email string) ownedSet {
		t.Helper()
		var set ownedSet
		body := `{"title":"Interview","mode":"` + mode + `","candidateEmail":"` + email + `","questions":[{"skillId":"big-o","questionId":"` + question + `"}]}`
		if err := json.Unmarshal([]byte(request(owner, "POST", "", body, jsonType, 201)), &set); err != nil || set.Token == "" || len(set.Questions) != 1 {
			t.Fatalf("create failed: %v", err)
		}
		return set
	}
	open := func(p *identitykit.Profile, set ownedSet, status int) string {
		t.Helper()
		return request(p, "POST", "/open", `{"token":"`+set.Token+`"}`, jsonType, status)
	}
	request(candidate, "POST", "/authorize", "", "", 403)
	request(owner, "POST", "/authorize", "", "", 204)
	public := create(practice, "")
	if body := open(nil, public, 200); strings.Contains(body, "interviewerName") || strings.Contains(body, "token") || strings.Contains(body, "Answer") {
		t.Fatalf("practice disclosed private data %s", body)
	}
	request(other, "DELETE", "/"+public.ID, "", "", 404)
	request(owner, "DELETE", "/"+public.ID, "", "", 204)
	open(nil, public, 410)
	set := create(takeHome, candidate.Email)
	open(nil, set, 401)
	open(unverified, set, 403)
	open(other, set, 403)
	if body := open(candidate, set, 200); !strings.Contains(body, owner.DisplayName) || strings.Contains(body, "candidateEmail") || strings.Contains(body, "token") {
		t.Fatalf("unexpected invite %s", body)
	}
	if body := request(owner, "GET", "", "", "", 200); strings.Contains(body, set.Token) || strings.Contains(body, public.Token) {
		t.Fatal("owner list returned bearer tokens")
	}
	audio := []byte("\x1a\x45\xdf\xa3\x9f\x42\x82\x84webm\x42\x87\x81\x04")
	submit := func(text string, recording []byte, status int) string {
		t.Helper()
		var body bytes.Buffer
		form := multipart.NewWriter(&body)
		if err := form.WriteField("token", set.Token); err != nil {
			t.Fatal(err)
		}
		if err := form.WriteField("answers", `[{"questionId":"`+question+`","text":"`+text+`"}]`); err != nil {
			t.Fatal(err)
		}
		header := textproto.MIMEHeader{}
		header.Set("Content-Disposition", `form-data; name="audio:`+question+`"; filename="answer.webm"`)
		header.Set("Content-Type", "audio/webm; codecs=opus")
		part, err := form.CreatePart(header)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := part.Write(recording); err != nil {
			t.Fatal(err)
		}
		if err := form.Close(); err != nil {
			t.Fatal(err)
		}
		return request(candidate, "POST", "/submit", body.String(), form.FormDataContentType(), status)
	}
	submit("answer", []byte("not audio"), 422)
	receipt := submit("answer", audio, 200)
	if receipt != submit("replacement", audio, 200) || strings.Contains(receipt, "answer") {
		t.Fatal("submission isn't idempotent or leaked answers")
	}
	path := "/" + set.ID + "/submission"
	request(other, "GET", path, "", "", 404)
	request(candidate, "GET", path+"/audio/"+question, "", "", 404)
	if body := request(owner, "GET", path, "", "", 200); !strings.Contains(body, `"text":"answer"`) || !strings.Contains(body, `"audioType":"audio/webm"`) {
		t.Fatalf("unexpected submission %s", body)
	}
	if request(owner, "GET", path+"/audio/"+question, "", "", 200) != string(audio) {
		t.Fatal("recording changed")
	}
	request(owner, "DELETE", "/"+set.ID, "", "", 204)
	open(candidate, set, 410)
	request(owner, "GET", path, "", "", 200)
}
