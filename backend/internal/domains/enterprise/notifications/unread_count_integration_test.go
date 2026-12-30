//go:build integration

package notifications

import (
	"context"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/dbtest"
)

func TestUnreadCountMatchesTheInboxInOneRoundTrip(t *testing.T) {
	ctx := context.Background()
	config := dbtest.ScratchConfig(t, "notification_unread_test")
	trips := dbtest.CountRoundTrips(config)
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	t.Setenv("PLATFORM_ADMIN_EMAIL", "owner@linearbits.com")
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const profileID = "11111111-1111-4111-8111-111111111111"
	const otherProfileID = "22222222-2222-4222-8222-222222222222"
	if _, err := pool.Exec(ctx, `
		INSERT INTO identity.users (id, email, display_name, is_anonymous)
		VALUES ($1::uuid, 'unread-one@example.com', 'Unread One', false),
		       ($2::uuid, 'unread-two@example.com', 'Unread Two', false)`, profileID, otherProfileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO platform.notifications (profile_id, source_module, title, is_read, archived, deleted_at)
		SELECT p.id, m.source, 'n', state.is_read, state.archived, state.deleted_at
		  FROM unnest(ARRAY[$1::uuid, $2::uuid, $2::uuid]) AS p(id),
		       unnest(ARRAY['erp','learn','jobs','bookings','support','billing','collab','system']) AS m(source),
		       (VALUES (false, false, NULL::timestamptz), (true, false, NULL), (false, true, NULL), (false, false, now()))
		         AS state(is_read, archived, deleted_at)`, profileID, otherProfileID); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool))

	for _, tc := range []struct {
		source, scope string
		want          int
	}{
		{"", "", 8}, {"", "erp", 4}, {"", "jobs", 2}, {"", "learn", 6}, {"jobs", "", 1}, {" JOBS ", "learn", 0},
	} {
		unread, err := repo.CountUnread(ctx, profileID, tc.source, tc.scope)
		if err != nil {
			t.Fatal(err)
		}
		list, err := repo.List(ctx, profileID, ListFilter{SourceModule: tc.source, Scope: tc.scope, Limit: 1})
		if err != nil {
			t.Fatal(err)
		}
		if unread != tc.want || list.UnreadCount != tc.want {
			t.Errorf("source=%q scope=%q: badge=%d inbox=%d, want %d", tc.source, tc.scope, unread, list.UnreadCount, tc.want)
		}
		if list.Total != 2*tc.want || len(list.Notifications) != min(1, tc.want) {
			t.Errorf("source=%q scope=%q: total=%d page=%d, want %d and one row", tc.source, tc.scope, list.Total, len(list.Notifications), 2*tc.want)
		}
	}
	if _, err := repo.CountUnread(ctx, "not-a-profile", "", ""); err == nil {
		t.Error("counted unread rows for an invalid profile id")
	}

	if n := trips.During(func() { _, _ = repo.CountUnread(ctx, profileID, "", "jobs") }); n != 1 {
		t.Errorf("the badge made %d round trips, want 1", n)
	}
	if n := trips.During(func() { _, _ = repo.List(ctx, profileID, ListFilter{Limit: 30}) }); n != 1 {
		t.Errorf("the inbox made %d round trips, want 1", n)
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO platform.notifications (profile_id, source_module, title, is_read)
		SELECT p.id, 'learn', 'old', p.is_read
		  FROM (VALUES ($1::uuid, true), ($2::uuid, false)) AS p(id, is_read), generate_series(1, 5000)`,
		profileID, otherProfileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `ANALYZE platform.notifications`); err != nil {
		t.Fatal(err)
	}
	rows, err := pool.Query(ctx, `EXPLAIN SELECT count(*) FROM platform.notifications
		WHERE profile_id = $1::uuid AND deleted_at IS NULL AND NOT archived AND NOT is_read`, profileID)
	if err != nil {
		t.Fatal(err)
	}
	var plan strings.Builder
	for rows.Next() {
		var line string
		if err := rows.Scan(&line); err != nil {
			t.Fatal(err)
		}
		plan.WriteString(line + "\n")
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(plan.String(), "platform_notifications_profile_unread_idx") {
		t.Errorf("the badge count does not use its index:\n%s", plan.String())
	}
}
