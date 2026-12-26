package jobcontract

import (
	"context"
	"maps"
	"slices"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

// The Jobs privacy plan: which jobs tables hold a member's data and what
// account erasure, the portability export, retention and a forced logout do to
// them. linear-job owns this knowledge and registers it from init(), so it is
// in force whenever Jobs is compiled in, mounted or not. The host runs every
// statement inside its own transactions.
//
// When no plan is registered (-tags no_jobs) the jobs schema still
// exists, because core migrations create it. The host then falls back to the
// foreign keys the schema itself declares; see privacy.SchemaFallback in
// internal/platform/privacy.

// JobsSchema is the schema every table a PrivacyPlan names lives in.
const JobsSchema = "jobs"

// ErasureAction is what erasure does to the rows a profile id appears in.
type ErasureAction string

const (
	// ErasureDelete removes the rows outright.
	ErasureDelete ErasureAction = "delete"
	// ErasureScrub keeps the row and removes the person from it.
	ErasureScrub ErasureAction = "scrub"
	// ErasureRetain keeps the row and the link, and must say why.
	ErasureRetain ErasureAction = "retain"
)

// ErasureRule classifies one (table, column) pair holding a profile id.
type ErasureRule struct {
	// Table is schema-qualified and inside JobsSchema.
	Table string
	// Column holds the profile id.
	Column string
	Action ErasureAction
	// SQL takes the profile id as $1. Empty means the obvious statement for
	// Action: delete the rows, or set Column to null.
	SQL string
	// Reason is required for ErasureScrub and ErasureRetain.
	Reason string
	// Optional skips the rule when the table is absent from the database.
	Optional bool
}

// ExportQuery is one portability read of the member's rows.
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

// RetentionRule is one Jobs table the host's retention sweeper trims.
type RetentionRule struct {
	Name string
	// Table is schema-qualified and inside JobsSchema.
	Table string
	// Where selects finished rows older than the cutoff ($1). Static SQL.
	Where  string
	Window time.Duration
}

// LegacyArchivePlan serves account requests against the separate archived
// standalone Jobs database, whose schema is frozen at its last migration.
type LegacyArchivePlan struct {
	// SchemaProbe is a table every archive has; the host refuses a database
	// without it.
	SchemaProbe string
	// ExportQueries take the archived profile id as $1.
	ExportQueries []ExportQuery
	// ErasureStatements take the archived profile id as $1, in order.
	ErasureStatements []string
}

// PrivacyPlan is the Jobs module's declaration of the member data it keeps.
type PrivacyPlan struct {
	// ErasureRules run in order, inside the host's erasure transaction.
	ErasureRules []ErasureRule
	// ExportQueries join the host's account export.
	ExportQueries []ExportQuery
	// ExportExempt maps each table ErasureRules deletes but ExportQueries
	// does not read to the reason it is not exported.
	ExportExempt map[string]string
	Retention    []RetentionRule
	Legacy       LegacyArchivePlan
	// RevokeConnectedApps withdraws every connected-app grant the profile
	// holds, inside the caller's transaction, and reports the tokens revoked.
	RevokeConnectedApps func(ctx context.Context, tx pgx.Tx, profileID string) (int64, error)
	// EraseUnclaimedInvitationsByEmail removes pending unclaimed invitations
	// addressed to the erased account's verified email before identity.users is scrubbed.
	EraseUnclaimedInvitationsByEmail func(ctx context.Context, tx pgx.Tx, email string) error
}

func (p PrivacyPlan) clone() PrivacyPlan {
	p.ErasureRules = slices.Clone(p.ErasureRules)
	p.ExportQueries = slices.Clone(p.ExportQueries)
	p.ExportExempt = maps.Clone(p.ExportExempt)
	p.Retention = slices.Clone(p.Retention)
	p.Legacy.ExportQueries = slices.Clone(p.Legacy.ExportQueries)
	p.Legacy.ErasureStatements = slices.Clone(p.Legacy.ErasureStatements)
	return p
}

var (
	privacyMu   sync.RWMutex
	privacyPlan *PrivacyPlan
)

// RegisterPrivacyPlan installs the Jobs privacy plan for this binary.
// github.com/LinearBits/linear-job registers it from init().
func RegisterPrivacyPlan(plan PrivacyPlan) {
	registered := plan.clone()
	privacyMu.Lock()
	privacyPlan = &registered
	privacyMu.Unlock()
}

// RegisteredPrivacyPlan returns a copy of the registered plan, and false when
// this binary was built without Jobs.
func RegisteredPrivacyPlan() (PrivacyPlan, bool) {
	privacyMu.RLock()
	defer privacyMu.RUnlock()
	if privacyPlan == nil {
		return PrivacyPlan{}, false
	}
	return privacyPlan.clone(), true
}

// SwapPrivacyPlanForTest replaces the registered plan (nil removes it) and
// returns a restore function for t.Cleanup.
func SwapPrivacyPlanForTest(plan *PrivacyPlan) func() {
	privacyMu.Lock()
	prev := privacyPlan
	if plan == nil {
		privacyPlan = nil
	} else {
		swapped := plan.clone()
		privacyPlan = &swapped
	}
	privacyMu.Unlock()
	return func() {
		privacyMu.Lock()
		privacyPlan = prev
		privacyMu.Unlock()
	}
}
