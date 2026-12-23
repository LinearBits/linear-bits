package content

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// CourseProgressMigrator moves learner-owned progress rows during extension
// course migrations and item renames.
type CourseProgressMigrator interface {
	MoveCourseProgressTx(ctx context.Context, tx pgx.Tx, previous, current, draftPrevious, draftCurrent []string, sourceCourseID, targetCourseID string) error
	RenameCourseItemsTx(ctx context.Context, tx pgx.Tx, previous, current, draftPrevious, draftCurrent []string, courseID string) error
}

// LearnerProgressChecker reports whether any learner-owned progress row still
// references an item before hard deletion.
type LearnerProgressChecker func(ctx context.Context, tx pgx.Tx, itemID string) (bool, error)

// ProblemPaywallWriter maintains plan-level problem paywalls owned by
// domains/commerce/billing inside the problem's write transaction.
type ProblemPaywallWriter interface {
	DeleteProblemPlanPaywallTx(ctx context.Context, tx pgx.Tx, problemID string) error
	EnsureProblemPlanPaywallTx(ctx context.Context, tx pgx.Tx, problemID string) error
}

// RepositoryOption configures optional domain ports on a content Repository.
type RepositoryOption func(*Repository)

// WithCourseProgressMigrator wires learning-owned course migration helpers.
func WithCourseProgressMigrator(m CourseProgressMigrator) RepositoryOption {
	return func(r *Repository) { r.progressMigrator = m }
}

// WithLearnerProgressChecker wires learning-owned item deletion guards.
func WithLearnerProgressChecker(fn LearnerProgressChecker) RepositoryOption {
	return func(r *Repository) { r.hasLearnerRows = fn }
}

// WithPaywallWriter wires billing-owned problem paywall mutations.
func WithPaywallWriter(w ProblemPaywallWriter) RepositoryOption {
	return func(r *Repository) { r.paywalls = w }
}

// Repository implements Store against Postgres via sqlc.
type Repository struct {
	db               *database.DB
	q                *sqlcgen.Queries
	cache            *contentCache
	progressMigrator CourseProgressMigrator
	hasLearnerRows   LearnerProgressChecker
	paywalls         ProblemPaywallWriter
}

func (r *Repository) contentCache() *contentCache {
	if r == nil {
		return nil
	}
	return r.cache
}

var errQuizChoiceIDConflict = errors.New("quiz choice id belongs to another question")
var errItemPlacement = errors.New("topicId must belong to courseId")

// errItemNoTopic refuses a reorder of an unplaced item: order is per topic.
var errItemNoTopic = errors.New("item has no topic to reorder within")

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db, q: sqlcgen.New(db.Pool()), cache: newContentCache()}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

// Compile-time assertion that Repository satisfies Store.
var _ Store = (*Repository)(nil)

// contentTables maps a create-handler entity name to its table. Values are a
// fixed allowlist, so building the query with the table name is injection-safe.
var contentTables = map[string]string{
	"course":          "courses",
	"topic":           "topics",
	"item":            "items",
	"problem":         "problems",
	"question":        "quiz_questions",
	"browse_track":    "browse_tracks",
	"browse_category": "browse_categories",
	"pattern":         "pattern_cards",
}

// RowExists reports whether a content row with the given id already exists. The
// create handlers use it to return 409 rather than silently overwriting an
// existing row through the upsert path.
func (r *Repository) RowExists(ctx context.Context, entity, id string) (bool, error) {
	table, ok := contentTables[entity]
	if !ok {
		return false, fmt.Errorf("unknown content entity %q", entity)
	}
	var exists bool
	filter := ""
	if entity == "pattern" {
		filter = " and deleted_at is null"
	}
	err := r.db.Pool().QueryRow(ctx,
		`select exists(select 1 from public.`+table+` where id = $1`+filter+`)`, id).Scan(&exists)
	return exists, err
}

func optionalInt32(n *int) pgtype.Int4 {
	if n == nil {
		return pgtype.Int4{}
	}
	return pgtype.Int4{Int32: int32(*n), Valid: true}
}

func optionalInt32Iface(n *int) any {
	if n == nil {
		return nil
	}
	return int32(*n)
}

func optionalBool(value *bool) pgtype.Bool {
	if value == nil {
		return pgtype.Bool{}
	}
	return pgtype.Bool{Bool: *value, Valid: true}
}

func optionalStringIface(s *string) any {
	if s == nil {
		return nil
	}
	return *s
}

func intPtr(n pgtype.Int4) *int {
	if !n.Valid {
		return nil
	}
	v := int(n.Int32)
	return &v
}

func timestamptzPtr(value pgtype.Timestamptz) *time.Time {
	if !value.Valid {
		return nil
	}
	utcValue := value.Time.UTC()
	return &utcValue
}

func strPtr(t pgtype.Text) *string {
	if !t.Valid {
		return nil
	}
	s := t.String
	return &s
}

func rawOrNil(b []byte) json.RawMessage {
	if len(b) == 0 {
		return nil
	}
	return json.RawMessage(b)
}

func nullableStr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// dedupeNonEmptyIDs trims, drops empties, and dedupes an id list — shared by
// every batched lookup in this package so they can't drift on what counts as
// "the same id twice."
func dedupeNonEmptyIDs(ids []string) []string {
	uniq := make([]string, 0, len(ids))
	seen := make(map[string]struct{}, len(ids))
	for _, id := range ids {
		id = strings.TrimSpace(id)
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

func problemUpsertParams(in ProblemInput, extra any) sqlcgen.UpsertProblemParams {
	return sqlcgen.UpsertProblemParams{
		ID:              in.ID,
		Title:           in.Title,
		Difficulty:      optionalStringIface(in.Difficulty),
		Summary:         database.OptionalText(in.Summary),
		Pattern:         database.OptionalText(in.Pattern),
		Visual:          database.OptionalText(in.Visual),
		TimeComplexity:  database.OptionalText(in.TimeComplexity),
		SpaceComplexity: database.OptionalText(in.SpaceComplexity),
		SourceUrl:       database.OptionalText(in.SourceURL),
		RegionID:        database.OptionalText(in.RegionID),
		Narrative:       database.OptionalText(in.Narrative),
		Svg:             database.OptionalText(in.Svg),
		Icon:            database.OptionalText(in.Icon),
		PluginID:        optionalStringIface(in.PluginID),
		Extra:           extra,
	}
}

func problemUpdateParams(id string, in ProblemInput, extra []byte) sqlcgen.UpdateProblemParams {
	return sqlcgen.UpdateProblemParams{
		ID:              id,
		Title:           database.OptionalText(nullableStr(in.Title)),
		Difficulty:      database.OptionalText(in.Difficulty),
		Summary:         database.OptionalText(in.Summary),
		Pattern:         database.OptionalText(in.Pattern),
		Visual:          database.OptionalText(in.Visual),
		TimeComplexity:  database.OptionalText(in.TimeComplexity),
		SpaceComplexity: database.OptionalText(in.SpaceComplexity),
		SourceUrl:       database.OptionalText(in.SourceURL),
		RegionID:        database.OptionalText(in.RegionID),
		Narrative:       database.OptionalText(in.Narrative),
		Svg:             database.OptionalText(in.Svg),
		Icon:            database.OptionalText(in.Icon),
		PluginID:        database.OptionalText(in.PluginID),
		Extra:           extra,
	}
}

func loadQuestionChoices(ctx context.Context, q *sqlcgen.Queries, questionID string) ([]ContentChoice, error) {
	choices, err := q.ListQuizChoices(ctx, questionID)
	if err != nil {
		return nil, err
	}
	out := make([]ContentChoice, 0, len(choices))
	for _, ch := range choices {
		out = append(out, ContentChoice{
			ID: ch.ID, Label: ch.Label, IsCorrect: ch.IsCorrect, SortOrder: int(ch.SortOrder),
		})
	}
	return out, nil
}
