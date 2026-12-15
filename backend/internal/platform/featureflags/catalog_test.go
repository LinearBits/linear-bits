package featureflags

import "testing"

func TestCatalogIntegrityAndSafePreviewDefaults(t *testing.T) {
	seen := map[Key]bool{}
	for i, def := range Catalog() {
		if seen[def.Key] {
			t.Fatalf("duplicate key %q", def.Key)
		}
		seen[def.Key] = true
		if def.Label == "" || def.Description == "" || def.Enforcement == "" ||
			def.Lifecycle == "" || def.FailureMode == "" || def.App == "" || def.Group == "" {
			t.Fatalf("incomplete definition: %+v", def)
		}
		// Dependencies must precede their dependents: buildSnapshot resolves them
		// in slice order and a child ordered first would read a zero-valued parent.
		for _, dependency := range def.Dependencies {
			dependencySeen := false
			for _, earlier := range Catalog()[:i] {
				if earlier.Key == dependency {
					dependencySeen = true
					break
				}
			}
			if !dependencySeen {
				t.Fatalf("%q dependency %q is missing or ordered after it", def.Key, dependency)
			}
		}
	}
	for _, key := range []Key{Mobile, Tech, Experiments, RunAttestation} {
		def, ok := DefinitionFor(key)
		if !ok || def.DefaultEnabled {
			t.Errorf("preview/capability flag %q must default off: %+v", key, def)
		}
	}
	if def, ok := DefinitionFor(AICoach); !ok || !def.DefaultEnabled || def.Lifecycle != "ga" {
		t.Errorf("AI coach must ship on by default as a GA surface: %+v", def)
	}
	// /learn/pattern-verse is advertised in sitemap.xml, robots.txt and llms.txt.
	// A default-off or fail-closed value here serves a 404 to crawlers the moment
	// the override store hiccups — which is exactly the drift this catalog's
	// generator exists to prevent.
	if def, ok := DefinitionFor(PatternVerse); !ok || !def.DefaultEnabled || def.FailureMode != FailOpen {
		t.Errorf("publicly advertised flag %q must default on and fail open: %+v", PatternVerse, def)
	}
	for _, key := range []Key{Billing, Feedback} {
		if _, ok := DefinitionFor(key); !ok {
			t.Errorf("required operator flag %q missing", key)
		}
	}
}

func TestSnapshotDependenciesCapabilitiesAndUnknownIsolation(t *testing.T) {
	learnOff := false
	snapshot := buildSnapshot(map[Key]Override{
		Learn: {Key: Learn, Enabled: learnOff, Version: 1, Reason: "maintenance"},
		Key("unknown_secret"): {
			Key: Key("unknown_secret"), Enabled: true, Version: 1, Reason: "must not publish",
		},
	}, map[Key]bool{RunAttestation: true}, true)
	if snapshot.PublicFlags()["learn"] {
		t.Fatal("learn override did not apply")
	}
	for _, child := range []Key{Scenes, Certifications, Memorization, RunAttestation, AICoach} {
		state, _ := snapshot.State(child)
		if state.Effective || state.Source != "dependency:learn" {
			t.Errorf("child %q escaped parent: %+v", child, state)
		}
	}
	if _, leaked := snapshot.PublicFlags()["unknown_secret"]; leaked {
		t.Fatal("unknown persisted key leaked to public flags")
	}

	configured := buildSnapshot(nil, map[Key]bool{RunAttestation: true}, true)
	run, _ := configured.State(RunAttestation)
	if !run.Effective || run.Source != "capability" || !run.Available {
		t.Fatalf("configured derived flag=%+v", run)
	}
	kill := false
	configured = buildSnapshot(map[Key]Override{
		RunAttestation: {Key: RunAttestation, Enabled: kill, Version: 1, Reason: "rollback"},
	}, map[Key]bool{RunAttestation: true}, true)
	run, _ = configured.State(RunAttestation)
	if run.Effective || run.Source != "override" {
		t.Fatalf("derived kill switch did not stick: %+v", run)
	}
}

func TestColdStoreFailureUsesPerFlagFailureMode(t *testing.T) {
	snapshot := buildSnapshot(nil, map[Key]bool{RunAttestation: true}, false)
	for _, key := range []Key{RunAttestation, Billing, AICoach, Tech, Experiments} {
		state, _ := snapshot.State(key)
		if state.Effective || state.Source != "store_unavailable" {
			t.Errorf("fail-closed flag %q=%+v", key, state)
		}
	}
	// Read-mostly learner surfaces fail OPEN on purpose: their own endpoints
	// gate independently, and taking them down would strand an offline session
	// that never gets a config answer at all. Memory rooms and Scene Book stay
	// in chrome; an unread site config cannot hide those pills.
	for _, key := range []Key{Interview, Memorization, DebugTrace, Certifications, PatternVerse, MemoryRooms, Scenes} {
		state, _ := snapshot.State(key)
		if !state.Effective {
			t.Errorf("fail-open feature unexpectedly down: %q=%+v", key, state)
		}
	}
	mobile, _ := snapshot.State(Mobile)
	if mobile.Effective || mobile.Source == "store_unavailable" {
		t.Errorf("fail-open default-off flag should stay at its default, not failsafe: %+v", mobile)
	}
}

func TestETagChangesWithEffectiveState(t *testing.T) {
	a := buildSnapshot(nil, nil, true)
	off := false
	b := buildSnapshot(map[Key]Override{
		Interview: {Key: Interview, Enabled: off, Version: 1, Reason: "incident"},
	}, nil, true)
	if a.ETag == b.ETag {
		t.Fatal("effective flag update did not change ETag")
	}
}
