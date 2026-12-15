package learning

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"sort"
	"strings"
	"sync"
	"testing"
)

func TestRecallDojoCatalogCanonicalPayload(t *testing.T) {
	catalog, err := decodeRecallDojoCatalog(recallDojoJSON)
	if err != nil {
		t.Fatalf("canonical export must decode: %v", err)
	}
	if len(catalog) == 0 || len(catalog) != len(RecallDojoPluginIDs()) {
		t.Fatal("catalog identity index must preserve every exported definition")
	}
	ids := RecallDojoPluginIDs()
	if !sort.StringsAreSorted(ids) {
		t.Fatal("catalog index must be deterministic")
	}
	definition, ok := LookupRecallDojo("binary-search")
	if !ok || definition.Descriptor.GameID != "problem:binary-search" || definition.Descriptor.TimeComplexity != "O(log n)" {
		t.Fatalf("canonical binary search identity was lost: %+v", definition)
	}
	if len(definition.ContentVersion) != 64 || len(definition.Levels) != 5 {
		t.Fatal("definition must retain its digest and five authored stages")
	}
	for _, level := range definition.Levels {
		found := false
		for _, option := range level.Options {
			found = found || option.ID == level.AnswerID
		}
		if !found || level.Explanation == "" {
			t.Fatalf("canonical answer or explanation missing: %s", level.ID)
		}
	}
	if unknown, found := LookupRecallDojo("unknown-native-dojo"); found || unknown != nil {
		t.Fatal("unknown plugin must fail closed")
	}
}

func TestRecallDojoLookupDoesNotShareMutableAnswers(t *testing.T) {
	first, ok := LookupRecallDojo(" binary-search ")
	if !ok {
		t.Fatal("known definition missing")
	}
	want := first.Levels[0].Options[0].Label
	first.Levels[0].Options[0].Label = "changed by caller"
	first.Levels[0].AnswerID = ""
	first.Descriptor.Tags[0] = "changed tag"
	second, _ := LookupRecallDojo("BINARY-SEARCH")
	if second.Levels[0].Options[0].Label != want || second.Levels[0].AnswerID == "" || second.Descriptor.Tags[0] == "changed tag" {
		t.Fatal("response redaction or caller mutation must not modify the grading catalog")
	}
	ids := RecallDojoPluginIDs()
	ids[0] = "changed index"
	if RecallDojoPluginIDs()[0] == "changed index" {
		t.Fatal("identity index must not share mutable storage")
	}
}

func recallCatalogTestRow(t *testing.T, definition RecallDojoDefinition) recallDojoExportRow {
	t.Helper()
	raw, err := json.Marshal(struct {
		Descriptor RecallDojoDescriptor `json:"descriptor"`
		Levels     []RecallDojoLevel    `json:"levels"`
	}{definition.Descriptor, definition.Levels})
	if err != nil {
		t.Fatal(err)
	}
	digest, err := compactRecallDojoDigest(raw)
	if err != nil {
		t.Fatal(err)
	}
	return recallDojoExportRow{ContentVersion: digest, Definition: raw}
}

func recallCatalogTestDocument(t *testing.T, rows []recallDojoExportRow) recallDojoExport {
	t.Helper()
	raw, err := json.Marshal(rows)
	if err != nil {
		t.Fatal(err)
	}
	digest, err := compactRecallDojoDigest(raw)
	if err != nil {
		t.Fatal(err)
	}
	return recallDojoExport{SchemaVersion: 1, SourceDigest: digest, DefinitionCount: len(rows), Definitions: raw}
}

func TestRecallDojoCatalogRejectsInvalidGradingDefinitions(t *testing.T) {
	cases := map[string]func(*RecallDojoDefinition){
		"wrong game identity": func(definition *RecallDojoDefinition) { definition.Descriptor.GameID = "problem:another" },
		"wrong stage order": func(definition *RecallDojoDefinition) {
			definition.Levels[0], definition.Levels[1] = definition.Levels[1], definition.Levels[0]
		},
		"missing stage": func(definition *RecallDojoDefinition) { definition.Levels = definition.Levels[:4] },
		"duplicate options": func(definition *RecallDojoDefinition) {
			definition.Levels[0].Options[1] = definition.Levels[0].Options[0]
		},
		"unlisted answer":     func(definition *RecallDojoDefinition) { definition.Levels[0].AnswerID = "not-an-option" },
		"missing explanation": func(definition *RecallDojoDefinition) { definition.Levels[0].Explanation = "" },
	}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			definition, _ := LookupRecallDojo("binary-search")
			mutate(definition)
			document := recallCatalogTestDocument(t, []recallDojoExportRow{recallCatalogTestRow(t, *definition)})
			raw, _ := json.Marshal(document)
			if _, err := decodeRecallDojoCatalog(raw); err == nil {
				t.Fatal("invalid authored grading payload must fail closed")
			}
		})
	}
}

func TestRecallDojoCatalogRejectsDigestAndIdentityDrift(t *testing.T) {
	definition, _ := LookupRecallDojo("binary-search")
	row := recallCatalogTestRow(t, *definition)
	cases := map[string]func() recallDojoExport{
		"schema": func() recallDojoExport {
			document := recallCatalogTestDocument(t, []recallDojoExportRow{row})
			document.SchemaVersion = 2
			return document
		},
		"count": func() recallDojoExport {
			document := recallCatalogTestDocument(t, []recallDojoExportRow{row})
			document.DefinitionCount++
			return document
		},
		"source digest": func() recallDojoExport {
			document := recallCatalogTestDocument(t, []recallDojoExportRow{row})
			document.SourceDigest = strings.Repeat("0", 64)
			return document
		},
		"content version": func() recallDojoExport {
			changed := row
			changed.ContentVersion = strings.Repeat("0", 64)
			return recallCatalogTestDocument(t, []recallDojoExportRow{changed})
		},
		"duplicate plugin": func() recallDojoExport { return recallCatalogTestDocument(t, []recallDojoExportRow{row, row}) },
	}
	for name, build := range cases {
		t.Run(name, func(t *testing.T) {
			raw, _ := json.Marshal(build())
			if _, err := decodeRecallDojoCatalog(raw); err == nil {
				t.Fatal("stale or ambiguous catalog must fail closed")
			}
		})
	}
}

// resetRecallDojoCatalogForTest points the lazy catalog at raw and clears what a
// previous load left behind. The returned func restores the shipped catalog.
func resetRecallDojoCatalogForTest(raw []byte) (restore func()) {
	saved := recallDojoJSON
	recallDojoJSON = raw
	recallDojoCatalogOnce = sync.Once{}
	recallDojoCatalog = nil
	recallDojoPluginIDs = nil
	recallDojoCatalogErr = nil
	return func() {
		recallDojoJSON = saved
		recallDojoCatalogOnce = sync.Once{}
		recallDojoCatalog = nil
		recallDojoPluginIDs = nil
		recallDojoCatalogErr = nil
	}
}

func captureLogs(t *testing.T) *bytes.Buffer {
	t.Helper()
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })
	return &logs
}

// A catalog that fails to decode used to leave Recall Dojo empty without a word:
// every route answered "recall dojo not found", indistinguishable from "no dojo
// for this problem", and nothing reached the logs. It is still a feature
// outage, not a boot failure (Recall Dojo has its own kill switch), but it has
// to be loud and findable at startup.
func TestCorruptEmbeddedRecallDojoCatalogIsReportedNotSilent(t *testing.T) {
	logs := captureLogs(t)
	truncated := append([]byte(nil), recallDojoJSON[:len(recallDojoJSON)/2]...)
	t.Cleanup(resetRecallDojoCatalogForTest(truncated))

	err := ValidateRecallDojoCatalog()
	if err == nil {
		t.Fatal("a truncated embedded catalog validated")
	}
	if _, found := LookupRecallDojo("binary-search"); found || len(RecallDojoPluginIDs()) != 0 {
		t.Fatal("a catalog that did not validate must expose no definitions")
	}
	out := logs.String()
	if !strings.Contains(out, "level=ERROR") || !strings.Contains(out, "Recall Dojo") || !strings.Contains(out, err.Error()) {
		t.Fatalf("the decode failure was not logged as an error with its cause: %q", out)
	}
	if n := strings.Count(out, "level=ERROR"); n != 1 {
		t.Fatalf("decode failure logged %d times, want once (lookups must not repeat it): %q", n, out)
	}
	if again := ValidateRecallDojoCatalog(); again == nil || again.Error() != err.Error() {
		t.Fatalf("validation result changed on a second call: %v", again)
	}
}

func TestShippedRecallDojoCatalogValidatesWithoutLogging(t *testing.T) {
	logs := captureLogs(t)
	t.Cleanup(resetRecallDojoCatalogForTest(recallDojoJSON))
	if err := ValidateRecallDojoCatalog(); err != nil {
		t.Fatalf("shipped catalog: %v", err)
	}
	if logs.Len() != 0 {
		t.Fatalf("a valid catalog logged: %q", logs.String())
	}
	if len(RecallDojoPluginIDs()) == 0 {
		t.Fatal("validated catalog is empty")
	}
}
