package engagement

import (
	"context"
	"fmt"
	"time"
)

func (h *Handler) queryEngagementScheduling(ctx context.Context, w engagementWindow) (engagementScheduling, error) {
	var out engagementScheduling
	err := h.db.Pool().QueryRow(ctx, `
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
from crm_ops.appointments b left join public.profiles owner on owner.id=b.owner_profile_id
where b.event_type_id is not null and (owner.id is null or not owner.is_test) and b.created_at < $2`, w.From, w.To, time.Now().UTC()).Scan(
		&out.BookingsCreated, &out.BookingsCompleted, &out.BookingsDue,
		&out.BookingsCanceled, &out.NoShows, &out.UpcomingConfirmed,
		&out.UniqueKnownBookers, &out.ReturningKnownBookers,
	)
	if err != nil {
		return out, fmt.Errorf("engagement scheduling: %w", err)
	}
	return out, nil
}
