//go:build integration

package profile

import (
	"context"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// ProfileWithAuthFields must answer exactly what ProfileByID + SessionEpoch
// did, plus the grant and verification columns, in one query.
func TestProfileWithAuthFieldsMatchesTheSeparateReads(t *testing.T) {
	ctx, repo, pool := profileTestRepo(t)
	var id string
	if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, avatar_seed, is_anonymous, session_epoch, email_verified_at)
values ('Auth fields probe', 'probe', false, 4, now())
returning id::text`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role, granted_modules)
values ($1::uuid, 'admin', '{"content":"manage"}'::jsonb)`, id); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = pool.Exec(ctx, `delete from identity.users where id = $1::uuid`, id) })

	got, fields, err := repo.ProfileWithAuthFields(ctx, id)
	if err != nil || got == nil {
		t.Fatalf("ProfileWithAuthFields = %v, %v", got, err)
	}
	want, err := repo.ProfileByID(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("profile = %+v, want %+v", got, want)
	}
	epoch, err := repo.SessionEpoch(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	if fields.SessionEpoch != epoch || epoch != 4 {
		t.Fatalf("session epoch = %d, separate read = %d, want 4", fields.SessionEpoch, epoch)
	}
	if string(fields.AdminModules) != `{"content": "manage"}` || fields.EmailVerifiedAt == nil {
		t.Fatalf("auth fields = %s, verified %v", fields.AdminModules, fields.EmailVerifiedAt)
	}

	missing, fields, err := repo.ProfileWithAuthFields(ctx, "00000000-0000-4000-8000-00000000f00d")
	if err != nil || missing != nil || fields.SessionEpoch != 0 {
		t.Fatalf("missing row = %v, %+v, %v; want nil profile, zero fields", missing, fields, err)
	}
}

func profileTestRepo(t *testing.T) (context.Context, *Repository, *pgxpool.Pool) {
	t.Helper()
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	t.Cleanup(cancel)
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return ctx, newOwnedRepository(t, pool), pool
}
