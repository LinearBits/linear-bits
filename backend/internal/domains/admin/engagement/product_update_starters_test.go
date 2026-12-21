package engagement

import "testing"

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
	got, ok := validProductUpdateStarter("my-starter_1", productUpdateStarterInput{
		Label:        "  Launch note ",
		Badge:        " Release ",
		Subject:      " What shipped ",
		BodyTemplate: "Hello world, read {{APP_URL}}/learn",
		SortOrder:    &order,
	})
	if !ok {
		t.Fatal("expected valid starter")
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
		if _, ok := validProductUpdateStarter(tc.id, tc.in); ok {
			t.Fatalf("accepted invalid starter id=%q in=%+v", tc.id, tc.in)
		}
	}
}
