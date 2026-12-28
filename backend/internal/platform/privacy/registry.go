package privacy

import (
	"context"
	"fmt"
	"maps"
	"reflect"
	"slices"
	"strings"
	"sync"

	"github.com/jackc/pgx/v5"
)

// Registry is the whole plan: every owner's Plan in registration order, which
// is execution order. internal/app builds it once at boot and registers an
// extension module's plan when it loads the module.
type Registry struct {
	mu    sync.RWMutex
	plans []Plan
}

// NewRegistry returns an empty plan.
func NewRegistry() *Registry { return &Registry{} }

// Register validates plan and appends it. Registering an owner again is a
// no-op when the plan is the same and an error when it differs, so an
// extension declared both in core and by its loaded module agrees cleanly.
// An export key or an export exemption another owner already holds is
// refused.
func (r *Registry) Register(plan Plan) error {
	if err := plan.Validate(); err != nil {
		return err
	}
	plan = plan.clone()
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, prev := range r.plans {
		if prev.Owner == plan.Owner {
			if prev.DeriveErasure == nil && plan.DeriveErasure == nil &&
				sameList(prev.ErasureRules, plan.ErasureRules) &&
				sameList(prev.ExportQueries, plan.ExportQueries) &&
				maps.Equal(prev.ExportExempt, plan.ExportExempt) {
				return nil
			}
			return fmt.Errorf("privacy: conflicting plans registered for %s", plan.Owner)
		}
	}
	for _, prev := range r.plans {
		for _, q := range plan.ExportQueries {
			if slices.ContainsFunc(prev.ExportQueries, func(p ExportQuery) bool { return p.Key == q.Key }) {
				return fmt.Errorf("privacy: %s: export key %q is already %s's", plan.Owner, q.Key, prev.Owner)
			}
		}
		for table := range plan.ExportExempt {
			if _, dup := prev.ExportExempt[table]; dup {
				return fmt.Errorf("privacy: %s: %s is already export-exempt in %s's plan", plan.Owner, table, prev.Owner)
			}
		}
	}
	keys := map[string]bool{}
	for _, q := range plan.ExportQueries {
		if keys[q.Key] {
			return fmt.Errorf("privacy: %s: export key %q appears twice", plan.Owner, q.Key)
		}
		keys[q.Key] = true
	}
	r.plans = append(r.plans, plan)
	return nil
}

// Plans returns a copy of every registered plan, in order.
func (r *Registry) Plans() []Plan {
	if r == nil {
		return nil
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]Plan, len(r.plans))
	for i, plan := range r.plans {
		out[i] = plan.clone()
	}
	return out
}

// ErasureRules is the whole erasure plan for this database, deriving the
// rules of any plan that reads them from the catalog.
func (r *Registry) ErasureRules(ctx context.Context, db Querier) ([]ErasureRule, error) {
	var out []ErasureRule
	for _, plan := range r.Plans() {
		if plan.DeriveErasure == nil {
			out = append(out, plan.ErasureRules...)
			continue
		}
		derived, err := plan.DeriveErasure(ctx, db)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", plan.Owner, err)
		}
		scoped := Plan{Owner: plan.Owner, Scope: plan.Scope, ErasureRules: derived}
		if err := scoped.Validate(); err != nil {
			return nil, err
		}
		out = append(out, derived...)
	}
	return out, nil
}

// DeclaredErasureRules is every rule a plan declares, leaving out plans whose
// rules only the database can supply.
func (r *Registry) DeclaredErasureRules() []ErasureRule {
	var out []ErasureRule
	for _, plan := range r.Plans() {
		out = append(out, plan.ErasureRules...)
	}
	return out
}

// ExportQueries is every read the portability export runs, in order.
func (r *Registry) ExportQueries() []ExportQuery {
	var out []ExportQuery
	for _, plan := range r.Plans() {
		out = append(out, plan.ExportQueries...)
	}
	return out
}

// ExportExempt is every plan's exemptions together.
func (r *Registry) ExportExempt() map[string]string {
	out := map[string]string{}
	for _, plan := range r.Plans() {
		for table, reason := range plan.ExportExempt {
			out[strings.ToLower(strings.TrimSpace(table))] = reason
		}
	}
	return out
}

// EraseBeforeProfileScrub runs every rule marked BeforeProfileScrub while
// identity.users still holds its pre-erasure email/identity columns.
func (r *Registry) EraseBeforeProfileScrub(ctx context.Context, db Querier, profileID any) error {
	if r == nil {
		return fmt.Errorf("privacy: no erasure plan is configured, so nothing was erased")
	}
	return r.runErasureRules(ctx, db, profileID, true)
}

// Erase applies the whole plan inside the caller's transaction. Callers own
// the profiles UPDATE that anonymises the identity columns.
func (r *Registry) Erase(ctx context.Context, db Querier, profileID any) error {
	if r == nil {
		return fmt.Errorf("privacy: no erasure plan is configured, so nothing was erased")
	}
	return r.runErasureRules(ctx, db, profileID, false)
}

func (r *Registry) runErasureRules(ctx context.Context, db Querier, profileID any, preProfileOnly bool) error {
	rules, err := r.ErasureRules(ctx, db)
	if err != nil {
		return err
	}
	var optional []string
	for _, rule := range rules {
		if preProfileOnly && !rule.BeforeProfileScrub {
			continue
		}
		if rule.Optional && rule.Statement() != "" && !slices.Contains(optional, rule.Table) {
			optional = append(optional, rule.Table)
		}
	}
	present, err := PresentTables(ctx, db, optional)
	if err != nil {
		return err
	}
	var originalPath string
	for _, rule := range rules {
		if preProfileOnly && !rule.BeforeProfileScrub {
			continue
		}
		stmt := rule.Statement()
		if stmt == "" {
			continue
		}
		if _, ok := present[rule.Table]; rule.Optional && !ok {
			continue
		}
		if strings.HasPrefix(rule.Table, "erp.") && originalPath == "" {
			if err := db.QueryRow(ctx, "SHOW search_path").Scan(&originalPath); err != nil {
				return fmt.Errorf("read erasure scope: %w", err)
			}
			if _, err := db.Exec(ctx, "SET LOCAL search_path = erp, public"); err != nil {
				return fmt.Errorf("set ERP erasure scope: %w", err)
			}
		}
		if _, err := db.Exec(ctx, stmt, profileID); err != nil {
			return fmt.Errorf("erase %s.%s: %w", rule.Table, rule.Column, err)
		}
	}
	if originalPath != "" {
		if _, err := db.Exec(ctx, "select set_config('search_path', $1, true)", originalPath); err != nil {
			return fmt.Errorf("restore erasure scope: %w", err)
		}
	}
	return nil
}

// PresentTables returns the subset of wanted that exists in this database, in
// one round trip. to_regclass returns null rather than raising for a missing
// relation, which is the whole reason it is used here.
func PresentTables(ctx context.Context, db interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}, wanted []string) (map[string]struct{}, error) {
	out := map[string]struct{}{}
	if len(wanted) == 0 {
		return out, nil
	}
	var present []string
	if err := db.QueryRow(ctx, `
select coalesce(array_agg(name), '{}')
from unnest($1::text[]) as name
where to_regclass(name) is not null`, wanted).Scan(&present); err != nil {
		return nil, err
	}
	for _, name := range present {
		out[name] = struct{}{}
	}
	return out, nil
}

// RunnableExportQueries drops the Optional queries whose table this database
// does not have; present comes from PresentTables.
func RunnableExportQueries(queries []ExportQuery, present map[string]struct{}) []ExportQuery {
	out := make([]ExportQuery, 0, len(queries))
	for _, query := range queries {
		if _, ok := present[query.Table]; query.Optional && !ok {
			continue
		}
		out = append(out, query)
	}
	return out
}

// OptionalExportTables lists the tables of the Optional queries.
func OptionalExportTables(queries []ExportQuery) []string {
	var out []string
	for _, query := range queries {
		if query.Optional {
			out = append(out, query.Table)
		}
	}
	return out
}

func (p Plan) clone() Plan {
	p.ErasureRules = slices.Clone(p.ErasureRules)
	p.ExportQueries = slices.Clone(p.ExportQueries)
	p.ExportExempt = maps.Clone(p.ExportExempt)
	return p
}

// sameList compares two lists, treating nil and empty as the same.
func sameList[T any](a, b []T) bool {
	if len(a) == 0 && len(b) == 0 {
		return true
	}
	return reflect.DeepEqual(a, b)
}
