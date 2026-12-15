//go:build integration

package interview

import (
	"context"
	"errors"
	"os"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The interview_boards and board_guests caps used to be a count followed by a
// separate write, so parallel creates, reopens or approvals each saw a free
// slot. The count and the write now share one transaction under a lock across
// direct creates, reopens and booking provisioning.
func TestBoardCapsHoldUnderParallelWrites(t *testing.T) {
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
			insert into public.profiles (display_name, is_anonymous)
			values ($1, false)
			returning id::text`, name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(ctx, `delete from public.interview_participants where profile_id = $1::uuid`, id)
			_, _ = pool.Exec(ctx, `delete from crm_ops.appointments where owner_profile_id = $1::uuid`, id)
			_, _ = pool.Exec(ctx, `delete from crm_ops.calendly_event_types where owner_profile_id = $1::uuid`, id)
			_, _ = pool.Exec(ctx, `delete from public.interview_sessions where owner_profile_id = $1::uuid`, id)
			_, _ = pool.Exec(ctx, `delete from public.profiles where id = $1::uuid`, id)
		})
		return id
	}
	ownerID := newProfile("Board cap owner")
	repo := NewRepository(database.NewDB(pool))
	parallel := func(n int, fn func() error) (admitted, refused int) {
		var (
			wg sync.WaitGroup
			mu sync.Mutex
		)
		for range n {
			wg.Add(1)
			go func() {
				defer wg.Done()
				err := fn()
				mu.Lock()
				defer mu.Unlock()
				switch {
				case errors.Is(err, ErrBoardLimitReached), errors.Is(err, ErrGuestLimitReached):
					refused++
				case err != nil:
					t.Error(err)
				default:
					admitted++
				}
			}()
		}
		wg.Wait()
		return admitted, refused
	}
	activeBoards := func() int {
		n, err := repo.CountActiveInterviewBoards(ctx, ownerID)
		if err != nil {
			t.Fatal(err)
		}
		return n
	}

	const boards = 1
	var first *InterviewSession
	var firstMu sync.Mutex
	if admitted, refused := parallel(6, func() error {
		session, err := repo.CreateInterviewSessionWithinLimit(ctx, ownerID, "Race", "interview", boards)
		if err == nil {
			firstMu.Lock()
			first = session
			firstMu.Unlock()
		}
		return err
	}); admitted != boards || refused != 6-boards || activeBoards() != boards {
		t.Fatalf("creates admitted=%d refused=%d active=%d, want %d board", admitted, refused, activeBoards(), boards)
	}

	// A new booking needs the same slot as a manually created board.
	var eventTypeID, bookingID string
	if err := pool.QueryRow(ctx, `
		insert into crm_ops.calendly_event_types (owner_profile_id, public_token, title, kind)
		values ($1::uuid, 'board-cap-' || $1::text, 'Booked interview', 'interview')
		returning id::text`, ownerID).Scan(&eventTypeID); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
		insert into crm_ops.appointments (
		  booking_origin, event_type_id, owner_profile_id, appointment_start, appointment_end, manage_token, status
		) values (
		  'calendly', $1::uuid, $2::uuid, now() + interval '7 days', now() + interval '7 days 1 hour',
		  'board-cap-manage-' || $2::text, 'confirmed'
		) returning id::text`, eventTypeID, ownerID).Scan(&bookingID); err != nil {
		t.Fatal(err)
	}
	provision := func() error {
		return repo.withTxConn(ctx, func(tx pgx.Tx) error {
			_, err := ProvisionBookingBoard(ctx, tx, bookingID, ownerID, "Booked", boards)
			return err
		})
	}
	if err := provision(); !errors.Is(err, ErrBoardLimitReached) {
		t.Fatalf("full host booked another board: %v", err)
	}

	// Ending frees the slot; a parallel reopen and create may not both take it.
	if _, ok, err := repo.EndInterviewSession(ctx, first.ID, ownerID); err != nil || !ok {
		t.Fatalf("end: ok=%v err=%v", ok, err)
	}
	var (
		race        sync.WaitGroup
		reopenErr   error
		replacement error
	)
	race.Add(2)
	go func() {
		defer race.Done()
		_, _, reopenErr = repo.ReopenInterviewSessionWithinLimit(ctx, first.ID, ownerID, boards)
	}()
	go func() {
		defer race.Done()
		replacement = provision()
	}()
	race.Wait()
	if (reopenErr == nil) == (replacement == nil) || activeBoards() != boards {
		t.Fatalf("reopen=%v booking=%v active=%d: exactly one may take the freed slot", reopenErr, replacement, activeBoards())
	}

	// Guests: one seat, four parallel approvals.
	board, err := repo.CreateInterviewSession(ctx, ownerID, "Guests", "interview")
	if err != nil {
		t.Fatal(err)
	}
	guests := make([]string, 4)
	for i := range guests {
		guests[i] = newProfile("Board cap guest")
		if _, err := repo.UpsertJoinRequest(ctx, board.ID, guests[i], "Guest"); err != nil {
			t.Fatal(err)
		}
	}
	const seats = 1
	next := make(chan string, len(guests))
	for _, guest := range guests {
		next <- guest
	}
	if admitted, refused := parallel(len(guests), func() error {
		_, found, err := repo.ApproveParticipantWithinLimit(ctx, board.ID, <-next, seats)
		if err == nil && !found {
			return errors.New("join request missing")
		}
		return err
	}); admitted != seats || refused != len(guests)-seats {
		t.Fatalf("approvals admitted=%d refused=%d, want %d seat", admitted, refused, seats)
	}
	var approved string
	if err := pool.QueryRow(ctx, `
		select profile_id::text from public.interview_participants
		where session_id = $1::uuid and admission_status = 'approved' and role <> 'host'`, board.ID).Scan(&approved); err != nil {
		t.Fatal(err)
	}
	if _, found, err := repo.ApproveParticipantWithinLimit(ctx, board.ID, approved, seats); err != nil || !found {
		t.Fatalf("re-approving the seated guest: found=%v err=%v", found, err)
	}
}
