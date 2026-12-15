package database

import (
	"context"
	"fmt"
	"slices"

	"github.com/jackc/pgx/v5/pgxpool"
)

// CanonicalFreePracticeGuestTasteCount is how many leading curated Easy problems
// a signed-out visitor may practice in the Free Practice Plan (all 24).
const CanonicalFreePracticeGuestTasteCount = 24

var canonicalFreePracticeItemIDs = []string{
	"prep-arrays-two-sum",
	"valid-palindrome-core",
	"frequency-counts-core",
	"reverse-linked-list",
	"validate-parentheses-core",
	"tree-traversals",
	"binary-search",
	"climbing-stairs",
	"max-subarray-sum-k",
	"prep-arrays-max-profit-selling-stocks",
	"prep-strings-is-anagram",
	"linked-list-cycle",
	"prep-trees-get-height",
	"prep-trees-flip-tree",
	"prep-matrices-nearest-bikes",
	"prep-arrays-merge-two-sorted-arrays",
	"imp-32-generate-binary-strings",
	"imp-0-04-graph-traversal",
	"imp-0-05-has-path-from-source-to-destination",
	"insertion-sort",
	"prep-intervals-schedule-meetings",
	"prep-math-add-binary",
	"prep-streams-io-check-palindrome-in-stream",
	"prep-design-design-parking-system",
}

// CanonicalFreePracticeItemIDs returns the ordered, frozen Free launch
// manifest. Callers receive a clone so no API surface can mutate readiness's
// source of truth.
func CanonicalFreePracticeItemIDs() []string {
	return slices.Clone(canonicalFreePracticeItemIDs)
}

var canonicalFreePracticeCourseIDs = []string{
	"arrays", "backtracking", "binary-search", "design",
	"dynamic-programming", "graphs", "hash-maps",
	"intervals", "linked-lists", "math", "matrices",
	"sorting", "stacks-queues", "streams-io", "strings",
	"trees",
}

type FreePracticeContractStatus struct {
	TemplatePublished bool     `json:"templatePublished"`
	ConfigCurrent     bool     `json:"configCurrent"`
	ItemCount         int      `json:"itemCount"`
	UniqueCount       int      `json:"uniqueCount"`
	PublishedCount    int      `json:"publishedCount"`
	ItemIDs           []string `json:"itemIds"`
	CourseIDs         []string `json:"courseIds"`
	Current           bool     `json:"current"`
}

func freePracticeContractCurrent(status FreePracticeContractStatus) bool {
	return status.TemplatePublished && status.ConfigCurrent &&
		status.ItemCount == len(canonicalFreePracticeItemIDs) &&
		status.UniqueCount == len(canonicalFreePracticeItemIDs) &&
		status.PublishedCount == len(canonicalFreePracticeItemIDs) &&
		slices.Equal(status.ItemIDs, canonicalFreePracticeItemIDs) &&
		slices.Equal(status.CourseIDs, canonicalFreePracticeCourseIDs)
}

func InspectFreePracticeContract(
	ctx context.Context,
	pool *pgxpool.Pool,
) (FreePracticeContractStatus, error) {
	var status FreePracticeContractStatus
	if err := pool.QueryRow(ctx, `
select exists (
  select 1 from public.plan_templates
  where id = 'free-practice'
    and is_free_set
    and published_at is not null
    and archived_at is null
)`).Scan(&status.TemplatePublished); err != nil {
		return status, fmt.Errorf("inspect free-practice template: %w", err)
	}
	if err := pool.QueryRow(ctx, fmt.Sprintf(`
select coalesce((
  select value @> jsonb_build_object(
      'enabled', true,
      'guestTasteCount', %d,
      'templateId', 'free-practice',
      'keepStarterProblems', false
    )
    and value -> 'rules' -> 'difficulties' = '["Easy"]'::jsonb
    and coalesce(jsonb_array_length(value -> 'rules' -> 'courseIds'), 0) = 0
    and coalesce(value -> 'rules' -> 'courseDifficulties', '{}'::jsonb) = '{}'::jsonb
    and coalesce((value -> 'rules' ->> 'guestPreview')::boolean, false) = true
  from public.site_config
  where key = 'freeAccess'
), false)`, CanonicalFreePracticeGuestTasteCount)).Scan(&status.ConfigCurrent); err != nil {
		return status, fmt.Errorf("inspect free-practice config: %w", err)
	}
	if err := pool.QueryRow(ctx, `
select count(*)::int,
       count(distinct item_id)::int,
       coalesce(array_agg(item_id order by position), '{}'::text[])
from public.plan_template_items
where template_id = 'free-practice'`).Scan(
		&status.ItemCount,
		&status.UniqueCount,
		&status.ItemIDs,
	); err != nil {
		return status, fmt.Errorf("inspect free-practice items: %w", err)
	}
	if err := pool.QueryRow(ctx, `
select count(*)::int,
       coalesce(array_agg(distinct i.course_id order by i.course_id), '{}'::text[])
from public.plan_template_items pti
join public.items i
  on i.id = pti.item_id
 and i.kind = 'problem'
 and i.published_at is not null
 and i.archived_at is null
join public.problems p
  on p.id = i.problem_id
 and p.archived_at is null
join public.courses c
  on c.id = i.course_id
 and c.archived_at is null
left join public.topics t
  on t.id = i.topic_id
where pti.template_id = 'free-practice'
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))`).Scan(
		&status.PublishedCount,
		&status.CourseIDs,
	); err != nil {
		return status, fmt.Errorf("inspect free-practice published catalog: %w", err)
	}
	status.Current = freePracticeContractCurrent(status)
	return status, nil
}
