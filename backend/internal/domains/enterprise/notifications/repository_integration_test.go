//go:build integration

package notifications

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/dbtest"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPreferenceBatchTransaction(t *testing.T) {
	ctx := context.Background()
	config := dbtest.ScratchConfig(t, "notification_preferences_test")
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
		INSERT INTO public.profiles (id, email, display_name, is_anonymous)
		VALUES ($1::uuid, 'preferences-one@example.com', 'Preferences One', false),
		       ($2::uuid, 'preferences-two@example.com', 'Preferences Two', false)`, profileID, otherProfileID); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool))
	baseline := Preference{Event: "ticket.replied", Channel: "email", Cadence: "daily", Enabled: true}
	for _, id := range []string{profileID, otherProfileID} {
		if _, err := repo.UpsertPreference(ctx, id, baseline); err != nil {
			t.Fatal(err)
		}
	}
	before, err := repo.ListPreferences(ctx, profileID)
	if err != nil {
		t.Fatal(err)
	}
	otherBefore, err := repo.ListPreferences(ctx, otherProfileID)
	if err != nil {
		t.Fatal(err)
	}

	for _, first := range []Preference{
		{Event: "ticket.replied", Channel: "email", Cadence: "weekly"},
		{Event: "course.completed", Channel: "email"},
	} {
		t.Run(first.Event, func(t *testing.T) {
			out, err := repo.UpsertPreferences(ctx, profileID, []Preference{
				first, {Event: "invalid.channel", Channel: "fax"},
			})
			if err == nil || out != nil {
				t.Fatalf("failed batch returned preferences=%+v, error=%v", out, err)
			}
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "23514" || pgErr.ConstraintName != "notification_preferences_channel_check" {
				t.Fatalf("expected the second row's channel constraint to fail, got %v", err)
			}
			after, err := repo.ListPreferences(ctx, profileID)
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(after, before) {
				t.Fatalf("failed batch changed preferences: before=%+v after=%+v", before, after)
			}
		})
	}

	saved, err := repo.UpsertPreferences(ctx, profileID, []Preference{
		{Event: " ticket.replied ", Workspace: " ALL ", Channel: " EMAIL ", Cadence: " WEEKLY ", Timezone: " America/Chicago ", Enabled: true},
		{Event: "ticket.replied", Channel: "email", Cadence: "off", Enabled: false},
		{Event: " course.completed ", Enabled: true},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(saved) != 3 || saved[0].ID != before[0].ID || saved[1].ID != before[0].ID ||
		saved[0].Cadence != "weekly" || saved[0].Timezone != "America/Chicago" ||
		saved[1].Enabled || saved[1].Cadence != "off" || saved[1].Timezone != "UTC" ||
		saved[2].Event != "course.completed" || saved[2].Workspace != "all" || saved[2].Channel != "in_app" {
		t.Fatalf("saved preferences = %+v", saved)
	}
	after, err := repo.ListPreferences(ctx, profileID)
	if err != nil {
		t.Fatal(err)
	}
	if len(after) != 2 || after[0].Event != "course.completed" || after[1].Cadence != "off" || after[1].Enabled {
		t.Fatalf("committed preferences = %+v", after)
	}
	otherAfter, err := repo.ListPreferences(ctx, otherProfileID)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(otherAfter, otherBefore) {
		t.Fatalf("batch changed another profile: before=%+v after=%+v", otherBefore, otherAfter)
	}
}
