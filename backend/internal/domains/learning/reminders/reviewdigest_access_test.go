package reminders

import (
	"os"
	"strings"
	"testing"
)

func TestReviewDigestSignalCountsOnlyAccessiblePublishedReviews(t *testing.T) {
	catalogBytes, err := os.ReadFile("../content/ownership_catalog_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	catalog := strings.ToLower(string(catalogBytes))
	for _, required := range []string{
		"join public.problems problem",
		"problem.archived_at is null",
		"join public.courses course",
		"course.archived_at is null",
		"left join public.topics topic",
		"topic.archived_at is null",
		"i.published_at is not null",
		"i.archived_at is null",
		"i.id = any($3::text[])",
		"when 'memory-house:two-pointers' then 'two-sum-sorted'",
	} {
		if !strings.Contains(catalog, required) {
			t.Errorf("catalog review access query missing guard %q", required)
		}
	}

	authBytes, err := os.ReadFile("../../identity/auth/ownership_learning_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	authSQL := strings.ToLower(string(authBytes))
	for _, required := range []string{
		"sc.key = 'freeaccess'",
		"'templateid', 'free-practice'",
		"'keepstarterproblems', false",
	} {
		if !strings.Contains(authSQL, required) {
			t.Errorf("auth freeAccess query missing guard %q", required)
		}
	}

	storeBytes, err := os.ReadFile("reviewdigest_store.go")
	if err != nil {
		t.Fatal(err)
	}
	store := strings.ToLower(string(storeBytes))
	if strings.Contains(store, "select count(*) from public.review_schedule") {
		t.Fatal("review digest counts raw review_schedule rows without an access filter")
	}
}
