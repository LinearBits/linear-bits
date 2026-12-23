package calendly

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// endBookingInterviewTx ends the interview board provisioned for a booking in
// the cancel's own transaction, so a canceled booking never keeps a live guest
// link. Same write as interview.EndInterviewSession, keyed by booking.
func (r *Repository) endBookingInterviewTx(ctx context.Context, tx pgx.Tx, bookingID string) ([]endedInterviewRef, error) {
	return r.endBookingInterview(ctx, tx, bookingID)
}

func (r *Repository) endBookingInterview(ctx context.Context, q database.DBTX, bookingID string) ([]endedInterviewRef, error) {
	if r == nil || r.bookingSessionEnder == nil {
		return nil, errBookingSessionEnderUnavailable
	}
	var linkedSessionID string
	err := q.QueryRow(ctx, `
select coalesce(interview_session_id::text, '')
from crm_ops.appointments
where id = $1::uuid::text`, bookingID).Scan(&linkedSessionID)
	if err != nil && !database.IsNoRows(err) {
		return nil, err
	}
	refs, err := r.bookingSessionEnder(ctx, q, bookingID, linkedSessionID)
	if err != nil {
		return nil, err
	}
	ended := make([]endedInterviewRef, 0, len(refs))
	for _, ref := range refs {
		ended = append(ended, endedInterviewRef{id: ref.ID, roomCode: ref.RoomCode})
	}
	return ended, nil
}

// EndBookingInterview is endBookingInterviewTx outside a cancel, for a board
// the worker provisioned after the booking was canceled.
func (r *Repository) EndBookingInterview(ctx context.Context, bookingID string) error {
	ended, err := r.endBookingInterview(ctx, r.db.Pool(), bookingID)
	if err != nil {
		return err
	}
	r.notifyEndedInterviews(ctx, ended)
	return nil
}
