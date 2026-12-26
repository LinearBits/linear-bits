// Package privacy is the account-data plan: which tables hold a member's data
// and what account erasure and the portability export do with each.
//
// Every place a profile id is stored gets one classification, read from the
// intent the schema already declares on its foreign key to public.profiles:
//
//	on delete cascade    the row IS this person's data   -> ErasureDelete
//	on delete set null   an attribution or a link        -> ErasureScrub
//	on delete restrict   somebody else's record          -> ErasureRetain
//
// The cascades never fire, because erasure anonymises the profiles row in place
// rather than deleting it, so the plan performs by hand what the key would have
// done. Departures from the schema's answer carry a Reason.
//
// Each owner declares the rules for the tables it owns as a Plan: a domain
// package, the Jobs module (through shared/jobcontract), or an extension
// module. internal/app registers them, in order, into one Registry at boot,
// and the Registry refuses a plan that reaches outside its Scope.
package privacy

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// ErasureAction is what happens to the rows a profile id appears in.
type ErasureAction string

const (
	// ErasureDelete removes the rows outright.
	ErasureDelete ErasureAction = "delete"
	// ErasureScrub keeps the row and removes the person from it: the profile
	// link, plus any denormalised copy of their name, email, phone or IP.
	ErasureScrub ErasureAction = "scrub"
	// ErasureRetain keeps the row and the link, and must say why.
	ErasureRetain ErasureAction = "retain"
)

// ErasureRule classifies one (table, column) pair holding a profile id.
type ErasureRule struct {
	// Table is schema-qualified.
	Table string
	// Column is the column holding the profile id.
	Column string
	// Action is what erasure does to rows matching this column.
	Action ErasureAction
	// SQL takes the profile id as $1. Empty means the obvious statement for
	// Action. Written out by hand where a scrub has denormalised PII to clear
	// or a text profile id needs a cast.
	SQL string
	// Reason is required for ErasureScrub and ErasureRetain: the record of why
	// this row survives somebody asking to be forgotten.
	Reason string
	// Optional marks a table that may not exist in this database, so its
	// statement is skipped rather than aborting the erasure transaction.
	Optional bool
	// BeforeProfileScrub marks rules (such as email-matched invitation deletes)
	// that must execute while identity.users still holds its pre-erasure identity
	// columns. EraseBeforeProfileScrub runs them ahead of the identity.users UPDATE;
	// Erase also runs them idempotently for callers without a separate pre-pass.
	BeforeProfileScrub bool
}

// Statement renders the SQL this rule runs, or "" when it runs nothing.
func (r ErasureRule) Statement() string {
	if r.Action == ErasureRetain {
		return ""
	}
	if strings.TrimSpace(r.SQL) != "" {
		return r.SQL
	}
	switch r.Action {
	case ErasureDelete:
		return fmt.Sprintf("delete from %s where %s = $1", r.Table, r.Column)
	case ErasureScrub:
		return fmt.Sprintf("update %s set %s = null where %s = $1", r.Table, r.Column, r.Column)
	}
	return ""
}

// ExportQuery is one portability (GDPR Art. 20) read of a table the person
// owns. Every table a plan deletes is either read by an ExportQuery or listed
// in the plan's ExportExempt with the reason it is not portable.
type ExportQuery struct {
	// Key is the field name in the exported JSON.
	Key string
	// Table is the table it reads, tying it back to an erasure rule.
	Table string
	// SQL takes the profile id as $1; selected column names become JSON keys.
	// It never limits rows and never selects a secret.
	SQL string
	// Optional skips the read when the table is absent from the database.
	Optional bool
}

// Plan is one owner's declaration of the member data it keeps.
type Plan struct {
	// Owner names who declares the plan, such as "learning/learning", "jobs"
	// or "ext:study-journal". The Registry holds one plan per owner.
	Owner string
	// Scope, when set, confines the plan to the tables and export keys it may
	// name. Core domain plans leave it nil; a module's plan is confined to its
	// own schema or table namespace.
	Scope *Scope
	// ErasureRules run in order, inside the caller's erasure transaction.
	ErasureRules  []ErasureRule
	ExportQueries []ExportQuery
	// ExportExempt maps each table ErasureRules deletes but ExportQueries
	// does not read to the reason it is not exported.
	ExportExempt map[string]string
	// DeriveErasure, when set, computes the erasure rules from the database
	// at erasure time instead of ErasureRules; see SchemaFallback.
	DeriveErasure func(ctx context.Context, db Querier) ([]ErasureRule, error)
	// RoomDocClaimGuard returns a SQL predicate confirming no other row owned
	// by someone else claims the given room-code expression (parameterised by $1).
	RoomDocClaimGuard func(roomExpr string) string
	// RoomDocOwnedSQL returns a SQL subquery yielding this member's owned
	// room-code document name(s), filtered by any extra claim-guard predicates.
	RoomDocOwnedSQL func(extraGuards ...string) string
}

// Querier is the slice of a pgx transaction erasure needs.
type Querier interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}
