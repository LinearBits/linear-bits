//go:build integration

package interview

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The SQL half of the host/guest lifecycle fixes: ending is idempotent, reopen
// and rotate send approved guests back to pending, the status-blind room lookup
// still finds an ended room, and delete only removes drafts and ended rows.
func TestInterviewLifecycleSQL(t *testing.T) {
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
	newProfile := func(name string) string {
		var id string
		if err := pool.QueryRow(ctx, `
			insert into identity.users (display_name, is_anonymous)
			values ($1, false)
			returning id::text`, name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(ctx, `delete from collab.interview_sessions where owner_profile_id = $1::uuid`, id)
			_, _ = pool.Exec(ctx, `delete from identity.users where id = $1::uuid`, id)
		})
		return id
	}
	ownerID := newProfile("Lifecycle owner")
	guestID := newProfile("Lifecycle guest")
	repo := NewRepository(database.NewDB(pool))

	session, err := repo.CreateInterviewSession(ctx, ownerID, "Loop", "interview")
	if err != nil {
		t.Fatal(err)
	}
	roomCode := "LIFECYCLEROOM1"
	session, _, err = repo.UpdateInterviewSession(ctx, session.ID, ownerID, InterviewPatch{RoomCode: &roomCode})
	if err != nil {
		t.Fatal(err)
	}
	if err := repo.RecordParticipant(ctx, session.ID, ownerID, "host"); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertJoinRequest(ctx, session.ID, guestID, "Ada"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := repo.UpdateParticipantAdmission(ctx, session.ID, guestID, AdmissionApproved); err != nil {
		t.Fatal(err)
	}

	ended, ok, err := repo.EndInterviewSession(ctx, session.ID, ownerID)
	if err != nil || !ok || ended.EndedAt == nil {
		t.Fatalf("end: ok=%v err=%v ended=%+v", ok, err, ended)
	}
	again, _, err := repo.EndInterviewSession(ctx, session.ID, ownerID)
	if err != nil || again.EndedAt == nil || !again.EndedAt.Equal(*ended.EndedAt) {
		t.Fatalf("second end moved ended_at: %v -> %v (err=%v)", ended.EndedAt, again.EndedAt, err)
	}

	byRoom, err := repo.GetInterviewSessionByRoomCodeAny(ctx, "LIFECYCLEROOM1")
	if err != nil || byRoom == nil || byRoom.Status != "ended" {
		t.Fatalf("status-blind room lookup: %+v err=%v", byRoom, err)
	}
	active, err := repo.GetInterviewSessionByRoomCode(ctx, "LIFECYCLEROOM1")
	if err != nil || active != nil {
		t.Fatalf("active-only lookup on an ended room: %+v err=%v", active, err)
	}

	reopened, ok, err := repo.ReopenInterviewSession(ctx, session.ID, ownerID)
	if err != nil || !ok || reopened.GuestToken == session.GuestToken {
		t.Fatalf("reopen: ok=%v err=%v token rotated=%v", ok, err, reopened.GuestToken != session.GuestToken)
	}
	guest, err := repo.GetParticipant(ctx, session.ID, guestID)
	if err != nil || guest == nil || guest.AdmissionStatus != AdmissionPending {
		t.Fatalf("approved guest after reopen: %+v err=%v; want pending", guest, err)
	}
	host, err := repo.GetParticipant(ctx, session.ID, ownerID)
	if err != nil || host == nil || host.AdmissionStatus != AdmissionApproved {
		t.Fatalf("host after reopen: %+v err=%v; want approved", host, err)
	}

	if _, _, err := repo.UpdateParticipantAdmission(ctx, session.ID, guestID, AdmissionApproved); err != nil {
		t.Fatal(err)
	}
	if _, _, err := repo.RotateInterviewToken(ctx, session.ID, ownerID); err != nil {
		t.Fatal(err)
	}
	guest, _ = repo.GetParticipant(ctx, session.ID, guestID)
	if guest == nil || guest.AdmissionStatus != AdmissionPending {
		t.Fatalf("approved guest after rotate: %+v; want pending", guest)
	}

	if found, err := repo.DeleteInterviewSession(ctx, session.ID, ownerID); err != nil || found {
		t.Fatalf("delete of a live room: found=%v err=%v; want refused", found, err)
	}
	if _, _, err := repo.EndInterviewSession(ctx, session.ID, ownerID); err != nil {
		t.Fatal(err)
	}
	if found, err := repo.DeleteInterviewSession(ctx, session.ID, guestID); err != nil || found {
		t.Fatalf("delete by a non-owner: found=%v err=%v", found, err)
	}
	if found, err := repo.DeleteInterviewSession(ctx, session.ID, ownerID); err != nil || !found {
		t.Fatalf("delete of an ended session: found=%v err=%v", found, err)
	}
	if gone, err := repo.GetInterviewSession(ctx, session.ID); err != nil || gone != nil {
		t.Fatalf("deleted session still readable: %+v err=%v", gone, err)
	}

	draft, err := repo.CreateInterviewSession(ctx, ownerID, "Draft", "interview")
	if err != nil {
		t.Fatal(err)
	}
	if found, err := repo.DeleteInterviewSession(ctx, draft.ID, ownerID); err != nil || !found {
		t.Fatalf("delete of a draft: found=%v err=%v", found, err)
	}
}

// The access reads collab authorization makes (one per token mint and per live
// connection per relay sweep) carry what deciding a join needs and nothing of
// the board, and the room-code one is status-blind like hub admission.
func TestInterviewSessionAccessReads(t *testing.T) {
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
		insert into identity.users (display_name, is_anonymous)
		values ('Access owner', false)
		returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from collab.interview_sessions where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1::uuid`, ownerID)
	})
	repo := NewRepository(database.NewDB(pool))
	room := "ACCESSROOM23"
	session, err := repo.CreateInterviewSession(ctx, ownerID, "Loop", "interview")
	if err != nil {
		t.Fatal(err)
	}
	locked := true
	if _, _, err := repo.UpdateInterviewSession(ctx, session.ID, ownerID, InterviewPatch{
		RoomCode:     &room,
		Canvas:       []byte(`{"nodes":[{"id":"n1"}]}`),
		CanvasLocked: &locked,
	}); err != nil {
		t.Fatal(err)
	}
	full, err := repo.GetInterviewSession(ctx, session.ID)
	if err != nil || full == nil {
		t.Fatalf("full read: %+v err=%v", full, err)
	}

	lean, err := repo.GetInterviewSessionAccess(ctx, session.ID)
	if err != nil || lean == nil {
		t.Fatalf("access read: %+v err=%v", lean, err)
	}
	if lean.ID != full.ID || *lean.OwnerProfileID != ownerID || lean.RoomCode == nil || *lean.RoomCode != room ||
		lean.Status != "active" || lean.GuestToken != full.GuestToken || lean.GuestLinkEnabled != full.GuestLinkEnabled ||
		!lean.CanvasLocked || !lean.UpdatedAt.Equal(full.UpdatedAt) {
		t.Fatalf("access read = %+v, want the access fields of %+v", lean, full)
	}
	if len(lean.Canvas) != 0 || len(lean.Brief) != 0 {
		t.Fatalf("access read carried session content: canvas=%q brief=%q", lean.Canvas, lean.Brief)
	}
	if missing, err := repo.GetInterviewSessionAccess(ctx, "00000000-0000-4000-8000-000000000000"); err != nil || missing != nil {
		t.Fatalf("missing session: %+v err=%v", missing, err)
	}

	byRoom, err := repo.GetInterviewSessionAccessByRoomCodeAny(ctx, room)
	if err != nil || byRoom == nil || byRoom.ID != session.ID || byRoom.Status != "active" {
		t.Fatalf("room lookup on a live room: %+v err=%v", byRoom, err)
	}
	if _, _, err := repo.EndInterviewSession(ctx, session.ID, ownerID); err != nil {
		t.Fatal(err)
	}
	byRoom, err = repo.GetInterviewSessionAccessByRoomCodeAny(ctx, room)
	if err != nil || byRoom == nil || byRoom.ID != session.ID || byRoom.Status != "ended" {
		t.Fatalf("room lookup on an ended room: %+v err=%v", byRoom, err)
	}
	if none, err := repo.GetInterviewSessionAccessByRoomCodeAny(ctx, "NOSUCHROOM23"); err != nil || none != nil {
		t.Fatalf("room lookup on an unbound code: %+v err=%v", none, err)
	}
}

// The version guard lives in the UPDATE: a write built on the current
// updatedAt lands, and a second one built on that same (now stale) copy
// matches no row, so the handler can answer 409 instead of overwriting.
func TestUpdateInterviewSessionVersionGuardSQL(t *testing.T) {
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
		insert into identity.users (display_name, is_anonymous)
		values ('Version owner', false)
		returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from collab.interview_sessions where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1::uuid`, ownerID)
	})
	repo := NewRepository(database.NewDB(pool))
	session, err := repo.CreateInterviewSession(ctx, ownerID, "Versioned", "interview")
	if err != nil {
		t.Fatal(err)
	}
	loaded := session.UpdatedAt
	first, second := "first", "second"
	saved, ok, err := repo.UpdateInterviewSession(ctx, session.ID, ownerID, InterviewPatch{Notes: &first, ExpectedUpdatedAt: &loaded})
	if err != nil || !ok {
		t.Fatalf("write at the loaded version: ok=%v err=%v", ok, err)
	}
	if _, ok, err := repo.UpdateInterviewSession(ctx, session.ID, ownerID, InterviewPatch{Notes: &second, ExpectedUpdatedAt: &loaded}); err != nil || ok {
		t.Fatalf("stale write: ok=%v err=%v, want no row", ok, err)
	}
	got, err := repo.GetInterviewSession(ctx, session.ID)
	if err != nil || got == nil || got.Notes != first || !got.UpdatedAt.Equal(saved.UpdatedAt) {
		t.Fatalf("stale write replaced the notes: %+v err=%v", got, err)
	}
}
