package database

import (
	"context"
	"fmt"
	"slices"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

func currentFreePracticeFixture() FreePracticeContractStatus {
	return FreePracticeContractStatus{
		TemplatePublished: true,
		ConfigCurrent:     true,
		ItemCount:         len(canonicalFreePracticeItemIDs),
		UniqueCount:       len(canonicalFreePracticeItemIDs),
		PublishedCount:    len(canonicalFreePracticeItemIDs),
		ItemIDs:           slices.Clone(canonicalFreePracticeItemIDs),
		CourseIDs:         slices.Clone(canonicalFreePracticeCourseIDs),
	}
}

func TestFreePracticeContractRequiresExactPublishedOrderAndCoverage(t *testing.T) {
	current := currentFreePracticeFixture()
	if !freePracticeContractCurrent(current) {
		t.Fatal("canonical free-practice contract must be current")
	}
	for name, mutate := range map[string]func(*FreePracticeContractStatus){
		"template unpublished": func(s *FreePracticeContractStatus) { s.TemplatePublished = false },
		"config stale":         func(s *FreePracticeContractStatus) { s.ConfigCurrent = false },
		"missing item":         func(s *FreePracticeContractStatus) { s.ItemIDs = s.ItemIDs[:23] },
		"wrong order": func(s *FreePracticeContractStatus) {
			s.ItemIDs[0], s.ItemIDs[1] = s.ItemIDs[1], s.ItemIDs[0]
		},
		"unpublished item": func(s *FreePracticeContractStatus) { s.PublishedCount = len(canonicalFreePracticeItemIDs) - 1 },
		"missing course":   func(s *FreePracticeContractStatus) { s.CourseIDs = s.CourseIDs[:len(canonicalFreePracticeCourseIDs)-1] },
	} {
		t.Run(name, func(t *testing.T) {
			stale := currentFreePracticeFixture()
			mutate(&stale)
			if freePracticeContractCurrent(stale) {
				t.Fatalf("stale contract accepted: %+v", stale)
			}
		})
	}
}

func inspectFreePracticeContractTest(ctx context.Context, pool *pgxpool.Pool) (FreePracticeContractStatus, error) {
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
where template_id = 'free-practice'`).Scan(&status.ItemCount, &status.UniqueCount, &status.ItemIDs); err != nil {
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
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))`).Scan(&status.PublishedCount, &status.CourseIDs); err != nil {
		return status, fmt.Errorf("inspect free-practice published catalog: %w", err)
	}
	return EvaluateFreePracticeContract(status), nil
}
