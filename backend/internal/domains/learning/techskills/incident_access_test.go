package techskills

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type viewerAuth struct {
	profile *identitykit.Profile
	code    int
}

func (a viewerAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.profile, a.code, ""
}

func TestIncidentAnswersAreWithheldFromEveryPublicReadWithoutPro(t *testing.T) {
	pro := &identitykit.Profile{ID: "pro"}
	proOnly := func(_ context.Context, p *identitykit.Profile) bool { return p == pro }
	cases := []struct {
		name   string
		auth   identitykit.Authenticator
		access IncidentAccess
		open   bool
	}{
		{"guest", viewerAuth{code: http.StatusUnauthorized}, proOnly, false},
		{"anonymous", viewerAuth{profile: &identitykit.Profile{ID: "anon", IsAnonymous: true}}, func(context.Context, *identitykit.Profile) bool { return true }, false},
		{"free", viewerAuth{profile: &identitykit.Profile{ID: "free"}}, proOnly, false},
		{"pro", viewerAuth{profile: pro}, proOnly, true},
		{"plan check not wired", viewerAuth{profile: pro}, nil, false},
	}
	embedded, err := parseEmbeddedCatalog(techSkillsJSON)
	if err != nil {
		t.Fatal(err)
	}
	var want []IncidentPlaybook
	for _, skill := range embedded.Skills {
		if skill.ID == "postgresql" {
			want = skill.IncidentPlaybooks
		}
	}
	if len(want) < 2 {
		t.Fatalf("postgresql has %d incidents, want at least 2", len(want))
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(nil, tc.auth, WithIncidentAccess(tc.access))
			h.SetFeatureGate(featureflags.StaticGate{featureflags.Tech: true})
			mux := http.NewServeMux()
			h.Register(mux)
			read := func(method, path, body string) *httptest.ResponseRecorder {
				t.Helper()
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
				if rec.Code != http.StatusOK {
					t.Fatalf("%s %s = %d %s", method, path, rec.Code, rec.Body)
				}
				if rec.Header().Get("Cache-Control") != "private, no-store" || rec.Header().Get("Vary") != "Cookie" {
					t.Fatalf("%s headers = %v", path, rec.Header())
				}
				if strings.Contains(rec.Body.String(), want[1].RootCause) != tc.open {
					t.Fatalf("%s %s: second answer present = %v, want %v", method, path, !tc.open, tc.open)
				}
				return rec
			}
			var catalog Catalog
			if err := json.Unmarshal(read(http.MethodGet, "/api/tech-skills", "").Body.Bytes(), &catalog); err != nil {
				t.Fatal(err)
			}
			for _, skill := range catalog.Skills {
				for i, incident := range skill.IncidentPlaybooks {
					answered := incident.RootCause != "" && incident.Mitigation != ""
					if wantOpen := tc.open || i == 0; incident.Symptom == "" || answered != wantOpen || incident.Locked == wantOpen {
						t.Fatalf("%s incident %d = %+v, open want %v", skill.ID, i, incident, wantOpen)
					}
				}
			}
			read(http.MethodGet, "/api/tech-skills/postgresql", "")
			read(http.MethodPost, "/api/tech-skills/lookup", `{"names":["postgres"]}`)
		})
	}
}

func TestLockedFlagIsNeverStored(t *testing.T) {
	prepared, err := prepareSkill(SkillInput{IncidentPlaybooks: []IncidentPlaybook{{Symptom: "s", RootCause: "r", Mitigation: "m", Locked: true}}})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(prepared.incidentsArg.(string), "locked") {
		t.Fatalf("stored incidents = %v", prepared.incidentsArg)
	}
}
