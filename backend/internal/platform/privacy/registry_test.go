package privacy

import (
	"context"
	"strings"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func extensionPlan(t *testing.T, module string) Plan {
	t.Helper()
	scope, err := ExtensionScope(module)
	if err != nil {
		t.Fatal(err)
	}
	return Plan{
		Owner: ExtensionOwner(module),
		Scope: scope,
		ErasureRules: []ErasureRule{
			{Table: "public.ext_demo_notes", Column: "profile_id", Action: ErasureDelete},
		},
		ExportQueries: []ExportQuery{{
			Key: "ext_demo_notes", Table: "public.ext_demo_notes",
			SQL: "select body from public.ext_demo_notes where profile_id = $1",
		}},
	}
}

// A module classifies only its own ext_<module> tables and keys, and every
// rule says what it does and why.
func TestExtensionScopeKeepsAModuleInsideItsNamespace(t *testing.T) {
	t.Parallel()
	if err := extensionPlan(t, "demo").Validate(); err != nil {
		t.Fatalf("a well-formed module plan was refused: %v", err)
	}
	for name, mutate := range map[string]func(*Plan){
		"core table":        func(p *Plan) { p.ErasureRules[0].Table = "public.profiles" },
		"no column":         func(p *Plan) { p.ErasureRules[0].Column = "" },
		"unreasoned scrub":  func(p *Plan) { p.ErasureRules[0].Action = ErasureScrub },
		"unknown action":    func(p *Plan) { p.ErasureRules[0].Action = "forget" },
		"core export key":   func(p *Plan) { p.ExportQueries[0].Key = "learning_progress" },
		"export elsewhere":  func(p *Plan) { p.ExportQueries[0].Table = "public.bookmarks" },
		"unscoped export":   func(p *Plan) { p.ExportQueries[0].SQL = "select body from public.ext_demo_notes" },
		"limited export":    func(p *Plan) { p.ExportQueries[0].SQL += " limit 10" },
		"foreign exemption": func(p *Plan) { p.ExportExempt = map[string]string{"public.bookmarks": "no"} },
		"bare exemption":    func(p *Plan) { p.ExportExempt = map[string]string{"public.ext_demo_nonces": " "} },
	} {
		plan := extensionPlan(t, "demo")
		mutate(&plan)
		if err := plan.Validate(); err == nil {
			t.Errorf("%s: accepted %+v", name, plan)
		}
	}
	if _, err := ExtensionScope("Not A Module"); err == nil {
		t.Error("an invalid module name was accepted")
	}
}

func TestSchemaScopeConfinesStatementsToTheirOwnTable(t *testing.T) {
	t.Parallel()
	plan := Plan{Owner: "jobs", Scope: SchemaScope("linear_job"), ErasureRules: []ErasureRule{{
		Table: "linear_job.resumes", Column: "owner_profile_id", Action: ErasureDelete,
		SQL: "delete from public.user_files where owner_profile_id = $1",
	}}}
	if err := plan.Validate(); err == nil || !strings.Contains(err.Error(), "its own table") {
		t.Fatalf("a statement outside its table was accepted: %v", err)
	}
}

// Registering an owner again is a no-op when the plan matches, so a module
// declared in core and by its loaded self agrees; a different plan under the
// same owner is refused rather than leaving the wrong tables covered.
func TestRegisterIsIdempotentPerOwnerAndRefusesConflicts(t *testing.T) {
	t.Parallel()
	registry := NewRegistry()
	if err := registry.Register(extensionPlan(t, "demo")); err != nil {
		t.Fatal(err)
	}
	if err := registry.Register(extensionPlan(t, "demo")); err != nil {
		t.Fatalf("the same plan registered twice: %v", err)
	}
	other := extensionPlan(t, "demo")
	other.ErasureRules[0].Table = "public.ext_demo_other"
	if err := registry.Register(other); err == nil {
		t.Fatal("a different plan under the same owner was accepted")
	}
	if got := len(registry.Plans()); got != 1 {
		t.Fatalf("plans = %d, want 1", got)
	}
}

func TestRegisterRefusesAKeyOrExemptionAnotherOwnerHolds(t *testing.T) {
	t.Parallel()
	registry := NewRegistry()
	first := Plan{Owner: "a", ExportQueries: []ExportQuery{{Key: "notes", Table: "public.a", SQL: "select 1 where $1 is not null"}},
		ExportExempt: map[string]string{"public.a_nonces": "idempotency keys"}}
	if err := registry.Register(first); err != nil {
		t.Fatal(err)
	}
	if err := registry.Register(Plan{Owner: "b", ExportQueries: []ExportQuery{{Key: "notes", Table: "public.b", SQL: "select 1 where $1 is not null"}}}); err == nil {
		t.Error("a second owner took the notes export key")
	}
	if err := registry.Register(Plan{Owner: "c", ExportExempt: map[string]string{"public.a_nonces": "again"}}); err == nil {
		t.Error("a second owner exempted the same table")
	}
}

func TestRegistryKeepsRegistrationOrder(t *testing.T) {
	t.Parallel()
	registry := NewRegistry()
	for _, owner := range []string{"first", "second"} {
		if err := registry.Register(Plan{Owner: owner, ErasureRules: []ErasureRule{
			{Table: "public." + owner, Column: "profile_id", Action: ErasureDelete},
		}}); err != nil {
			t.Fatal(err)
		}
	}
	rules := registry.DeclaredErasureRules()
	if len(rules) != 2 || rules[0].Table != "public.first" || rules[1].Table != "public.second" {
		t.Fatalf("rules = %+v", rules)
	}
}

func TestNilRegistryRefusesToErase(t *testing.T) {
	t.Parallel()
	var registry *Registry
	if err := registry.Erase(t.Context(), nil, "profile-1"); err == nil {
		t.Fatal("a missing plan erased nothing and reported success")
	}
}

func TestRegistryReadsAreRaceFree(t *testing.T) {
	t.Parallel()
	registry := NewRegistry()
	var wg sync.WaitGroup
	for i := range 8 {
		wg.Add(2)
		go func() {
			defer wg.Done()
			_ = registry.Register(Plan{Owner: "owner-" + string(rune('a'+i))})
		}()
		go func() {
			defer wg.Done()
			_ = registry.ExportQueries()
			_ = registry.ExportExempt()
		}()
	}
	wg.Wait()
	if got := len(registry.Plans()); got != 8 {
		t.Fatalf("plans = %d, want 8", got)
	}
}

type recordingQuerier struct {
	stmts []string
}

func (q *recordingQuerier) Exec(_ context.Context, sql string, _ ...any) (pgconn.CommandTag, error) {
	q.stmts = append(q.stmts, sql)
	return pgconn.CommandTag{}, nil
}

func (q *recordingQuerier) QueryRow(context.Context, string, ...any) pgx.Row {
	return nil
}

func TestEraseBeforeProfileScrubRunsOnlyMarkedRules(t *testing.T) {
	t.Parallel()
	registry := NewRegistry()
	if err := registry.Register(Plan{
		Owner: "billing",
		ErasureRules: []ErasureRule{
			{Table: "billing.company_invitations", Column: "email", Action: ErasureDelete, BeforeProfileScrub: true},
			{Table: "billing.grants", Column: "profile_id", Action: ErasureDelete},
		},
	}); err != nil {
		t.Fatal(err)
	}
	q := &recordingQuerier{}
	if err := registry.EraseBeforeProfileScrub(t.Context(), q, "p1"); err != nil {
		t.Fatal(err)
	}
	if len(q.stmts) != 1 || !strings.Contains(q.stmts[0], "billing.company_invitations") {
		t.Fatalf("EraseBeforeProfileScrub stmts = %v, want only billing.company_invitations", q.stmts)
	}
}
