package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestSanitizePublicSiteConfigIncludesMaintenanceButNeverRawFlags(t *testing.T) {
	cfg := map[string]any{
		"featureFlags": map[string]any{
			"learn": true,
			"plans": false,
		},
		"homeHeroPageSlug": "help",
		"hubDefaultTab":    "jobs",
		"maintenance": map[string]any{
			"enabled": true,
			"message": "Deploying",
		},
		"legalTerms": map[string]any{
			"version":      "2026-08-05",
			"reviewedAt":   "2026-10-15",
			"url":          "/terms",
			"effectiveAt":  "2026-11-01T00:00:00Z",
			"counselEmail": "must-not-leak-either",
		},
		"announcement": map[string]any{
			"enabled":      true,
			"id":           "launch-2026-10",
			"message":      "Pro launches Monday",
			"href":         "/pricing",
			"tone":         "success",
			"dismissible":  false,
			"operatorNote": "must-not-leak",
		},
		"secretInternal": "must-not-leak",
	}

	public := sanitizePublicSiteConfig(cfg)
	if _, ok := public["secretInternal"]; ok {
		t.Fatal("public config leaked non-allowlisted keys")
	}
	terms, _ := public["legalTerms"].(map[string]any)
	if terms["version"] != "2026-08-05" || terms["reviewedAt"] != "2026-10-15" ||
		terms["url"] != "/terms" || terms["effectiveAt"] != "2026-11-01T00:00:00Z" {
		t.Fatalf("legalTerms not published: %v", terms)
	}
	if _, ok := terms["counselEmail"]; ok {
		t.Fatal("legalTerms published a non-allowlisted field")
	}
	ann, _ := public["announcement"].(map[string]any)
	if ann["enabled"] != true || ann["id"] != "launch-2026-10" || ann["message"] != "Pro launches Monday" ||
		ann["href"] != "/pricing" || ann["tone"] != "success" || ann["dismissible"] != false {
		t.Fatalf("announcement not published: %v", ann)
	}
	if _, ok := ann["operatorNote"]; ok {
		t.Fatal("announcement published a non-allowlisted field")
	}
	// A partial stored announcement still projects every field so the banner
	// never branches on an absent key.
	partial := sanitizePublicSiteConfig(map[string]any{"announcement": map[string]any{"message": "hi", "tone": "loud"}})
	ann, _ = partial["announcement"].(map[string]any)
	if ann["enabled"] != false || ann["tone"] != "info" || ann["dismissible"] != true || ann["href"] != "" || ann["id"] != "" {
		t.Fatalf("partial announcement defaults = %v", ann)
	}

	raw, err := json.Marshal(public)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var got map[string]any
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}

	maint, ok := got["maintenance"].(map[string]any)
	if !ok {
		t.Fatalf("expected maintenance on public config, got %v", got)
	}
	if maint["enabled"] != true {
		t.Fatalf("maintenance.enabled = %v, want true", maint["enabled"])
	}
	if maint["message"] != "Deploying" {
		t.Fatalf("maintenance.message = %v, want Deploying", maint["message"])
	}

	if _, ok := got["featureFlags"]; ok {
		t.Fatalf("raw featureFlags bypassed typed allowlist: %v", got["featureFlags"])
	}
}

func TestSanitizePublicSiteConfigOmitsMissingMaintenance(t *testing.T) {
	public := sanitizePublicSiteConfig(map[string]any{
		"featureFlags": map[string]any{"learn": true},
	})
	if _, ok := public["maintenance"]; ok {
		t.Fatalf("unexpected maintenance key: %v", public)
	}
}

func TestSanitizePublicSiteConfigFreeSolutionLanguages(t *testing.T) {
	public := sanitizePublicSiteConfig(map[string]any{
		"freeSolutionLanguages": []any{"go", "PYTHON", "go ", 7, "not a language!"},
	})
	langs, ok := public["freeSolutionLanguages"].([]string)
	if !ok || len(langs) != 2 || langs[0] != "go" || langs[1] != "python" {
		t.Fatalf("freeSolutionLanguages not normalized: %#v", public["freeSolutionLanguages"])
	}
	// Absent or unusable, every viewer still gets the default rather than no
	// languages at all.
	for _, cfg := range []map[string]any{{}, {"freeSolutionLanguages": []any{}}, {"freeSolutionLanguages": "go"}} {
		got, _ := sanitizePublicSiteConfig(cfg)["freeSolutionLanguages"].([]string)
		if len(got) != 1 || got[0] != "python" {
			t.Fatalf("default for %v = %#v, want [python]", cfg, got)
		}
	}
	if _, leaked := sanitizePublicSiteConfig(map[string]any{"proFeatures": map[string]any{"dojoPro": true}})["proFeatures"]; leaked {
		t.Fatal("retired proFeatures block is still published")
	}
}

func TestSanitizePublicSiteConfigLibraryPins(t *testing.T) {
	public := sanitizePublicSiteConfig(map[string]any{
		"libraryPins": []any{"prep-arrays-two-sum", " two-sum-sorted", "prep-arrays-two-sum", 7, "Bad Id!"},
	})
	pins, ok := public["libraryPins"].([]string)
	if !ok || len(pins) != 2 || pins[0] != "prep-arrays-two-sum" || pins[1] != "two-sum-sorted" {
		t.Fatalf("libraryPins not normalized: %#v", public["libraryPins"])
	}
	// Absent stays absent so the learner app keeps its default order.
	if _, present := sanitizePublicSiteConfig(map[string]any{})["libraryPins"]; present {
		t.Fatal("libraryPins published without a stored list")
	}
	empty, ok := sanitizePublicSiteConfig(map[string]any{"libraryPins": []any{}})["libraryPins"].([]string)
	if !ok || len(empty) != 0 {
		t.Fatalf("stored empty list = %#v, want []", empty)
	}
}

func TestValidateLibraryPinsPatch(t *testing.T) {
	for _, good := range []any{[]any{}, []any{"prep-arrays-two-sum", "two-sum-sorted"}} {
		if err := validateSiteConfigPatch(map[string]any{"libraryPins": good}); err != nil {
			t.Fatalf("rejected %#v: %v", good, err)
		}
	}
	tooMany := make([]any, maxLibraryPins+1)
	for i := range tooMany {
		tooMany[i] = fmt.Sprintf("item-%d", i)
	}
	for _, bad := range []any{
		"two-sum",
		[]any{"two-sum", 3},
		[]any{"Two Sum"},
		[]any{"two-sum", "two-sum"},
		tooMany,
	} {
		if err := validateSiteConfigPatch(map[string]any{"libraryPins": bad}); err == nil {
			t.Fatalf("accepted %#v", bad)
		}
	}
}

func TestValidateFreeSolutionLanguagesPatch(t *testing.T) {
	if err := validateSiteConfigPatch(map[string]any{"freeSolutionLanguages": []any{"go", "python"}}); err != nil {
		t.Fatalf("unexpected validation error: %v", err)
	}
	for _, bad := range []any{
		[]any{},
		"go",
		[]any{"go", 3},
		[]any{"Go Lang"},
		[]any{"a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"},
	} {
		if err := validateSiteConfigPatch(map[string]any{"freeSolutionLanguages": bad}); err == nil {
			t.Fatalf("accepted %#v", bad)
		}
	}
	if err := validateSiteConfigPatch(map[string]any{"proFeatures": map[string]any{"dojoPro": true}}); err == nil {
		t.Fatal("retired proFeatures block is still writable")
	}
}

func TestPublicSiteConfigReminderAvailabilityComesFromMailService(t *testing.T) {
	for _, tc := range []struct {
		name string
		mail MailStatus
		want bool
	}{
		{name: "missing mail service"},
		{name: "unconfigured mail service", mail: stubMail{available: false}},
		{name: "configured mail service", mail: stubMail{available: true}, want: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			stored := map[string]any{
				"homeHeroPageSlug":  "help",
				"learningReminders": map[string]any{"available": !tc.want},
				"internalSecret":    "must-not-leak",
			}
			h := NewHandler(nil, nil, nil, nil, nil, WithMailStatus(tc.mail))
			view := h.publicSiteConfigView(stored)
			raw, err := json.Marshal(view)
			if err != nil {
				t.Fatal(err)
			}
			var response struct {
				LearningReminders *struct {
					Available bool `json:"available"`
				} `json:"learningReminders"`
			}
			if err := json.Unmarshal(raw, &response); err != nil {
				t.Fatal(err)
			}
			if response.LearningReminders == nil || response.LearningReminders.Available != tc.want {
				t.Fatalf("reminder availability does not match mail service: %s", raw)
			}
			if view["homeHeroPageSlug"] != "help" || view["internalSecret"] != nil {
				t.Fatalf("public config allowlist changed: %s", raw)
			}
			if stored["learningReminders"].(map[string]any)["available"] != !tc.want {
				t.Fatal("capability overlay mutated the stored config")
			}
		})
	}
}

func TestApplyRunAttestationFlag(t *testing.T) {
	t.Run("forces off when secret unset", func(t *testing.T) {
		public := map[string]any{
			"featureFlags": map[string]any{"run_attestation": true, "learn": true},
		}
		applyRunAttestationFlag(public, false)
		flags := public["featureFlags"].(map[string]any)
		if flags["run_attestation"] != false {
			t.Fatalf("want false when unset, got %v", flags["run_attestation"])
		}
		if flags["learn"] != true {
			t.Fatalf("clobbered sibling flags: %v", flags)
		}
	})
	t.Run("defaults on when secret set", func(t *testing.T) {
		public := map[string]any{"featureFlags": map[string]any{"learn": true}}
		applyRunAttestationFlag(public, true)
		flags := public["featureFlags"].(map[string]any)
		if flags["run_attestation"] != true {
			t.Fatalf("want true when configured, got %v", flags["run_attestation"])
		}
	})
	t.Run("respects admin kill switch", func(t *testing.T) {
		public := map[string]any{
			"featureFlags": map[string]any{"run_attestation": false},
		}
		applyRunAttestationFlag(public, true)
		flags := public["featureFlags"].(map[string]any)
		if flags["run_attestation"] != false {
			t.Fatalf("admin false should stick, got %v", flags["run_attestation"])
		}
	})
	t.Run("creates featureFlags map when missing", func(t *testing.T) {
		public := map[string]any{}
		applyRunAttestationFlag(public, true)
		flags := public["featureFlags"].(map[string]any)
		if flags["run_attestation"] != true {
			t.Fatalf("want true, got %v", flags)
		}
	})
}

// The admin editor hydrates its checkboxes from this document. Returning the
// raw stored doc showed run_attestation unchecked while learners were served
// true, and left the operator no single-save way to write the explicit false.
func TestAdminSiteConfigViewOverlaysRunAttestation(t *testing.T) {
	stored := map[string]any{
		"featureFlags":     map[string]any{"learn": true},
		"homeHeroPageSlug": "help",
	}
	view := adminSiteConfigView(stored, true)

	flags, ok := view["featureFlags"].(map[string]any)
	if !ok || flags["run_attestation"] != true {
		t.Fatalf("admin view must report the served value: %v", view["featureFlags"])
	}
	if flags["learn"] != true || view["homeHeroPageSlug"] != "help" {
		t.Fatalf("overlay clobbered stored config: %v", view)
	}
	if storedFlags := stored["featureFlags"].(map[string]any); len(storedFlags) != 1 {
		t.Fatalf("overlay mutated the stored document: %v", storedFlags)
	}
	off := adminSiteConfigView(map[string]any{
		"featureFlags": map[string]any{"run_attestation": false},
	}, true)
	if off["featureFlags"].(map[string]any)["run_attestation"] != false {
		t.Fatalf("admin kill switch must survive the overlay: %v", off["featureFlags"])
	}
}

func TestDeepMergeConfigPreservesSiblingFeatureFlags(t *testing.T) {
	dst := map[string]any{
		"featureFlags": map[string]any{
			"learn":  true,
			"plans":  true,
			"mobile": true,
		},
		"maintenance": map[string]any{
			"enabled": false,
			"message": "",
		},
	}
	deepMergeConfig(dst, map[string]any{
		"featureFlags": map[string]any{"plans": false},
		"maintenance":  map[string]any{"enabled": true, "message": "Hold"},
	})

	flags := dst["featureFlags"].(map[string]any)
	if flags["learn"] != true || flags["mobile"] != true || flags["plans"] != false {
		t.Fatalf("featureFlags merge clobbered siblings: %v", flags)
	}
	maint := dst["maintenance"].(map[string]any)
	if maint["enabled"] != true || maint["message"] != "Hold" {
		t.Fatalf("maintenance merge failed: %v", maint)
	}
}

func TestDefaultSiteConfigHasNoLegacyJobsOrRawFlags(t *testing.T) {
	cfg := defaultSiteConfig()
	if _, ok := cfg["featureFlags"]; ok {
		t.Fatal("release flags must come from the typed feature flag service")
	}
	if got := cfg["hubDefaultTab"]; got != "learn" {
		t.Fatalf("hubDefaultTab=%v, want learn", got)
	}
}

func TestValidateSiteConfigPatch(t *testing.T) {
	valid := map[string]any{
		"homeHeroPageSlug": "help",
		"maintenance": map[string]any{
			"enabled": true,
			"message": "Deploying",
		},
		"legalTerms": map[string]any{
			"version":     "2026-11",
			"url":         "https://linearbits.com/terms",
			"effectiveAt": "2026-11-01T00:00:00Z",
		},
		"announcement": map[string]any{
			"enabled":     true,
			"id":          "launch",
			"message":     "Pro launches Monday",
			"href":        "/pricing",
			"tone":        "warning",
			"dismissible": true,
		},
	}
	if err := validateSiteConfigPatch(valid); err != nil {
		t.Fatalf("valid patch rejected: %v", err)
	}
	// The optional fields really are optional: version alone, and an empty
	// announcement object, both pass.
	if err := validateSiteConfigPatch(map[string]any{
		"legalTerms": map[string]any{"version": "v1"}, "announcement": map[string]any{},
	}); err != nil {
		t.Fatalf("minimal patch rejected: %v", err)
	}

	tests := []map[string]any{
		{"featureFlags": map[string]any{"learn": false}},
		{"learningReminders": map[string]any{"available": true}},
		{"learningReminders": map[string]any{"available": false}},
		{"unknown": true},
		{"homeHeroPageSlug": true},
		{"hubDefaultTab": "jobs"},
		{"maintenance": true},
		{"maintenance": map[string]any{"enabled": "yes"}},
		{"maintenance": map[string]any{"message": true}},
		{"maintenance": map[string]any{"unknown": true}},
		{"legalTerms": true},
		{"legalTerms": map[string]any{}},
		{"legalTerms": map[string]any{"version": ""}},
		{"legalTerms": map[string]any{"version": strings.Repeat("v", 41)}},
		{"legalTerms": map[string]any{"version": "v1", "url": "javascript:alert(1)"}},
		{"legalTerms": map[string]any{"version": "v1", "url": "http://insecure.example"}},
		{"legalTerms": map[string]any{"version": "v1", "url": "//evil.example/x"}},
		{"legalTerms": map[string]any{"version": "v1", "url": `/\evil.example`}},
		{"legalTerms": map[string]any{"version": "v1", "effectiveAt": "tomorrow"}},
		{"legalTerms": map[string]any{"version": "v1", "unknown": true}},
		{"announcement": "yes"},
		{"announcement": map[string]any{"enabled": "yes"}},
		{"announcement": map[string]any{"id": strings.Repeat("i", 65)}},
		{"announcement": map[string]any{"message": strings.Repeat("m", 501)}},
		{"announcement": map[string]any{"href": "//evil.example/x"}},
		{"announcement": map[string]any{"href": `/\evil.example`}},
		{"announcement": map[string]any{"href": `/\\evil.example/x`}},
		{"announcement": map[string]any{"href": "http://insecure.example"}},
		{"announcement": map[string]any{"tone": "loud"}},
		{"announcement": map[string]any{"dismissible": 1}},
		{"announcement": map[string]any{"unknown": true}},
		{"proFeatures": map[string]any{"dojoPro": true}},
		{"freeSolutionLanguages": "go"},
		{"freeSolutionLanguages": []any{123}},
	}
	for i, patch := range tests {
		if err := validateSiteConfigPatch(patch); err == nil {
			t.Fatalf("invalid patch %d accepted: %#v", i, patch)
		}
	}
}

func TestMergeSiteConfigMarksRejectedPatchesAsInputErrors(t *testing.T) {
	h := &Handler{}
	for _, patch := range []string{`[]`, `null`, `{"notAField": true}`} {
		_, err := h.mergeSiteConfig(context.Background(), nil, audit.RequestMeta{}, json.RawMessage(patch), "")
		var inputErr siteConfigInputError
		if !errors.As(err, &inputErr) {
			t.Fatalf("patch %s: err=%v, want a siteConfigInputError", patch, err)
		}
	}
}

// The admin config read follows the module rule (reads at view, writes at
// manage): a view grant opened Site Config and then 403'd on its only read.
func TestAdminSiteConfigReadAllowsViewGrant(t *testing.T) {
	viewer := &identitykit.Profile{ID: "v", AdminRole: "admin", AdminModules: map[string]string{identitykit.ModuleConfig: identitykit.GrantView}}
	if !canViewSiteConfig(viewer) {
		t.Fatal("a Config view grant must read the admin site config")
	}
	if viewer.CanManageSiteConfig() {
		t.Fatal("a Config view grant must not write the site config")
	}
	if canViewSiteConfig(&identitykit.Profile{ID: "l"}) {
		t.Fatal("a learner must not read the admin site config")
	}
}

func TestSanitizePublicSiteConfigBrandAndPrivateLimits(t *testing.T) {
	cfg := map[string]any{
		"brand": map[string]any{
			"contactEmail": "help@acme.example",
			"authorName":   "Ada Lovelace",
			"internalNote": "do-not-leak",
		},
		"limits": map[string]any{
			"gamesMatchSubmitsPerHour": float64(120),
		},
	}
	public := sanitizePublicSiteConfig(cfg)
	if _, leaked := public["limits"]; leaked {
		t.Fatalf("public config leaked operational limits: %#v", public["limits"])
	}
	brand, ok := public["brand"].(map[string]string)
	if !ok || brand["contactEmail"] != "help@acme.example" || brand["authorName"] != "Ada Lovelace" {
		t.Fatalf("brand not projected cleanly: %#v", public["brand"])
	}
	if err := validateSiteConfigPatch(map[string]any{
		"brand":  map[string]any{"contactEmail": "ops@acme.example"},
		"limits": map[string]any{"gamesMatchResultsPerDay": float64(250)},
	}); err != nil {
		t.Fatalf("valid brand/limits patch rejected: %v", err)
	}
	h := &Handler{}
	resp := h.adminSiteConfigResponse(context.Background(), cfg)
	if _, ok := resp["limitDefs"]; !ok {
		t.Fatal("adminSiteConfigResponse missing limitDefs")
	}
	patch, expected, err := splitSiteConfigSave(json.RawMessage(`{"expectedVersion":"v1","limitDefs":[],"limits":{"gamesMatchSubmitsPerHour":90}}`))
	if err != nil || expected != "v1" || strings.Contains(string(patch), "limitDefs") {
		t.Fatalf("splitSiteConfigSave failed to strip limitDefs: patch=%s expected=%q err=%v", patch, expected, err)
	}
}
