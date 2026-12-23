package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// clientFlagKeys is the registry's own answer to "which flags does a learner
// build read", so the assertions below cannot drift from the catalog.
func clientFlagKeys(production bool) map[string]bool {
	out := map[string]bool{}
	for _, def := range append(featureflags.Catalog(), featureflags.ExtensionDefinitions()...) {
		if clientReadsFlag(def, production) {
			out[string(def.Key)] = true
		}
	}
	return out
}

func TestPublicFeatureFlagsDropsUnknownAndServerOnlyKeys(t *testing.T) {
	effective := featureflags.NewService(nil).Snapshot(context.Background()).PublicFlagsWithExtensions()
	effective["not_a_registered_flag"] = true
	effective["internal_kill_switch"] = false
	effective[string(featureflags.Learn)] = false

	for _, production := range []bool{true, false} {
		got := publicFeatureFlags(effective, production)
		want := clientFlagKeys(production)
		for key := range got {
			if !want[key] {
				t.Fatalf("production=%v published %q, which no learner build reads", production, key)
			}
		}
		for key := range want {
			if _, ok := got[key]; !ok {
				t.Fatalf("production=%v dropped client-read flag %q: the client would fall back to its default", production, key)
			}
		}
	}
	// Non-vacuity: the production filter removes something real today.
	prod := publicFeatureFlags(effective, true)
	for _, key := range []featureflags.Key{featureflags.Experiments, featureflags.AnimationHub} {
		if _, ok := prod[string(key)]; ok {
			t.Fatalf("production published development-build flag %q", key)
		}
		if _, ok := publicFeatureFlags(effective, false)[string(key)]; !ok {
			t.Fatalf("a local API must still publish %q to the dev build that reads it", key)
		}
	}
	// Kill switches the client reads stay public whatever their value.
	for _, key := range []featureflags.Key{featureflags.AICoach, featureflags.Learn, featureflags.Games} {
		if enabled, ok := prod[string(key)]; !ok || enabled != effective[string(key)] {
			t.Fatalf("client-read flag %q was dropped or changed in the public config", key)
		}
	}
}

func TestClientReadsFlagKeepsServerEnforcedFlagsPrivate(t *testing.T) {
	server := featureflags.Definition{Key: "x", Enforcement: featureflags.EnforcementServer, BuildAvailability: "all"}
	if clientReadsFlag(server, false) || clientReadsFlag(server, true) {
		t.Fatal("a server-enforced flag reached the public config")
	}
	both := featureflags.Definition{Key: "y", Enforcement: featureflags.EnforcementBoth, BuildAvailability: "all"}
	if !clientReadsFlag(both, true) {
		t.Fatal("a client_server flag must reach the client that enforces half of it")
	}
}

func TestPublicSiteConfigServesClientFlagsWhileAdminKeepsAll(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	h := NewHandler(nil, nil, nil, nil, nil, WithFeatureFlagService(featureflags.NewService(nil)))
	raw, err := json.Marshal(map[string]any{"homeHeroPageSlug": "help"})
	if err != nil {
		t.Fatal(err)
	}
	h.siteConfig.put(time.Now(), raw, true, 0)

	rec := httptest.NewRecorder()
	h.handlePublicSiteConfig(rec, httptest.NewRequest(http.MethodGet, "/api/config/site", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	var body struct {
		FeatureFlags map[string]bool `json:"featureFlags"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	want := clientFlagKeys(true)
	if len(body.FeatureFlags) != len(want) {
		t.Fatalf("public config published %d flags, want the %d a production build reads", len(body.FeatureFlags), len(want))
	}
	for key := range body.FeatureFlags {
		if !want[key] {
			t.Fatalf("public config published %q", key)
		}
	}

	cfg, err := h.getSiteConfig(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	admin, _ := h.adminSiteConfigResponse(context.Background(), cfg)["featureFlags"].(map[string]bool)
	if all := len(featureflags.Catalog()) + len(featureflags.ExtensionDefinitions()); len(admin) != all {
		t.Fatalf("admin config shows %d flags, want every one of %d", len(admin), all)
	}
	if _, ok := admin[string(featureflags.Experiments)]; !ok {
		t.Fatal("admin config lost a development-build flag")
	}
}

func TestPublicSiteConfigWithoutFlagServiceKeepsDefaults(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	h := &Handler{}
	h.siteConfig.put(time.Now(), []byte(`{}`), true, 0)
	rec := httptest.NewRecorder()
	h.handlePublicSiteConfig(rec, httptest.NewRequest(http.MethodGet, "/api/config/site", nil))
	var body struct {
		FeatureFlags map[string]bool `json:"featureFlags"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.FeatureFlags) != len(clientFlagKeys(true)) {
		t.Fatalf("unwired flag service published %v; want every client flag at its default", body.FeatureFlags)
	}
	if on, ok := body.FeatureFlags[string(featureflags.RunAttestation)]; !ok || on {
		t.Fatalf("run_attestation = %v (present %v); want off while the capability is unset", on, ok)
	}
}
