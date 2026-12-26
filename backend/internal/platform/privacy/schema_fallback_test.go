package privacy

import (
	"slices"
	"strings"
	"testing"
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
