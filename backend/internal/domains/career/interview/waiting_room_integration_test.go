//go:build integration

package interview

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func waitingRoomRepo(t *testing.T) (*Repository, *pgxpool.Pool) {
	t.Helper()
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
	return NewRepository(database.NewDB(pool)), pool
}

func newWaitingRoomProfile(t *testing.T, pool *pgxpool.Pool, name string) string {
	t.Helper()
	var id string
	if err := pool.QueryRow(context.Background(), `
		insert into public.profiles (display_name, is_anonymous) values ($1, true)
		returning id::text`, name).Scan(&id); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, id)
	})
	return id
}

// Every PATCH answers with the version it replaced, read under the row lock,
// on both the access-only and the full path, with or without a room move.
func TestUpdateReturnsTheVersionItReplaced(t *testing.T) {
	repo, pool := waitingRoomRepo(t)
	ctx := context.Background()
	owner := newWaitingRoomProfile(t, pool, "Version owner")
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.interview_sessions where owner_profile_id = $1::uuid`, owner)
	})
	session, err := repo.CreateInterviewSession(ctx, owner, "Versions", "interview")
	if err != nil {
		t.Fatal(err)
	}
	before := session.UpdatedAt
	saved, ok, err := repo.UpdateInterviewSession(ctx, session.ID, owner, InterviewPatch{
		Canvas: json.RawMessage(`{"nodes":[]}`), AccessOnly: true,
	})
	if err != nil || !ok {
		t.Fatalf("access-only: ok=%v err=%v", ok, err)
	}
	if saved.PreviousUpdatedAt == nil || !saved.PreviousUpdatedAt.Equal(before) || !saved.UpdatedAt.After(before) {
		t.Fatalf("access-only answer prev=%v updated=%v, want prev %v", saved.PreviousUpdatedAt, saved.UpdatedAt, before)
	}
	if saved.PreviousRoomCode != nil {
		t.Fatalf("a patch that did not move the room reported previous room %q", *saved.PreviousRoomCode)
	}
	notes := "n"
	full, ok, err := repo.UpdateInterviewSession(ctx, session.ID, owner, InterviewPatch{Notes: &notes})
	if err != nil || !ok {
		t.Fatalf("full: ok=%v err=%v", ok, err)
	}
	if full.PreviousUpdatedAt == nil || !full.PreviousUpdatedAt.Equal(saved.UpdatedAt) || full.Notes != "n" {
		t.Fatalf("full answer prev=%v notes=%q, want prev %v", full.PreviousUpdatedAt, full.Notes, saved.UpdatedAt)
	}
	room := "VERSIONROOM2"
	moved, ok, err := repo.UpdateInterviewSession(ctx, session.ID, owner, InterviewPatch{RoomCode: &room, AccessOnly: true})
	if err != nil || !ok {
		t.Fatalf("room move: ok=%v err=%v", ok, err)
	}
	if moved.PreviousUpdatedAt == nil || !moved.PreviousUpdatedAt.Equal(full.UpdatedAt) || moved.PreviousRoomCode != nil {
		t.Fatalf("room move prev=%v prevRoom=%v", moved.PreviousUpdatedAt, moved.PreviousRoomCode)
	}
	// A versioned write that misses still lands nothing.
	if _, ok, err := repo.UpdateInterviewSession(ctx, session.ID, owner, InterviewPatch{
		Notes: &notes, ExpectedUpdatedAt: &before,
	}); err != nil || ok {
		t.Fatalf("stale versioned write landed: ok=%v err=%v", ok, err)
	}
}

// The waiting room takes MaxPendingJoinRequests new guests; past that a new
// guest is refused, while one already on the roster still refreshes, and a
// seat frees as soon as the host admits someone.
func TestWaitingRoomCapsNewJoinRequests(t *testing.T) {
	repo, pool := waitingRoomRepo(t)
	ctx := context.Background()
	owner := newWaitingRoomProfile(t, pool, "Cap owner")
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.interview_sessions where owner_profile_id = $1::uuid`, owner)
	})
	session, err := repo.CreateInterviewSession(ctx, owner, "Cap", "interview")
	if err != nil {
		t.Fatal(err)
	}
	guests := make([]string, 0, MaxPendingJoinRequests)
	for i := 0; i < MaxPendingJoinRequests; i++ {
		guest := newWaitingRoomProfile(t, pool, fmt.Sprintf("Guest %d", i))
		if _, err := repo.UpsertJoinRequest(ctx, session.ID, guest, "Guest"); err != nil {
			t.Fatalf("join %d: %v", i, err)
		}
		guests = append(guests, guest)
	}
	late := newWaitingRoomProfile(t, pool, "Late")
	if _, err := repo.UpsertJoinRequest(ctx, session.ID, late, "Late"); !errors.Is(err, ErrWaitingRoomFull) {
		t.Fatalf("join past the cap: err=%v, want ErrWaitingRoomFull", err)
	}
	if p, err := repo.UpsertJoinRequest(ctx, session.ID, guests[0], "Renamed"); err != nil || p == nil || p.DisplayName != "Renamed" {
		t.Fatalf("a waiting guest's refresh was refused: p=%+v err=%v", p, err)
	}

	list, counts, err := repo.ListParticipantRoster(ctx, session.ID, 10)
	if err != nil || len(list) != 10 {
		t.Fatalf("roster rows=%d err=%v, want 10", len(list), err)
	}
	if counts.Pending != MaxPendingJoinRequests || counts.Approved != 0 || counts.Kicked != 0 {
		t.Fatalf("counts = %+v", counts)
	}

	if _, ok, err := repo.UpdateParticipantAdmission(ctx, session.ID, guests[1], AdmissionApproved); err != nil || !ok {
		t.Fatalf("approve: ok=%v err=%v", ok, err)
	}
	if p, err := repo.UpsertJoinRequest(ctx, session.ID, late, "Late"); err != nil || p == nil || p.AdmissionStatus != AdmissionPending {
		t.Fatalf("join after a seat freed: p=%+v err=%v", p, err)
	}
}
