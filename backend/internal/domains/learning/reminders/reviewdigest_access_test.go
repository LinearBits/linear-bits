package reminders

import (
	"fmt"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestReviewDigestSignalCountsOnlyAccessiblePublishedReviews(t *testing.T) {
	query := strings.ToLower(reviewDigestSignalQuery)
	for _, required := range []string{
		"accessible_reviews as",
		"join public.problems problem",
		"problem.archived_at is null",
		"join public.courses course",
		"course.archived_at is null",
		"left join public.topics topic",
		"topic.archived_at is null",
		"i.published_at is not null",
		"i.archived_at is null",
		"from public.plan_template_items pti",
		"pt.id = 'free-practice'",
		"pt.is_free_set",
		"pt.published_at is not null",
		"pt.archived_at is null",
		"sc.key = 'freeaccess'",
		fmt.Sprintf(
			`sc.value @> '{"enabled":true,"guesttastecount":%d,"templateid":"free-practice","keepstarterproblems":false}'::jsonb`,
			database.CanonicalFreePracticeGuestTasteCount,
		),
		"lower(btrim(coalesce(p.plan_id, ''))) = 'pro'",
		"in ('active', 'trialing')",
		"in ('past_due', 'unpaid')",
		"p.current_period_end > $2",
		"when 'memory-house:two-pointers' then 'two-sum-sorted'",
	} {
		if !strings.Contains(query, required) {
			t.Errorf("review digest signal query missing access guard %q", required)
		}
	}
	if got := strings.Count(query, "from accessible_reviews"); got != 2 {
		t.Fatalf("review digest counts must come only from accessible_reviews; got %d references", got)
	}
	if strings.Contains(query, "select count(*) from public.review_schedule") {
		t.Fatal("review digest counts raw review_schedule rows without an access filter")
	}
}
