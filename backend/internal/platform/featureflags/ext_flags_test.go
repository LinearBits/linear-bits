package featureflags

import (
	"context"
	"strings"
	"testing"
)

func TestExtensionFlagRegistrationAndEvaluation(t *testing.T) {
	extFlags.mu.Lock()
	saved := extFlags.defs
	extFlags.defs = map[Key]Definition{}
	extFlags.mu.Unlock()
	t.Cleanup(func() {
		extFlags.mu.Lock()
		extFlags.defs = saved
		extFlags.mu.Unlock()
	})

	if err := RegisterExtensionFlag(Definition{Key: "bad_prefix"}); err == nil {
		t.Fatal("expected non-ext_ prefix to be rejected")
	}
	if err := RegisterExtensionFlag(Definition{
		Key:            "ext_demo_pack_enabled",
		Label:          "Demo Pack",
		Description:    "Enable Demo Pack.",
		DefaultEnabled: false,
	}); err != nil {
		t.Fatalf("RegisterExtensionFlag failed: %v", err)
	}

	svc := &Service{
		capabilities: map[Key]bool{},
		read: func(context.Context) (map[Key]Override, error) {
			return map[Key]Override{
				"ext_demo_pack_enabled": {
					Key:     "ext_demo_pack_enabled",
					Enabled: true,
					Version: 1,
					Reason:  "enable demo",
				},
			}, nil
		},
	}

	if !svc.FeatureEnabled(context.Background(), "ext_demo_pack_enabled") {
		t.Fatal("expected overridden ext_demo_pack_enabled to evaluate true")
	}
	snap := svc.Snapshot(context.Background())
	if len(snap.Flags) != len(definitions) {
		t.Fatalf("core Snapshot.Flags count drifted: got %d, want %d", len(snap.Flags), len(definitions))
	}
	if extList := snap.ExtensionFlags(); len(extList) != 1 || !extList[0].Effective {
		t.Fatalf("unexpected ExtensionFlags: %+v", extList)
	}
	if !snap.PublicFlagsWithExtensions()["ext_demo_pack_enabled"] {
		t.Fatal("expected PublicFlagsWithExtensions to include ext_demo_pack_enabled")
	}
}

// An extension flag's Dependencies must close it exactly as a core flag's do,
// whichever order the extension flags registered in: a pack that builds on a
// switched-off module goes dark on the server, not only in the browser.
func TestExtensionFlagDependenciesCloseTheFlag(t *testing.T) {
	extFlags.mu.Lock()
	saved := extFlags.defs
	extFlags.defs = map[Key]Definition{}
	extFlags.mu.Unlock()
	t.Cleanup(func() {
		extFlags.mu.Lock()
		extFlags.defs = saved
		extFlags.mu.Unlock()
	})
	for _, def := range []Definition{
		// "a_" sorts first, so it is evaluated before the flag it depends on.
		{Key: "ext_a_reports_enabled", DefaultEnabled: true, Dependencies: []Key{"ext_z_invoices_enabled"}},
		{Key: "ext_z_invoices_enabled", DefaultEnabled: true, Dependencies: []Key{Jobs}},
		{Key: "ext_loop_one_enabled", DefaultEnabled: true, Dependencies: []Key{"ext_loop_two_enabled"}},
		{Key: "ext_loop_two_enabled", DefaultEnabled: true, Dependencies: []Key{"ext_loop_one_enabled"}},
		{Key: "ext_ghost_enabled", DefaultEnabled: true, Dependencies: []Key{"ext_missing_enabled"}},
	} {
		MustRegisterExtensionFlag(def)
	}

	jobsOff := buildSnapshot(map[Key]Override{Jobs: {Key: Jobs, Enabled: false, Version: 1}}, nil, true)
	for key, want := range map[Key]string{
		"ext_z_invoices_enabled": "dependency:jobs",
		"ext_a_reports_enabled":  "dependency:ext_z_invoices_enabled",
		"ext_loop_one_enabled":   "dependency:ext_loop_two_enabled",
		"ext_ghost_enabled":      "dependency:ext_missing_enabled",
	} {
		state, _ := jobsOff.State(key)
		if state.Effective || state.Source != want {
			t.Errorf("%s = effective %v source %q, want off via %q", key, state.Effective, state.Source, want)
		}
	}
	if jobsOff.PublicFlagsWithExtensions()["ext_a_reports_enabled"] {
		t.Error("the published value must be the effective one")
	}

	jobsOn := buildSnapshot(map[Key]Override{Jobs: {Key: Jobs, Enabled: true, Version: 1}}, nil, true)
	for _, key := range []Key{"ext_z_invoices_enabled", "ext_a_reports_enabled"} {
		if state, _ := jobsOn.State(key); !state.Effective {
			t.Errorf("%s stayed off with jobs on: %+v", key, state)
		}
	}
	if got := len(jobsOn.ExtensionFlags()); got != 5 {
		t.Fatalf("ExtensionFlags lists %d flags, want 5 in key order", got)
	}
}

// Startup must name a dependency typo or cycle, the default-evaluation path
// must not recurse forever on a cycle, and a second registration of a key must
// match the first in full.
func TestExtensionFlagDependenciesAreValidatedAtStartup(t *testing.T) {
	extFlags.mu.Lock()
	saved := extFlags.defs
	extFlags.defs = map[Key]Definition{}
	extFlags.mu.Unlock()
	t.Cleanup(func() {
		extFlags.mu.Lock()
		extFlags.defs = saved
		extFlags.mu.Unlock()
	})
	MustRegisterExtensionFlag(Definition{Key: "ext_ok_enabled", DefaultEnabled: true, Dependencies: []Key{Jobs}})
	if err := ValidateExtensionFlags(); err != nil {
		t.Fatalf("valid flags: %v", err)
	}
	if err := RegisterExtensionFlag(Definition{Key: "ext_ok_enabled", DefaultEnabled: true}); err == nil {
		t.Fatal("re-registering with different Dependencies must be refused")
	}

	MustRegisterExtensionFlag(Definition{Key: "ext_typo_enabled", Dependencies: []Key{"jbos"}})
	if err := ValidateExtensionFlags(); err == nil || !strings.Contains(err.Error(), `depends on "jbos"`) {
		t.Fatalf("err = %v, want the unknown dependency named", err)
	}
	extFlags.mu.Lock()
	delete(extFlags.defs, "ext_typo_enabled")
	extFlags.mu.Unlock()

	MustRegisterExtensionFlag(Definition{Key: "ext_one_enabled", DefaultEnabled: true, Dependencies: []Key{"ext_two_enabled"}})
	MustRegisterExtensionFlag(Definition{Key: "ext_two_enabled", DefaultEnabled: true, Dependencies: []Key{"ext_one_enabled"}})
	if err := ValidateExtensionFlags(); err == nil || !strings.Contains(err.Error(), "cycle") {
		t.Fatalf("err = %v, want a cycle", err)
	}
	if Enabled(context.Background(), nil, "ext_one_enabled") {
		t.Fatal("a cyclic flag must read as off on the default path, without recursing forever")
	}
}
