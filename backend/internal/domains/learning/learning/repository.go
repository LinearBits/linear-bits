package learning

import (
	"context"
	"math"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PrepPlanReader resolves one owned prep plan's creation time and item IDs for
// timed-assessment grading.
type PrepPlanReader interface {
	PrepPlanForAssessment(ctx context.Context, ownerID, planID string) (createdAt time.Time, itemIDs []string, ok bool, err error)
}

// WithPrepPlanReader wires prep plan ownership lookups into learning.
func WithPrepPlanReader(reader PrepPlanReader) RepositoryOption {
	return func(r *Repository) {
		r.prepPlans = reader
	}
}

// ListSessionProblemProgress exposes learner progress rows for app-layer prep
// session generation.
func (r *Repository) ListSessionProblemProgress(ctx context.Context, profileID pgtype.UUID) ([]sqlcgen.ListSessionProblemProgressRow, error) {
	return r.q.ListSessionProblemProgress(ctx, profileID)
}

func boundedRepositoryLimit(limit, maximum int) int32 {
	if limit <= 0 || limit > maximum {
		limit = maximum
	}
	return int32(limit)
}

type Repository struct {
	db                 *database.DB
	q                  *sqlcgen.Queries
	freeSet            FreeSet
	prepPlans          PrepPlanReader
	catalog            CatalogPort
	profiles           ProfilePort
	authIdentities     AuthIdentityPort
	dripPrefs          DripPreferencePort
	feedbackMetrics    FeedbackMetricsPort
	clientErrorMetrics ClientErrorMetricsPort
	billing            BillingPort
	// batch is set on the copy a readTogether read runs on.
	batch database.DBTX
	// Shared behind pointers so copying Repository never copies a sync.Once.
	recallDojos *recallDojoCatalogState
	sceneBook   *sceneBookCache
	sceneImages SceneImageStorage
}

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{
		db:          db,
		q:           sqlcgen.New(db.Pool()),
		recallDojos: &recallDojoCatalogState{},
		sceneBook:   &sceneBookCache{},
	}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

func clamp01(v float64) float64 {
	if math.IsNaN(v) || v < 0 {
		return 0
	}
	if v > 1 {
		return 1
	}
	return v
}

func clampPct(v int) int {
	if v < 0 {
		return 0
	}
	if v > 100 {
		return 100
	}
	return v
}

func dedupeNonEmptyStrings(ids []string) []string {
	uniq := make([]string, 0, len(ids))
	seen := make(map[string]struct{}, len(ids))
	for _, raw := range ids {
		id := strings.TrimSpace(raw)
		if id == "" {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		uniq = append(uniq, id)
	}
	return uniq
}
