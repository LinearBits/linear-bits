//go:build integration

package learning

import (
	"context"
	"slices"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestActivityDayRepositoryPreservesBothLocalDatesAfterOutOfOrderWrites(t *testing.T) {
	pool := openLearningLogicTestPool(t)
	ctx := context.Background()
	const profileID = "30000000-0000-4000-8000-000000000730"
	if _, err := pool.Exec(ctx,
		`insert into public.profiles (id, email, display_name) values ($1, $2, 'Activity Days')`,
		profileID, profileID+"@example.test"); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(ctx, `delete from public.profiles where id = $1`, profileID); err != nil {
			t.Error(err)
		}
	})

	repo := TestRepository(database.NewDB(pool))
	loc := time.FixedZone("UTC-7", -7*60*60)
	earlier := time.Date(2026, time.November, 22, 6, 30, 0, 0, time.UTC)
	later := earlier.Add(2 * time.Hour)
	for _, at := range []time.Time{later, earlier} {
		if err := repo.RecordActivityDay(ctx, profileID, ActivityRecall, at); err != nil {
			t.Fatal(err)
		}
	}

	want := []time.Time{civilDay(later, loc), civilDay(earlier, loc)}
	got, err := repo.ListActivityDays(ctx, profileID, want[1], loc)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(got, want) {
		t.Fatalf("local activity days = %v, want %v", got, want)
	}
}
