//go:build integration

package people

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Staff global search passes the typed text straight through: "%" and "_"
// must match themselves, as they do on the directory page, not every account.
func TestSearchProfilesMatchesLikeMetacharactersLiterallyPostgres(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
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
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from public.profiles where email like 'srchlike-%@example.test'`)
	}
	cleanup()
	t.Cleanup(cleanup)
	for _, email := range []string{"srchlike-a_b@example.test", "srchlike-axb@example.test"} {
		if _, err := pool.Exec(ctx, `insert into public.profiles (id, email, is_anonymous) values (gen_random_uuid(), $1, false)`, email); err != nil {
			t.Fatal(err)
		}
	}
	db := database.NewDB(pool)
	h := NewHandler(db, nil, WithProfileDirectory(TestDirectory(db)))
	for _, tc := range []struct {
		query string
		want  []string
	}{
		{"srchlike-a_b", []string{"srchlike-a_b@example.test"}},
		{"%%", nil},
	} {
		got, err := h.SearchProfiles(ctx, tc.query, 20)
		if err != nil {
			t.Fatal(err)
		}
		var emails []string
		for _, m := range got {
			if strings.HasPrefix(m.Email, "srchlike-") {
				emails = append(emails, m.Email)
			}
		}
		if strings.Join(emails, ",") != strings.Join(tc.want, ",") {
			t.Fatalf("SearchProfiles(%q) = %v, want %v", tc.query, emails, tc.want)
		}
	}
}
