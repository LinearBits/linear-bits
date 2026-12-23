package calendly

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// EngagementSchedulingMetrics holds booking funnel aggregates for admin engagement reports.
type EngagementSchedulingMetrics struct {
	BookingsCreated       int
	BookingsCompleted     int
	BookingsDue           int
	BookingsCanceled      int
	NoShows               int
	UpcomingConfirmed     int
	UniqueKnownBookers    int
	ReturningKnownBookers int
}

// EngagementSchedulingStats aggregates appointment metrics in [from, to) while
// excluding appointments owned by testProfileIDs.
func EngagementSchedulingStats(
	ctx context.Context,
	q database.DBTX,
	testProfileIDs []string,
	from, to, now time.Time,
) (EngagementSchedulingMetrics, error) {
	if testProfileIDs == nil {
		testProfileIDs = []string{}
	}
	var out EngagementSchedulingMetrics
	err := q.QueryRow(ctx, `
select count(*) filter (where b.created_at >= $1 and b.created_at < $2)::int,
       count(*) filter (where b.status='completed' and b.appointment_end >= $1 and b.appointment_end < $2)::int,
       count(*) filter (where b.status not in ('canceled','cancelled') and b.appointment_end >= $1 and b.appointment_end < $2 and b.appointment_end <= $3)::int,
       count(*) filter (where b.status in ('canceled','cancelled') and b.updated_at >= $1 and b.updated_at < $2)::int,
       count(*) filter (where b.status='no_show' and b.appointment_end >= $1 and b.appointment_end < $2)::int,
       count(*) filter (where b.status='confirmed' and b.appointment_start >= $3)::int,
       count(distinct b.booker_profile_id) filter (where b.created_at >= $1 and b.created_at < $2)::int,
       count(distinct b.booker_profile_id) filter (where b.created_at >= $1 and b.created_at < $2
         and exists (select 1 from crm_ops.appointments previous
           where previous.event_type_id is not null and previous.booker_profile_id=b.booker_profile_id and previous.created_at < $1))::int
from crm_ops.appointments b
where b.event_type_id is not null
  and (b.owner_profile_id is null or not (b.owner_profile_id = any($4::uuid[])))
  and b.created_at < $2`, from, to, now, testProfileIDs).Scan(
		&out.BookingsCreated, &out.BookingsCompleted, &out.BookingsDue,
		&out.BookingsCanceled, &out.NoShows, &out.UpcomingConfirmed,
		&out.UniqueKnownBookers, &out.ReturningKnownBookers,
	)
	return out, err
}
