//go:build integration

package app

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Ungated published Easy rooms remain public (both inside and outside the
// 24-step Free Practice Plan), while Pro rooms keep the premium_content wall.
func TestArcadeMemoryRoomsOpenUngatedPublishedProblemsForFreeAndGuests(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		url = strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	}
	if url == "" {
		t.Skip("DATABASE_URL / TEST_DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("RUN_CONTENT_SEED", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled arcade service")
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	curatedIDs := queryStrings(t, svc, `
select pti.item_id from public.plan_template_items pti
join public.plan_templates pt on pt.id = pti.template_id and pt.is_free_set
order by pti.position`)
	if len(curatedIDs) == 0 {
		t.Fatal("the seeded database has no Free Practice Plan steps")
	}
	uncuratedIDs := queryStrings(t, svc, `
select i.id from public.items i
where i.kind = 'problem' and i.published_at is not null and i.archived_at is null
  and i.problem_id is not null
  and not exists (
    select 1 from public.plan_template_items pti
    join public.plan_templates pt on pt.id = pti.template_id and pt.is_free_set
    where pti.item_id = i.id)
  and not exists (
    select 1 from billing.paywalls pw
    where pw.ref_type = 'problem' and pw.ref_id = i.problem_id
      and pw.required_entitlement = 'premium_content')
order by i.id
limit 60`)
	if len(uncuratedIDs) == 0 {
		t.Fatal("expected ungated published problems outside the curated free set")
	}

	email := fmt.Sprintf("rooms-%d@example.com", time.Now().UnixNano())
	client, _ := newSignedInClient(t, ts.URL, email, "Room Learner")
	guest := newGuestClient(t, ts.URL)

	served := 0
	for _, id := range uncuratedIDs {
		for _, viewer := range []*http.Client{client, guest} {
			r := doJSON(t, ts.URL, http.MethodGet, "/api/learn/memory-rooms/"+id, viewer, "")
			if r.status == http.StatusOK {
				served++
			}
			if r.status != http.StatusOK && r.status != http.StatusNotFound {
				t.Fatalf("ungated published uncurated room %q: status %d", id, r.status)
			}
		}
	}
	if served == 0 {
		t.Fatal("no published room outside the historical free set was served")
	}
	for _, id := range curatedIDs {
		r := doJSON(t, ts.URL, http.MethodGet, "/api/learn/memory-rooms/"+id, client, "")
		if r.status != http.StatusOK && r.status != http.StatusNotFound {
			t.Fatalf("open curated room %q: status %d", id, r.status)
		}
	}

	walledIDs := queryStrings(t, svc, `
select i.id from public.items i
join public.problems p on p.id = i.problem_id
where i.kind = 'problem' and i.published_at is not null and i.archived_at is null
  and lower(p.difficulty) <> 'easy'
  and exists (
    select 1 from billing.paywalls pw
    where pw.ref_type = 'problem' and pw.ref_id = i.problem_id
      and pw.required_entitlement = 'premium_content')
order by i.id
limit 10`)
	if len(walledIDs) == 0 {
		t.Fatal("expected gated non-Easy problems in seeded database")
	}
	for _, id := range walledIDs {
		for _, viewer := range []*http.Client{client, guest} {
			r := doJSON(t, ts.URL, http.MethodGet, "/api/learn/memory-rooms/"+id, viewer, "")
			if r.status == http.StatusOK {
				t.Fatalf("non-Easy gated room %q opened without Pro: status %d", id, r.status)
			}
		}
	}
}

func queryStrings(t *testing.T, svc *Service, query string, args ...any) []string {
	t.Helper()
	rows, err := svc.Database().Pool().Query(context.Background(), query, args...)
	if err != nil {
		t.Fatalf("query: %v", err)
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var s string
		if err := rows.Scan(&s); err != nil {
			t.Fatalf("scan: %v", err)
		}
		out = append(out, s)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("rows: %v", err)
	}
	return out
}
