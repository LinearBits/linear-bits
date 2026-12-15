//go:build integration

package learning

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Parity guard: freeDailyProblemsPerTopic must stay in lockstep with
// content.freeProblemsPerTopic in paywall_positional.go. Drift would let the
// daily challenge point at a guest-locked problem.
func TestFreeDailyProblemsPerTopicParity(t *testing.T) {
	if freeDailyProblemsPerTopic != 1 {
		t.Fatalf("freeDailyProblemsPerTopic=%d want 1 — update content.freeProblemsPerTopic (paywall_positional.go) in the same change", freeDailyProblemsPerTopic)
	}
}

// stubFreeSet is a curated free set with no database behind it.
type stubFreeSet struct {
	active bool
	ids    []string
}

func (s stubFreeSet) Active(context.Context) bool      { return s.active }
func (s stubFreeSet) ItemIDs(context.Context) []string { return s.ids }

func setDailyRuntime(t *testing.T, appEnv string) {
	t.Helper()
	t.Setenv("APP_ENV", appEnv)
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
}

func TestDailyPoolAllowlistMatchesCatalogFallback(t *testing.T) {
	tests := []struct {
		name          string
		environment   string
		set           FreeSet
		want          []string
		authoritative bool
	}{
		{
			name:          "active explicit list",
			environment:   "development",
			set:           stubFreeSet{active: true, ids: []string{"first", "second"}},
			want:          []string{"first", "second"},
			authoritative: true,
		},
		{
			name:          "active rule-only set fails closed",
			environment:   "development",
			set:           stubFreeSet{active: true},
			want:          nil,
			authoritative: true,
		},
		{
			name:          "inactive development uses positional fallback",
			environment:   "development",
			set:           stubFreeSet{ids: []string{"first", "second"}},
			want:          nil,
			authoritative: false,
		},
		{
			name:          "inactive production preserves only starter",
			environment:   "production",
			set:           stubFreeSet{ids: []string{"first", "second"}},
			want:          []string{"first"},
			authoritative: true,
		},
		{
			name:          "unwired unclassified runtime fails closed",
			environment:   "",
			want:          nil,
			authoritative: true,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			setDailyRuntime(t, tc.environment)
			r := &Repository{}
			if tc.set != nil {
				r.SetFreeSet(tc.set)
			}
			got, authoritative := r.dailyPoolAllowlist(context.Background())
			if authoritative != tc.authoritative {
				t.Fatalf("authoritative=%t want %t", authoritative, tc.authoritative)
			}
			if len(got) != len(tc.want) {
				t.Fatalf("ids=%v want %v", got, tc.want)
			}
			for i := range got {
				if got[i] != tc.want[i] {
					t.Fatalf("ids=%v want %v", got, tc.want)
				}
			}
		})
	}
}

func TestFreeDailyPoolDoesNotReopenPositionalItemsForRuleOnlyPolicy(t *testing.T) {
	setDailyRuntime(t, "development")
	r := &Repository{}
	r.SetFreeSet(stubFreeSet{active: true})
	got, err := r.FreeDailyPool(context.Background(), 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 0 {
		t.Fatalf("pool=%v want empty", got)
	}
}

// The curated pool must preserve authored order on the way out of the service —
// FreeDailyPool re-sorts by id for a reproducible pick, but the ids handed to
// the query are the operator's list, not a set.
func TestDailyPoolAllowlistPreservesAuthoredOrder(t *testing.T) {
	ids := []string{"z-last", "a-first", "m-middle"}
	r := &Repository{}
	r.SetFreeSet(stubFreeSet{active: true, ids: ids})
	got, _ := r.dailyPoolAllowlist(context.Background())
	for i := range ids {
		if got[i] != ids[i] {
			t.Fatalf("dailyPoolAllowlist()=%v want %v", got, ids)
		}
	}
}

func TestDailyPoolsRequirePublicCatalogVisibility(t *testing.T) {
	for name, query := range map[string]string{
		"positional": freeDailyPoolSQL,
		"curated":    curatedDailyPoolSQL,
	} {
		t.Run(name, func(t *testing.T) {
			for _, required := range []string{
				"c.archived_at is null",
				"t.archived_at is null",
				"problem.archived_at is null",
				"i.published_at is not null",
				"i.archived_at is null",
				"p.ref_type = 'problem'",
			} {
				if !strings.Contains(query, required) {
					t.Fatalf("daily pool query is missing %q: %s", required, query)
				}
			}
		})
	}
	if !strings.Contains(freeDailyPoolSQL, "placement.problem_id = r.problem_id") {
		t.Fatalf("positional daily pool does not account for paywalled sibling placements: %s", freeDailyPoolSQL)
	}
	if !strings.Contains(curatedDailyPoolSQL, "placement.problem_id = i.problem_id") {
		t.Fatalf("curated daily pool does not account for paywalled sibling placements: %s", curatedDailyPoolSQL)
	}
	if !strings.Contains(curatedDailyPoolSQL, "select distinct i.id") {
		t.Fatalf("curated daily pool does not deduplicate authored ids: %s", curatedDailyPoolSQL)
	}
}

func TestDailyPoolSiblingPaywallsRequirePublicPlacement(t *testing.T) {
	for name, query := range map[string]string{
		"positional": freeDailyPoolSQL,
		"curated":    curatedDailyPoolSQL,
	} {
		t.Run(name, func(t *testing.T) {
			for _, required := range []string{
				"join public.courses placement_course",
				"placement_course.archived_at is null",
				"left join public.topics placement_topic",
				"placement_topic.course_id = placement.course_id",
				"placement_topic.archived_at is null",
				"(placement.topic_id is null or placement_topic.id is not null)",
			} {
				if !strings.Contains(query, required) {
					t.Fatalf("daily pool sibling-paywall query is missing %q: %s", required, query)
				}
			}
		})
	}
}

func TestDailyPoolSiblingPaywallsTrackCatalogVisibility(t *testing.T) {
	setDailyRuntime(t, "development")
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const (
		liveCourseID       = "test-daily-live-course"
		archivedCourseID   = "test-daily-archived-course"
		liveTopicID        = "test-daily-live-topic"
		archivedTopicID    = "test-daily-archived-topic"
		archivedParentID   = "test-daily-archived-parent-topic"
		problemID          = "test-daily-stale-sibling-problem"
		liveItemID         = "test-daily-live-item"
		liveSiblingItemID  = "test-daily-live-paywalled-sibling"
		archivedCourseItem = "test-daily-archived-course-item"
		archivedTopicItem  = "test-daily-archived-topic-item"
	)
	itemIDs := []string{liveItemID, liveSiblingItemID, archivedCourseItem, archivedTopicItem}
	topicIDs := []string{liveTopicID, archivedTopicID, archivedParentID}
	courseIDs := []string{liveCourseID, archivedCourseID}
	cleanup := func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.paywalls where ref_type = 'item' and ref_id = any($1::text[])`, itemIDs)
		_, _ = pool.Exec(context.Background(), `delete from public.items where id = any($1::text[])`, itemIDs)
		_, _ = pool.Exec(context.Background(), `delete from public.topics where id = any($1::text[])`, topicIDs)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = any($1::text[])`, courseIDs)
		_, _ = pool.Exec(context.Background(), `delete from public.problems where id = $1`, problemID)
	}
	cleanup()
	defer cleanup()

	if _, err := pool.Exec(ctx, `
insert into public.courses (id, title, archived_at) values
  ($1, 'Daily live course', null),
  ($2, 'Daily archived course', now())`, liveCourseID, archivedCourseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.topics (id, course_id, title, archived_at) values
  ($1, $4, 'Daily live topic', null),
  ($2, $4, 'Daily archived topic', now()),
  ($3, $5, 'Daily archived parent topic', null)`,
		liveTopicID, archivedTopicID, archivedParentID, liveCourseID, archivedCourseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.problems (id, title, difficulty)
values ($1, 'Daily stale sibling problem', 'Easy')`, problemID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, topic_id, problem_id, kind, title, published_at, sort_order) values
  ($1, $4, $5, $7, 'problem', 'Daily live item', now(), 0),
  ($2, $8, $6, $7, 'problem', 'Daily archived-course sibling', now(), 0),
  ($3, $4, $9, $7, 'problem', 'Daily archived-topic sibling', now(), 0)`,
		liveItemID, archivedCourseItem, archivedTopicItem, liveCourseID, liveTopicID,
		archivedParentID, problemID, archivedCourseID, archivedTopicID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.paywalls (ref_type, ref_id, preview) values
  ('item', $1, true),
  ('item', $2, true)`, archivedCourseItem, archivedTopicItem); err != nil {
		t.Fatal(err)
	}

	repository := NewRepository(database.NewDB(pool))
	positional, err := repository.FreeDailyPool(ctx, maxDailyPoolSize)
	if err != nil {
		t.Fatal(err)
	}
	if !containsDailyItem(positional, liveItemID) {
		t.Fatalf("positional pool dropped live item because of stale sibling paywalls: %v", positional)
	}
	repository.SetFreeSet(stubFreeSet{active: true, ids: []string{liveItemID, liveItemID}})
	curated, err := repository.FreeDailyPool(ctx, maxDailyPoolSize)
	if err != nil {
		t.Fatal(err)
	}
	if len(curated) != 1 || curated[0] != liveItemID {
		t.Fatalf("curated pool did not return one deduplicated live item: %v", curated)
	}

	if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, topic_id, problem_id, kind, title, published_at, sort_order)
values ($1, $2, $3, $4, 'problem', 'Daily live paywalled sibling', now(), 1)`,
		liveSiblingItemID, liveCourseID, liveTopicID, problemID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.paywalls (ref_type, ref_id, preview)
values ('item', $1, true)`, liveSiblingItemID); err != nil {
		t.Fatal(err)
	}

	repository.SetFreeSet(nil)
	positional, err = repository.FreeDailyPool(ctx, maxDailyPoolSize)
	if err != nil {
		t.Fatal(err)
	}
	if containsDailyItem(positional, liveItemID) {
		t.Fatalf("positional pool included live item despite live sibling paywall: %v", positional)
	}
	repository.SetFreeSet(stubFreeSet{active: true, ids: []string{liveItemID, liveItemID}})
	curated, err = repository.FreeDailyPool(ctx, maxDailyPoolSize)
	if err != nil {
		t.Fatal(err)
	}
	if containsDailyItem(curated, liveItemID) {
		t.Fatalf("curated pool included live item despite live sibling paywall: %v", curated)
	}
}

func containsDailyItem(items []string, wanted string) bool {
	for _, item := range items {
		if item == wanted {
			return true
		}
	}
	return false
}
