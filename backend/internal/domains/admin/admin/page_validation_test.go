package admin

import (
	"encoding/json"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestValidatePageContent(t *testing.T) {
	t.Parallel()
	valid := json.RawMessage(`{
		"version": 1,
		"root": [{
			"id": "container-1",
			"pluginId": "container",
			"data": {},
			"children": [{"id":"text-1","pluginId":"text","data":{"text":"Hello"}}]
		}]
	}`)
	if err := validatePageContent(valid); err != nil {
		t.Fatalf("valid nested document rejected: %v", err)
	}

	cases := []struct {
		name    string
		content string
		want    string
	}{
		{"not an object", `[]`, "JSON object"},
		{"missing version", `{"root":[]}`, "version is required"},
		{"wrong version", `{"version":2,"root":[]}`, "version must be 1"},
		{"null root", `{"version":1,"root":null}`, "root must be an array"},
		{"non-object block", `{"version":1,"root":[null]}`, "root[0] must be a JSON object"},
		{"missing id", `{"version":1,"root":[{"pluginId":"text","data":{}}]}`, "id is required"},
		{"empty plugin", `{"version":1,"root":[{"id":"a","pluginId":" ","data":{}}]}`, "pluginId must be a non-empty string"},
		{"unknown plugin", `{"version":1,"root":[{"id":"a","pluginId":"unknown","data":{}}]}`, "unsupported pluginId"},
		{"missing data", `{"version":1,"root":[{"id":"a","pluginId":"text"}]}`, "data is required"},
		{"non-object data", `{"version":1,"root":[{"id":"a","pluginId":"text","data":[]}]}`, "data must be a JSON object"},
		{"children on leaf plugin", `{"version":1,"root":[{"id":"a","pluginId":"text","data":{},"children":[]}]}`, "does not support children"},
		{"non-array children", `{"version":1,"root":[{"id":"a","pluginId":"container","data":{},"children":{}}]}`, "children must be an array"},
		{"duplicate nested id", `{"version":1,"root":[{"id":"a","pluginId":"container","data":{},"children":[{"id":"a","pluginId":"text","data":{}}]}]}`, "duplicate page block id"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := validatePageContent(json.RawMessage(tc.content))
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("validatePageContent() error = %v, want containing %q", err, tc.want)
			}
		})
	}
}

func TestValidatePageContentAcceptsSharedBlockPlugins(t *testing.T) {
	t.Parallel()
	for _, pluginID := range []string{
		"hero", "text", "cta", "featureGrid", "faq", "codeSnippet", "image", "container",
	} {
		t.Run(pluginID, func(t *testing.T) {
			content := json.RawMessage(`{"version":1,"root":[{"id":"block-1","pluginId":` +
				strconv.Quote(pluginID) + `,"data":{}}]}`)
			if err := validatePageContent(content); err != nil {
				t.Fatalf("supported plugin %q rejected: %v", pluginID, err)
			}
		})
	}
}

func TestValidatePageContentDepthLimit(t *testing.T) {
	t.Parallel()
	var node map[string]any
	for depth := maxPageBlockDepth + 1; depth > 0; depth-- {
		current := map[string]any{
			"id":       "block-" + strconv.Itoa(depth),
			"pluginId": "container",
			"data":     map[string]any{},
		}
		if node != nil {
			current["children"] = []any{node}
		}
		node = current
	}
	raw, err := json.Marshal(map[string]any{"version": 1, "root": []any{node}})
	if err != nil {
		t.Fatal(err)
	}
	if err := validatePageContent(raw); err == nil || !strings.Contains(err.Error(), "maximum block depth") {
		t.Fatalf("depth limit error = %v", err)
	}
}

func TestFullPageUpdateRequiresEveryMutableField(t *testing.T) {
	t.Parallel()
	slug := "handbook"
	title := "Handbook"
	summary := "Reference"
	content := json.RawMessage(`{"version":1,"root":[]}`)
	updatedAt := time.Date(2026, time.August, 7, 12, 0, 0, 123456000, time.UTC)

	complete := pageUpdateInput{
		Slug: &slug, Title: &title, Summary: &summary, Content: content, ExpectedUpdatedAt: &updatedAt,
	}
	got, err := complete.fullPageInput()
	if err != nil {
		t.Fatalf("complete update rejected: %v", err)
	}
	if got.Summary != summary {
		t.Fatalf("full update lost fields: %+v", got)
	}
	if !got.ExpectedUpdatedAt.Equal(updatedAt) {
		t.Fatalf("full update lost expected_updated_at: %+v", got)
	}

	missingExpectedUpdatedAt := complete
	missingExpectedUpdatedAt.ExpectedUpdatedAt = nil
	if _, err := missingExpectedUpdatedAt.fullPageInput(); err == nil || !strings.Contains(err.Error(), "expected_updated_at") {
		t.Fatalf("missing expected_updated_at error = %v", err)
	}

	missingSummary := complete
	missingSummary.Summary = nil
	if _, err := missingSummary.fullPageInput(); err == nil || !strings.Contains(err.Error(), "summary") {
		t.Fatalf("missing summary error = %v", err)
	}

	missingContent := complete
	missingContent.Content = nil
	if _, err := missingContent.fullPageInput(); err == nil || !strings.Contains(err.Error(), "content") {
		t.Fatalf("missing content error = %v", err)
	}
}

func TestPageRevisionRequiresExpectedUpdatedAt(t *testing.T) {
	t.Parallel()
	updatedAt := time.Date(2026, time.August, 7, 12, 0, 0, 123456000, time.UTC)
	got, err := (pageRevisionInput{ExpectedUpdatedAt: &updatedAt}).expectedUpdatedAt()
	if err != nil || !got.Equal(updatedAt) {
		t.Fatalf("expected revision = %v, %v", got, err)
	}
	if _, err := (pageRevisionInput{}).expectedUpdatedAt(); err == nil || !strings.Contains(err.Error(), "expected_updated_at") {
		t.Fatalf("missing expected_updated_at error = %v", err)
	}
}
