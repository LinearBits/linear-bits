package engagement

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

// The browser reads the same file in productUpdateParity.test.ts, so the text an
// owner previews and the text this package resolves and sends cannot drift.
type productUpdateRenderFixture struct {
	Resolve []struct {
		Name     string `json:"name"`
		Template string `json:"template"`
		AppURL   string `json:"appUrl"`
		Want     string `json:"want"`
	} `json:"resolve"`
	Emails []struct {
		Name        string `json:"name"`
		WantSubject string `json:"wantSubject"`
		Message     string `json:"message"`
		Unsubscribe string `json:"unsubscribe"`
		Sent        string `json:"sent"`
	} `json:"emails"`
}

func readProductUpdateRenderFixture(t *testing.T) productUpdateRenderFixture {
	t.Helper()
	raw, err := os.ReadFile("testdata/product_update_render.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture productUpdateRenderFixture
	if err := json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	if len(fixture.Resolve) == 0 || len(fixture.Emails) == 0 {
		t.Fatal("the shared fixture is empty")
	}
	return fixture
}

func TestStarterRenderingMatchesTheBrowserFixture(t *testing.T) {
	fixture := readProductUpdateRenderFixture(t)
	for _, tc := range fixture.Resolve {
		t.Run(tc.Name, func(t *testing.T) {
			if got := resolveStarterBody(tc.Template, tc.AppURL); got != tc.Want {
				t.Fatalf("resolveStarterBody = %q, want %q", got, tc.Want)
			}
		})
	}
	for _, tc := range fixture.Emails {
		t.Run(tc.Name, func(t *testing.T) {
			input := productUpdateInput{ID: "0b6f1f0e-6f0a-4a53-9a27-4a2b9d3c1e11", Subject: tc.WantSubject, Body: tc.Message}
			if fault := productUpdateFault(input); fault != "" {
				t.Fatalf("the previewed message would be refused: %s", fault)
			}
			got := productUpdateEmailBody(tc.Message, tc.Unsubscribe)
			if got != tc.Sent || !strings.HasPrefix(got, tc.Message) {
				t.Fatalf("productUpdateEmailBody = %q, want %q", got, tc.Sent)
			}
		})
	}
}

func TestTemplateBlankFindsWhatNobodyFilledIn(t *testing.T) {
	for text, want := range map[string]string{
		"New in LinearBits: {{feature}}": "{{feature}}",
		"Try it here:\n[[Link]]":         "[[Link]]",
		"{{#if change_three}}":           "{{#if change_three}}",
		"Use a[i][j] and {x} in Go.":     "",
		"Matrix [[1, 2]\n[3, 4]]":        "",
	} {
		if got := templateBlank.FindString(text); got != want {
			t.Errorf("templateBlank in %q = %q, want %q", text, got, want)
		}
	}
}

func TestBuiltInProductUpdateStarters(t *testing.T) {
	if len(builtInProductUpdateStarters) < 8 {
		t.Fatalf("got %d built-in starters, want at least 8", len(builtInProductUpdateStarters))
	}
	seen := map[string]bool{}
	for _, starter := range builtInProductUpdateStarters {
		if seen[starter.ID] {
			t.Fatalf("duplicate starter id %q", starter.ID)
		}
		seen[starter.ID] = true
		order := starter.SortOrder
		in := productUpdateStarterInput{
			Label: starter.Label, Badge: starter.Badge, Subject: starter.Subject,
			BodyTemplate: starter.BodyTemplate, SortOrder: &order,
		}
		got, fault := validProductUpdateStarter(starter.ID, in)
		if fault != "" {
			t.Fatalf("starter %q could not be saved as it is: %s", starter.ID, fault)
		}
		if got.Label != in.Label || got.Badge != in.Badge || got.Subject != in.Subject || got.BodyTemplate != in.BodyTemplate {
			t.Fatalf("starter %q has space around a field", starter.ID)
		}
	}
}

func TestProductUpdateLibraryLeavesOutStoredStarters(t *testing.T) {
	first := builtInProductUpdateStarters[0]
	library := productUpdateLibrary([]productUpdateStarter{{ID: first.ID}}, "https://academy.example.com")
	if len(library) != len(builtInProductUpdateStarters)-1 {
		t.Fatalf("got %d library starters, want %d", len(library), len(builtInProductUpdateStarters)-1)
	}
	for _, starter := range library {
		if starter.ID == first.ID {
			t.Fatalf("stored starter %q is still in the library", first.ID)
		}
	}
	all := productUpdateLibrary(nil, "https://academy.example.com")
	if want := "https://academy.example.com/learn"; !strings.Contains(all[0].Body, want) {
		t.Fatalf("body of %q does not hold %q: %q", all[0].ID, want, all[0].Body)
	}
	if !strings.Contains(builtInProductUpdateStarters[0].BodyTemplate, starterAppURLToken) || builtInProductUpdateStarters[0].Body != "" {
		t.Fatal("building the library changed the shared list")
	}
}

func TestResolveStarterBody(t *testing.T) {
	tpl := "Open:\n{{APP_URL}}/learn/plans\nAgain: {{APP_URL}}/jobs"
	got := resolveStarterBody(tpl, "https://academy.example.com")
	want := "Open:\nhttps://academy.example.com/learn/plans\nAgain: https://academy.example.com/jobs"
	if got != want {
		t.Fatalf("resolveStarterBody = %q, want %q", got, want)
	}
	if unchanged := resolveStarterBody(tpl, ""); unchanged != tpl {
		t.Fatalf("empty appURL should keep template, got %q", unchanged)
	}
}

func TestValidProductUpdateStarter(t *testing.T) {
	order := 15
	got, fault := validProductUpdateStarter("my-starter_1", productUpdateStarterInput{
		Label:        "  Launch note ",
		Badge:        " Release ",
		Subject:      " What shipped ",
		BodyTemplate: "Hello world, read {{APP_URL}}/learn",
		SortOrder:    &order,
	})
	if fault != "" {
		t.Fatalf("valid starter refused: %s", fault)
	}
	if got.Label != "Launch note" || got.Badge != "Release" || got.Subject != "What shipped" {
		t.Fatalf("fields were not trimmed: %+v", got)
	}
	badOrder := -1
	for _, tc := range []struct {
		id string
		in productUpdateStarterInput
	}{
		{"Bad ID", productUpdateStarterInput{Label: "a", Badge: "b", Subject: "c", BodyTemplate: "ten chars plus"}},
		{"ok-id", productUpdateStarterInput{Label: "", Badge: "b", Subject: "c", BodyTemplate: "ten chars plus"}},
		{"ok-id", productUpdateStarterInput{Label: "a", Badge: "b", Subject: "line\nbreak", BodyTemplate: "ten chars plus"}},
		{"ok-id", productUpdateStarterInput{Label: "a", Badge: "b", Subject: "c", BodyTemplate: "short"}},
		{"ok-id", productUpdateStarterInput{Label: "a", Badge: "b", Subject: "c", BodyTemplate: "ten chars plus", SortOrder: &badOrder}},
	} {
		if _, fault := validProductUpdateStarter(tc.id, tc.in); fault == "" {
			t.Fatalf("accepted invalid starter id=%q in=%+v", tc.id, tc.in)
		}
	}
}

func TestProductUpdateLimitsCountCharacters(t *testing.T) {
	arabic := strings.Repeat("م", 5000)
	in := productUpdateInput{ID: "11111111-1111-4111-8111-111111111111", Subject: strings.Repeat("م", 200), Body: arabic}
	if fault := productUpdateFault(in); fault != "" {
		t.Fatalf("a 5000-character Arabic update was refused: %s", fault)
	}
	in.Body = "short"
	if fault := productUpdateFault(in); !strings.Contains(fault, "body") {
		t.Fatalf("fault = %q, want it to name the body", fault)
	}
}
