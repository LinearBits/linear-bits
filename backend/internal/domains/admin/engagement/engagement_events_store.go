package engagement

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const insertEngagementSQL = `
insert into platform.product_engagement_events (
 id, profile_id, session_id, name, section, feature, action, outcome,
 problem_id, room_id, plan_id, pattern, content_id, plan_id_at_event
) values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
on conflict (id) do nothing`

func (h *Handler) persistEngagementBatch(ctx context.Context, p *identitykit.Profile, events []engagementEventInput) error {
	if len(events) == 1 {
		in := events[0]
		_, err := h.db.Pool().Exec(ctx, insertEngagementSQL,
			in.ID, p.ID, in.SessionID, in.Name, in.Section, in.Feature, in.Action, in.Outcome,
			in.ProblemID, in.RoomID, in.PlanID, in.Pattern, in.ContentID, p.PlanID,
		)
		return err
	}
	var batch pgx.Batch
	for _, in := range events {
		batch.Queue(insertEngagementSQL,
			in.ID, p.ID, in.SessionID, in.Name, in.Section, in.Feature, in.Action, in.Outcome,
			in.ProblemID, in.RoomID, in.PlanID, in.Pattern, in.ContentID, p.PlanID,
		)
	}
	results := h.db.Pool().SendBatch(ctx, &batch)
	for range events {
		if _, err := results.Exec(); err != nil {
			_ = results.Close()
			return err
		}
	}
	return results.Close()
}
