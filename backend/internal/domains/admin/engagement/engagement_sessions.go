package engagement

import (
	"context"
	"fmt"
)

type engagementSessionMetrics struct {
	Created               int     `json:"created"`
	Ended                 int     `json:"ended"`
	SessionsJoined        int     `json:"sessionsJoined"`
	UniqueParticipants    int     `json:"uniqueParticipants"`
	SessionsWithTwoOrMore int     `json:"sessionsWithTwoOrMore"`
	RepeatParticipants    int     `json:"repeatParticipants"`
	AverageEndedMinutes   float64 `json:"averageEndedMinutes"`
}

func (h *Handler) queryEngagementSessions(ctx context.Context, w engagementWindow, out *engagementReport) error {
	rows, err := h.db.Pool().Query(ctx, `
with sessions as (
  select s.id,s.purpose,s.created_at,s.ended_at
  from public.interview_sessions s join public.profiles owner on owner.id=s.owner_profile_id
  where not owner.is_test and s.created_at < $2
), joined as (
  select s.purpose,p.session_id,p.profile_id,p.first_joined_at
  from sessions s join public.interview_participants p on p.session_id=s.id
  join public.profiles member on member.id=p.profile_id and not member.is_test
  where p.admission_status='approved' and p.first_joined_at >= $1 and p.first_joined_at < $2
), repeaters as (
  select purpose,count(*)::int n from (
    select purpose,profile_id from joined group by purpose,profile_id
    having count(distinct session_id)>1
  ) x group by purpose
), paired as (
  select purpose,count(*)::int n from (
    select purpose,session_id from joined group by purpose,session_id
    having count(distinct profile_id)>=2
  ) x group by purpose
), session_stats as (
  select purpose,
    count(*) filter (where created_at >= $1 and created_at < $2)::int created,
    count(*) filter (where ended_at >= $1 and ended_at < $2)::int ended,
    coalesce(avg(extract(epoch from ended_at-created_at)/60)
      filter (where ended_at >= $1 and ended_at < $2),0)::float8 average_minutes
  from sessions group by purpose
), joined_stats as (
  select purpose,count(distinct session_id)::int sessions_joined,
    count(distinct profile_id)::int participants
  from joined group by purpose
)
select kind.purpose,
 coalesce(ss.created,0),coalesce(ss.ended,0),
 coalesce(js.sessions_joined,0),coalesce(js.participants,0),
 coalesce(paired.n,0),coalesce(repeaters.n,0),coalesce(ss.average_minutes,0)
from (values ('study'),('interview')) kind(purpose)
left join session_stats ss on ss.purpose=kind.purpose
left join joined_stats js on js.purpose=kind.purpose
left join paired on paired.purpose=kind.purpose
left join repeaters on repeaters.purpose=kind.purpose
`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("collaboration sessions: %w", err)
	}
	for rows.Next() {
		var kind string
		var x engagementSessionMetrics
		if err = rows.Scan(&kind, &x.Created, &x.Ended, &x.SessionsJoined, &x.UniqueParticipants,
			&x.SessionsWithTwoOrMore, &x.RepeatParticipants, &x.AverageEndedMinutes); err != nil {
			break
		}
		if kind == "study" {
			out.Collaboration = x
		} else {
			out.Interviews = x
		}
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("collaboration sessions: %w", err)
	}
	return nil
}
