package privacy

import (
	"context"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// A binary built without Jobs still has the jobs schema. These pin how
// the fallback reads each foreign key's ON DELETE action into a rule.
func TestSchemaFallbackFollowsEachForeignKey(t *testing.T) {
	t.Parallel()
	rules, err := schemaCatalog{schema: "jobs",
		refTables:       []string{"employer_audit_records", "employer_organizations", "jobtrace_applications", "jobtrace_imports", "jobtrace_jobs", "odd"},
		refColumns:      []string{"actor_profile_id", "created_by_profile_id", "profile_id", "owner_profile_id", "owner_profile_id", "set_default_by"},
		refActions:      []string{"n", "r", "c", "n", "c", "d"},
		unlinkedTables:  []string{"jobtrace_email_apply_resolution_audit"},
		unlinkedColumns: []string{"profile_id"},
		// Applications point at jobs; the audit row points at applications.
		edgeChildren: []string{"jobtrace_applications", "jobtrace_email_apply_resolution_audit"},
		edgeParents:  []string{"jobtrace_jobs", "jobtrace_applications"},
	}.rules()
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, rule := range rules {
		got = append(got, string(rule.Action)+" "+rule.Statement())
		if rule.Action != ErasureDelete && strings.TrimSpace(rule.Reason) == "" {
			t.Errorf("%s.%s is %s with no Reason", rule.Table, rule.Column, rule.Action)
		}
	}
	want := []string{
		// Links first, so no update rewrites a row about to be deleted.
		"scrub update jobs.employer_audit_records set actor_profile_id = null where actor_profile_id = $1",
		"scrub update jobs.jobtrace_imports set owner_profile_id = null where owner_profile_id = $1",
		`scrub update "jobs"."odd" set "set_default_by" = default where "set_default_by" = $1`,
		// Then the person's rows, each table before the tables it references.
		"delete delete from jobs.jobtrace_email_apply_resolution_audit where profile_id = $1",
		"delete delete from jobs.jobtrace_applications where profile_id = $1",
		"delete delete from jobs.jobtrace_jobs where owner_profile_id = $1",
		// Somebody else's record stays.
		"retain ",
	}
	if !slices.Equal(got, want) {
		t.Fatalf("fallback rules:\n  %s\nwant:\n  %s", strings.Join(got, "\n  "), strings.Join(want, "\n  "))
	}
}

func TestSchemaFallbackQuotesNamesItCannotTrust(t *testing.T) {
	t.Parallel()
	rules, err := schemaCatalog{schema: "jobs",
		refTables: []string{`Odd"Table`}, refColumns: []string{"profile_id"}, refActions: []string{"c"},
	}.rules()
	if err != nil {
		t.Fatal(err)
	}
	if got := rules[0].Statement(); got != `delete from "jobs"."Odd""Table" where "profile_id" = $1` {
		t.Fatalf("statement = %s", got)
	}
}

func TestSchemaFallbackRefusesWhatItCannotRead(t *testing.T) {
	t.Parallel()
	if _, err := (schemaCatalog{schema: "jobs", refTables: []string{"t"}, refColumns: []string{"c"}, refActions: []string{"x"}}).rules(); err == nil {
		t.Error("an unknown ON DELETE action was accepted")
	}
	if _, err := (schemaCatalog{schema: "jobs", refTables: []string{"t"}}).rules(); err == nil {
		t.Error("mismatched catalog arrays were accepted")
	}
}

// A cycle among the person's tables still yields every table once.
func TestChildrenFirstBreaksCyclesByName(t *testing.T) {
	t.Parallel()
	deletes := []ErasureRule{{Table: "jobs.b"}, {Table: "jobs.a"}, {Table: "jobs.c"}}
	order := childrenFirst("jobs", deletes, []string{"a", "b", "c"}, []string{"b", "a", "a"})
	// c references a and nothing references c, so c goes first; a and b
	// reference each other, and the cycle is broken by name.
	if order["jobs.c"] != 0 || order["jobs.a"] != 1 || order["jobs.b"] != 2 {
		t.Fatalf("order = %v", order)
	}
}

func TestSchemaFallbackNeverDeletesUnlinkedSharedOrAttributionRows(t *testing.T) {
	t.Parallel()
	rules, err := schemaCatalog{
		schema: "jobs",
		unlinkedTables: []string{
			"employer_organizations",
			"employer_memberships",
			"employer_applicant_notes",
			"jobtrace_credit_ledger",
			"jobtrace_bookmarks",
		},
		unlinkedColumns: []string{
			"created_by_profile_id",
			"invited_by_profile_id",
			"author_profile_id",
			"profile_id",
			"profile_id",
		},
	}.rules()
	if err != nil {
		t.Fatal(err)
	}
	actions := make(map[string]ErasureAction, len(rules))
	for _, r := range rules {
		actions[r.Table+"."+r.Column] = r.Action
	}
	for _, key := range []string{
		"jobs.employer_organizations.created_by_profile_id",
		"jobs.employer_memberships.invited_by_profile_id",
		"jobs.employer_applicant_notes.author_profile_id",
		"jobs.jobtrace_credit_ledger.profile_id",
	} {
		if got := actions[key]; got != ErasureRetain {
			t.Errorf("%s = %s, want retain", key, got)
		}
	}
	if got := actions["jobs.jobtrace_bookmarks.profile_id"]; got != ErasureDelete {
		t.Errorf("jobs.jobtrace_bookmarks.profile_id = %s, want delete", got)
	}
}

type fakeQuerierRow struct {
	scan func(dest ...any) error
}

func (r fakeQuerierRow) Scan(dest ...any) error { return r.scan(dest...) }

type fakeQuerier struct {
	row fakeQuerierRow
}

func (q fakeQuerier) Exec(context.Context, string, ...any) (pgconn.CommandTag, error) {
	return pgconn.CommandTag{}, nil
}

func (q fakeQuerier) QueryRow(context.Context, string, ...any) pgx.Row {
	return q.row
}

func TestUnmountedERPAccountFallback(t *testing.T) {
	t.Parallel()
	plan := UnmountedERPAccountFallback("erp", "erp")
	if err := plan.Validate(); err != nil {
		t.Fatalf("plan invalid: %v", err)
	}
	reg := NewRegistry()
	if err := reg.Register(plan); err != nil {
		t.Fatalf("register failed: %v", err)
	}
	// When the table is absent, zero rules are emitted.
	absent := fakeQuerier{row: fakeQuerierRow{scan: func(...any) error { return pgx.ErrNoRows }}}
	rules, err := reg.ErasureRules(context.Background(), absent)
	if err != nil || len(rules) != 0 {
		t.Fatalf("absent table: rules=%v err=%v", rules, err)
	}
	// When present, emits a scrub rule targeting user_id without deleting ERP data.
	present := fakeQuerier{row: fakeQuerierRow{scan: func(dest ...any) error {
		*(dest[0].(*string)) = "workspace_members"
		return nil
	}}}
	rules, err = reg.ErasureRules(context.Background(), present)
	if err != nil || len(rules) != 1 {
		t.Fatalf("present table: rules=%v err=%v", rules, err)
	}
	r := rules[0]
	if r.Action != ErasureScrub || r.Column != "user_id" || !r.Optional {
		t.Fatalf("unexpected rule: %+v", r)
	}
	if !strings.Contains(r.Statement(), "erp.workspace_members") || !strings.Contains(r.Statement(), "user_id = null") {
		t.Fatalf("unexpected statement: %s", r.Statement())
	}
}
