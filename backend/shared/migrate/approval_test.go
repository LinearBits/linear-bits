package migrate

import (
	"errors"
	"strings"
	"testing"
)

func TestMigrationApprovalCheck(t *testing.T) {
	embedded := []string{
		"260_worker_scan_indexes",
		"261_feature_flag_reset_tombstones",
		"262_items_topic_course_fk",
		"263_problem_visual_cue_defaults",
		"264_memory_room_asset_inventory",
	}
	cases := []struct {
		name     string
		approval Approval
		pending  []string
		refused  string // first migration named in the refusal; "" = applies
	}{
		{name: "non-production applies without approval",
			approval: Approval{}, pending: embedded[3:]},
		{name: "non-production ignores a stale approval",
			approval: Approval{Through: "001"}, pending: embedded[3:]},
		{name: "nothing pending needs no approval",
			approval: Approval{Required: true}},
		{name: "nothing pending ignores an unknown approval",
			approval: Approval{Required: true, Through: "999_typo"}},
		{name: "pending without approval refuses",
			approval: Approval{Required: true}, pending: embedded[3:],
			refused: "263_problem_visual_cue_defaults"},
		{name: "blank approval refuses",
			approval: Approval{Required: true, Through: "  "}, pending: embedded[4:],
			refused: "264_memory_room_asset_inventory"},
		{name: "number covers every pending migration",
			approval: Approval{Required: true, Through: "264"}, pending: embedded[3:]},
		{name: "number tolerates surrounding space",
			approval: Approval{Required: true, Through: " 264\n"}, pending: embedded[3:]},
		{name: "number beyond the release still applies",
			approval: Approval{Required: true, Through: "300"}, pending: embedded[3:]},
		{name: "number below a pending migration refuses only the excess",
			approval: Approval{Required: true, Through: "263"}, pending: embedded[3:],
			refused: "264_memory_room_asset_inventory"},
		{name: "stale number refuses everything pending",
			approval: Approval{Required: true, Through: "262"}, pending: embedded[3:],
			refused: "263_problem_visual_cue_defaults"},
		{name: "name covers every pending migration",
			approval: Approval{Required: true, Through: "264_memory_room_asset_inventory"},
			pending:  embedded[3:]},
		{name: "file name is accepted",
			approval: Approval{Required: true, Through: "migrations/264_memory_room_asset_inventory.sql"},
			pending:  embedded[3:]},
		{name: "name below a pending migration refuses",
			approval: Approval{Required: true, Through: "263_problem_visual_cue_defaults"},
			pending:  embedded[3:], refused: "264_memory_room_asset_inventory"},
		{name: "a name this release does not carry approves nothing",
			approval: Approval{Required: true, Through: "999_typo"}, pending: embedded[3:],
			refused: "263_problem_visual_cue_defaults"},
		{name: "a non-numeric value approves nothing",
			approval: Approval{Required: true, Through: "true"}, pending: embedded[4:],
			refused: "264_memory_room_asset_inventory"},
		{name: "an out-of-order pending migration below the approval applies",
			approval: Approval{Required: true, Through: "264"},
			pending:  []string{"261_feature_flag_reset_tombstones", "264_memory_room_asset_inventory"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := tc.approval.check(tc.pending, embedded)
			if tc.refused == "" {
				if err != nil {
					t.Fatalf("check refused: %v", err)
				}
				return
			}
			if !errors.Is(err, ErrNotApproved) {
				t.Fatalf("check error = %v, want ErrNotApproved", err)
			}
			if !strings.Contains(err.Error(), "from "+tc.refused+" through ") {
				t.Fatalf("refusal does not start at %s: %v", tc.refused, err)
			}
			last := tc.pending[len(tc.pending)-1]
			if !strings.Contains(err.Error(), ApprovedThroughEnv+"="+last) {
				t.Fatalf("refusal does not name the value to approve (%s): %v", last, err)
			}
			if !strings.Contains(err.Error(), "docs/DATABASE.md") {
				t.Fatalf("refusal does not point at the restore-point procedure: %v", err)
			}
		})
	}
}

func TestMigrationApprovalIsRequiredOnlyInProduction(t *testing.T) {
	names := []string{"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_NAME", "RAILWAY_ENVIRONMENT_ID", "SINGLE_UNIT"}
	cases := []struct {
		name string
		env  map[string]string
		want bool
	}{
		{name: "local", env: nil, want: false},
		{name: "explicit development", env: map[string]string{"APP_ENV": "development"}, want: false},
		// RAILWAY_ENVIRONMENT_ID is set on every Railway environment, so it must
		// not turn the development service into an approval-gated one.
		{name: "railway development", env: map[string]string{
			"RAILWAY_ENVIRONMENT_ID": "env-id", "RAILWAY_ENVIRONMENT_NAME": "development",
		}, want: false},
		{name: "railway production", env: map[string]string{
			"RAILWAY_ENVIRONMENT_ID": "env-id", "RAILWAY_ENVIRONMENT_NAME": "production",
		}, want: true},
		{name: "app env production", env: map[string]string{"APP_ENV": "Production"}, want: true},
		{name: "environment prod", env: map[string]string{"ENVIRONMENT": "prod"}, want: true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			for _, name := range names {
				t.Setenv(name, tc.env[name])
			}
			t.Setenv(ApprovedThroughEnv, " 264 ")
			approval := ApprovalFromEnv()
			if approval.Required != tc.want {
				t.Fatalf("Required = %v, want %v", approval.Required, tc.want)
			}
			if approval.Through != " 264 " {
				t.Fatalf("Through = %q", approval.Through)
			}
		})
	}
}

func TestMigrationApprovalSingleUnitSelfHosted(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("SINGLE_UNIT", "true")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv(ApprovedThroughEnv, "")
	if ApprovalFromEnv().Required {
		t.Fatal("self-hosted single-unit production without Railway must not require MIGRATIONS_APPROVED_THROUGH")
	}

	t.Setenv("RAILWAY_ENVIRONMENT_ID", "railway-prod-env")
	if !ApprovalFromEnv().Required {
		t.Fatal("Railway-hosted production must still require MIGRATIONS_APPROVED_THROUGH")
	}
}

func TestMigrationApprovalUsesApplyOrder(t *testing.T) {
	legacy := "470_dojo_level_progress"
	timestamped := "20261121183000_extension_catalog"
	versions := []string{legacy, timestamped}

	throughTimestamp := Approval{Required: true, Through: timestamped}
	if err := throughTimestamp.check(versions, versions); err != nil {
		t.Errorf("latest named approval should cover both migrations: %v", err)
	}

	throughLegacy := Approval{Required: true, Through: legacy}
	err := throughLegacy.check(versions, versions)
	if !errors.Is(err, ErrNotApproved) || !strings.Contains(err.Error(), "from "+timestamped+" through ") {
		t.Errorf("legacy named approval should refuse only the timestamped migration: %v", err)
	}
}

func TestMigrationApprovalScopesModularApprovals(t *testing.T) {
	versions := []string{
		"identity/001_identity_schema",
		"platform/001_platform_schema",
		"platform/002_platform_defaults",
		"erp/001_erp_schema",
		"billing/002_billing_defaults",
	}
	pending := []string{
		"platform/002_platform_defaults",
		"erp/001_erp_schema",
		"billing/002_billing_defaults",
	}

	// Approving platform/002 must NOT approve erp/001 or billing/002.
	err := (Approval{Required: true, Through: "platform/002"}).check(pending, versions)
	if !errors.Is(err, ErrNotApproved) {
		t.Fatalf("platform/002 unexpectedly approved other modules: %v", err)
	}
	if !strings.Contains(err.Error(), "erp/001_erp_schema") {
		t.Fatalf("expected refusal to name erp/001_erp_schema, got: %v", err)
	}

	// Flat numeric approval must NOT cross multiple pending modules.
	err = (Approval{Required: true, Through: "002"}).check(pending, versions)
	if !errors.Is(err, ErrNotApproved) {
		t.Fatalf("flat numeric 002 unexpectedly approved multiple modules: %v", err)
	}

	// Explicit per-module comma-separated approvals succeed.
	if err := (Approval{Required: true, Through: "platform/002,erp/001,billing/002_billing_defaults"}).check(pending, versions); err != nil {
		t.Fatalf("explicit per-module approvals should succeed: %v", err)
	}

	// Refusal for multi-module pending migrations suggests a comma-separated
	// per-module value that passes check() when copied verbatim.
	err = (Approval{Required: true}).check(pending, versions)
	if !errors.Is(err, ErrNotApproved) {
		t.Fatalf("expected ErrNotApproved, got %v", err)
	}
	const wantSuggested = "platform/002_platform_defaults,erp/001_erp_schema,billing/002_billing_defaults"
	if !strings.Contains(err.Error(), ApprovedThroughEnv+"="+wantSuggested) {
		t.Fatalf("expected refusal to suggest %s=%s, got: %v", ApprovedThroughEnv, wantSuggested, err)
	}
	if err := (Approval{Required: true, Through: wantSuggested}).check(pending, versions); err != nil {
		t.Fatalf("suggested approval %q did not pass check(): %v", wantSuggested, err)
	}
}
