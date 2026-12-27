package engagement

import (
	"strings"
	"testing"
)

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
