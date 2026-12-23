//go:build integration

package interview

import (
	"context"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/career/interview/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestStudyBoardPurposeRoundTrip(t *testing.T) {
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
	var ownerID string
	if err := pool.QueryRow(ctx, `
		insert into public.profiles (display_name, is_anonymous)
		values ('Study board purpose integration', false)
		returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from public.interview_sessions where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(ctx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})

	db := database.NewDB(pool)
	repo := NewRepository(db)
	study, err := repo.CreateInterviewSession(ctx, ownerID, "Graph study group", "study")
	if err != nil {
		t.Fatal(err)
	}
	interview, err := repo.CreateInterviewSession(ctx, ownerID, "Practice interview", "interview")
	if err != nil {
		t.Fatal(err)
	}
	if study.Purpose != "study" || interview.Purpose != "interview" {
		t.Fatalf("create purposes = %q, %q", study.Purpose, interview.Purpose)
	}
	loaded, err := repo.GetInterviewSession(ctx, study.ID)
	if err != nil || loaded == nil || loaded.Purpose != "study" {
		t.Fatalf("loaded study purpose = %v, error = %v", loaded, err)
	}
	guest, err := repo.GetInterviewSessionByToken(ctx, study.GuestToken)
	if err != nil || guest == nil || guest.Purpose != "study" {
		t.Fatalf("guest study purpose = %v, error = %v", guest, err)
	}
	rows, total, err := repo.ListInterviewSessions(ctx, ownerID, false, 10, 0)
	if err != nil || total != 2 || len(rows) != 2 {
		t.Fatalf("listed study and interview rows = %d/%d, error = %v", len(rows), total, err)
	}
	if rows[0].Purpose != "interview" && rows[1].Purpose != "interview" {
		t.Fatal("interview purpose missing from library")
	}
	if rows[0].Purpose != "study" && rows[1].Purpose != "study" {
		t.Fatal("study purpose missing from library")
	}
	owner, err := database.ParseUUID(ownerID)
	if err != nil {
		t.Fatal(err)
	}
	activeInterview, err := sqlcgen.New(pool).GetActiveInterviewSessionByOwner(ctx, owner)
	if err != nil || activeInterview.Purpose != "interview" {
		t.Fatalf("personal interview lookup returned %q, error = %v", activeInterview.Purpose, err)
	}
}
