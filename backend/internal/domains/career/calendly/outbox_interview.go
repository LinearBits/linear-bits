package calendly

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// endBookingInterviewTx ends the interview board provisioned for a booking in
// the cancel's own transaction, so a canceled booking never keeps a live guest
// link. Same write as interview.EndInterviewSession, keyed by booking.
func endBookingInterviewTx(ctx context.Context, tx pgx.Tx, bookingID string) ([]endedInterviewRef, error) {
	rows, err := tx.Query(ctx, endBookingInterviewSQL, bookingID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ended []endedInterviewRef
	for rows.Next() {
		var ref endedInterviewRef
		if err := rows.Scan(&ref.id, &ref.roomCode); err != nil {
			return nil, err
		}
		ended = append(ended, ref)
	}
	return ended, rows.Err()
}

const endBookingInterviewSQL = `
update public.interview_sessions s
set status = 'ended', ended_at = coalesce(s.ended_at, now()), updated_at = now()
where s.status <> 'ended'
  and (
    s.calendly_booking_id = $1::uuid::text
    or (
      s.purpose = 'interview'
      and exists (
        select 1 from crm_ops.appointments a
        where a.id = $1::uuid::text and a.interview_session_id = s.id
      )
    )
  )
returning s.id::text, coalesce(s.room_code, '')`

// EndBookingInterview is endBookingInterviewTx outside a cancel, for a board
// the worker provisioned after the booking was canceled.
func (r *Repository) EndBookingInterview(ctx context.Context, bookingID string) error {
	rows, err := r.db.Pool().Query(ctx, endBookingInterviewSQL, bookingID)
	if err != nil {
		return err
	}
	defer rows.Close()
	var ended []endedInterviewRef
	for rows.Next() {
		var ref endedInterviewRef
		if err := rows.Scan(&ref.id, &ref.roomCode); err != nil {
			return err
		}
		ended = append(ended, ref)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	r.notifyEndedInterviews(ctx, ended)
	return nil
}
