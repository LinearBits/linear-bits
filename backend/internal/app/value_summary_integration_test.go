//go:build integration && !no_learn

package app

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestBillingValueStreakCountsDaysNotAnswers(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var profileID string
	if err := pool.QueryRow(ctx, `insert into identity.users (display_name, is_anonymous) values ('Value streak', false) returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from learn.learning_activity_days where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1::uuid`, profileID)
	})
	for _, insert := range []string{
		`insert into learn.learning_activity_days(profile_id,day,kind)
 select $1::uuid, current_date - n, kind from unnest(array[0,1,2,5]) n cross join unnest(array['run','recall']) kind`,
		`insert into learn.learning_activity_days(profile_id,day,kind) values ($1::uuid,current_date+1,'run')`,
	} {
		if _, err := pool.Exec(ctx, insert, profileID); err != nil {
			t.Fatal(err)
		}
	}
	metrics, err := learningValueSummaryAdapter{repo: NewLearningRepository(database.NewDB(pool))}.QueryBillingValueMetrics(ctx, profileID)
	if err != nil || metrics.BestStreakDays != 3 || metrics.ActiveDays30 != 4 {
		t.Fatalf("metrics=%+v err=%v", metrics, err)
	}
}
