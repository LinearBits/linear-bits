//go:build integration

package calendly

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Concurrent owner saves used to union (each delete missed the other's
// uncommitted inserts); they now serialize on the owner lock, and a save over
// rules changed since load is refused.
func TestOwnerReplaceRulesSerializesAndChecksExpectedRules(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Calendly rules integration', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_availability_rules where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	repo := NewRepository(database.NewDB(pool))

	monday := []RuleInput{{DayOfWeek: 1, StartMinute: 540, EndMinute: 1020}}
	tuesday := []RuleInput{{DayOfWeek: 2, StartMinute: 540, EndMinute: 1020}}
	var wg sync.WaitGroup
	for _, rules := range [][]RuleInput{monday, tuesday} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if err := repo.ReplaceRules(ctx, ownerID, rules, nil); err != nil {
				t.Error(err)
			}
		}()
	}
	wg.Wait()
	stored, err := repo.RulesForOwner(ctx, ownerID)
	if err != nil {
		t.Fatal(err)
	}
	if !sameRuleSet(stored, monday) && !sameRuleSet(stored, tuesday) {
		t.Fatalf("concurrent saves left %+v, want exactly one save's rules", stored)
	}

	stale := []RuleInput{{DayOfWeek: 5, StartMinute: 600, EndMinute: 660}}
	if err := repo.ReplaceRules(ctx, ownerID, monday, &stale); !errors.Is(err, errAvailabilityChanged) {
		t.Fatalf("stale expected rules: err=%v, want errAvailabilityChanged", err)
	}
	current := make([]RuleInput, len(stored))
	for i, rule := range stored {
		current[i] = RuleInput{DayOfWeek: rule.DayOfWeek, StartMinute: rule.StartMinute, EndMinute: rule.EndMinute}
	}
	if err := repo.ReplaceRules(ctx, ownerID, monday, &current); err != nil {
		t.Fatalf("current expected rules: %v", err)
	}
}
