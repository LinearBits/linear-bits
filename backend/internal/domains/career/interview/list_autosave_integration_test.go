//go:build integration

package interview

import (
	"context"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The hub list shipped every board's whole brief (up to 256 KiB) for up to 200
// rows, and each autosave got the whole row, board included, back from its
// UPDATE. The list now carries only the brief's list fields, and an access-only
// write returns the access columns.
func TestInterviewListAndAutosaveSkipHeavyColumns(t *testing.T) {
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
		values ('List summary owner', false)
		returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.interview_sessions where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	repo := NewRepository(database.NewDB(pool))
	session, err := repo.CreateInterviewSession(ctx, ownerID, "Loop", "interview")
	if err != nil {
		t.Fatal(err)
	}
	brief, _ := json.Marshal(map[string]any{
		"candidate": "Ada", "role": "Engineer", "objective": strings.Repeat("o", 64<<10),
	})
	if _, ok, err := repo.UpdateInterviewSession(ctx, session.ID, ownerID, InterviewPatch{Brief: brief}); err != nil || !ok {
		t.Fatalf("seed brief: ok=%v err=%v", ok, err)
	}

	list, total, err := repo.ListInterviewSessions(ctx, ownerID, false, 10, 0)
	if err != nil || total != 1 || len(list) != 1 {
		t.Fatalf("list: total=%d rows=%d err=%v", total, len(list), err)
	}
	var summary map[string]string
	if err := json.Unmarshal(list[0].Brief, &summary); err != nil {
		t.Fatalf("summary brief %s: %v", list[0].Brief, err)
	}
	if len(summary) != 2 || summary["candidate"] != "Ada" || summary["role"] != "Engineer" {
		t.Fatalf("summary brief = %s, want only candidate and role", list[0].Brief)
	}

	full, err := repo.GetInterviewSession(ctx, session.ID)
	if err != nil || full == nil {
		t.Fatalf("get: %v", err)
	}
	saved, ok, err := repo.UpdateInterviewSession(ctx, session.ID, ownerID, InterviewPatch{
		Canvas:            json.RawMessage(`{"nodes":[{"id":"n1"}]}`),
		ExpectedUpdatedAt: &full.UpdatedAt,
		AccessOnly:        true,
	})
	if err != nil || !ok {
		t.Fatalf("access-only autosave: ok=%v err=%v", ok, err)
	}
	if saved.Canvas != nil || saved.Brief != nil || saved.OwnerProfileID == nil || *saved.OwnerProfileID != ownerID ||
		!saved.UpdatedAt.After(full.UpdatedAt) {
		t.Fatalf("access-only autosave returned %+v", saved)
	}
	// The returned version is the one the next versioned write must name.
	if _, ok, err := repo.UpdateInterviewSession(ctx, session.ID, ownerID, InterviewPatch{
		Canvas: json.RawMessage(`{}`), ExpectedUpdatedAt: &full.UpdatedAt, AccessOnly: true,
	}); err != nil || ok {
		t.Fatalf("stale version landed: ok=%v err=%v", ok, err)
	}
	if _, ok, err := repo.UpdateInterviewSession(ctx, session.ID, ownerID, InterviewPatch{
		Canvas: json.RawMessage(`{}`), ExpectedUpdatedAt: &saved.UpdatedAt, AccessOnly: true,
	}); err != nil || !ok {
		t.Fatalf("current version refused: ok=%v err=%v", ok, err)
	}
}
