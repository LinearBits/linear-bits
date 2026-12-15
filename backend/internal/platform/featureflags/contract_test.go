package featureflags

import (
	_ "embed"
	"encoding/json"
	"reflect"
	"strings"
	"testing"
	"time"
)

// catalog.json and catalog_generated.go are emitted together by
// web/scripts/build-feature-flags.mts. Embedding the JSON lets this
// repository prove the pair agrees without a linear-pad checkout, so a
// hand-edited catalog_generated.go fails here rather than in production.
//
//go:embed catalog.json
var contractJSON []byte

func TestGeneratedCatalogMatchesEmbeddedContract(t *testing.T) {
	var contract struct {
		Version int          `json:"version"`
		Flags   []Definition `json:"flags"`
	}
	if err := json.Unmarshal(contractJSON, &contract); err != nil {
		t.Fatalf("catalog.json is not readable: %v", err)
	}
	if contract.Version != 1 {
		t.Fatalf("unexpected contract version %d", contract.Version)
	}
	if len(contract.Flags) == 0 {
		t.Fatal("contract declares no flags")
	}
	if !reflect.DeepEqual(contract.Flags, definitions) {
		t.Fatalf(
			"catalog_generated.go has drifted from catalog.json — run `npm run build-feature-flags` in linear-learn.\ncontract=%+v\ngenerated=%+v",
			contract.Flags, definitions,
		)
	}
}

// The missing half of the drift that left memory_rooms with no kill switch:
// the client gated three routes on a key the server had never heard of, so it
// was absent from every /api/config/site payload and unsettable by an operator.
func TestPublicFlagsCoversEveryDefinition(t *testing.T) {
	public := buildSnapshot(nil, nil, true).PublicFlags()
	if len(public) != len(definitions) {
		t.Fatalf("public flags publish %d of %d definitions", len(public), len(definitions))
	}
	for _, def := range definitions {
		if _, ok := public[string(def.Key)]; !ok {
			t.Errorf("definition %q never reaches the public site config", def.Key)
		}
	}
}

// `omitempty` is a no-op on a struct, so a flag with no override row shipped
// `"updatedAt":"0001-01-01T00:00:00Z"` — a value every client truthiness check
// treats as a real timestamp. The console rendered "Changed 12/31/1" under every
// untouched flag because of it.
func TestSnapshotOmitsTheTimestampOfAFlagWithNoOverride(t *testing.T) {
	raw, err := json.Marshal(buildSnapshot(nil, nil, true).Flags)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	if strings.Contains(string(raw), "0001-01-01") {
		t.Fatalf("zero timestamp reached the wire: %s", raw)
	}

	when := time.Date(2026, 8, 21, 9, 0, 0, 0, time.UTC)
	set, err := json.Marshal(buildSnapshot(map[Key]Override{
		Scenes: {Key: Scenes, Enabled: false, Version: 3, Reason: "incident", UpdatedAt: when},
	}, nil, true).Flags)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	if !strings.Contains(string(set), "2026-08-21T09:00:00Z") {
		t.Fatalf("a real timestamp was dropped: %s", set)
	}
}
