package interview

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// EngagementSessionMetric holds study or interview session aggregates for engagement reports.
type EngagementSessionMetric struct {
	Purpose               string
	Created               int
	Ended                 int
	SessionsJoined        int
	UniqueParticipants    int
	SessionsWithTwoOrMore int
	RepeatParticipants    int
	AverageEndedMinutes   float64
}

// EngagementSessionMetricsQuery aggregates study and interview session metrics
// in [from, to), excluding owners and participants in testProfileIDs.
func EngagementSessionMetricsQuery(
	ctx context.Context,
	q database.DBTX,
	testProfileIDs []string,
	from, to time.Time,
) ([]EngagementSessionMetric, error) {
	if testProfileIDs == nil {
		testProfileIDs = []string{}
	}
	rows, err := q.Query(ctx, `
with collab_sessions as (
  select s.id, s.purpose, s.created_at, s.ended_at
  from public.interview_sessions s
  where not (s.owner_profile_id = any($3::uuid[])) and s.created_at < $2
), joined as (
  select s.purpose, p.session_id, p.profile_id, p.first_joined_at
  from collab_sessions s
  join public.interview_participants p on p.session_id = s.id
  where not (p.profile_id = any($3::uuid[]))
    and p.admission_status = 'approved'
    and p.first_joined_at >= $1 and p.first_joined_at < $2
), repeaters as (
  select purpose, count(*)::int n from (
    select purpose, profile_id from joined group by purpose, profile_id
    having count(distinct session_id) > 1
  ) x group by purpose
), paired as (
  select purpose, count(*)::int n from (
    select purpose, session_id from joined group by purpose, session_id
    having count(distinct profile_id) >= 2
  ) x group by purpose
), session_stats as (
  select purpose,
    count(*) filter (where created_at >= $1 and created_at < $2)::int created,
    count(*) filter (where ended_at >= $1 and ended_at < $2)::int ended,
    coalesce(avg(extract(epoch from ended_at-created_at)/60)
      filter (where ended_at >= $1 and ended_at < $2), 0)::float8 average_minutes
  from collab_sessions group by purpose
), joined_stats as (
  select purpose, count(distinct session_id)::int sessions_joined,
    count(distinct profile_id)::int participants
  from joined group by purpose
)
select kind.purpose,
 coalesce(ss.created,0), coalesce(ss.ended,0),
 coalesce(js.sessions_joined,0), coalesce(js.participants,0),
 coalesce(paired.n,0), coalesce(repeaters.n,0), coalesce(ss.average_minutes,0)
from (values ('study'),('interview')) kind(purpose)
left join session_stats ss on ss.purpose = kind.purpose
left join joined_stats js on js.purpose = kind.purpose
left join paired on paired.purpose = kind.purpose
left join repeaters on repeaters.purpose = kind.purpose`, from, to, testProfileIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementSessionMetric{}
	for rows.Next() {
		var m EngagementSessionMetric
		if err := rows.Scan(&m.Purpose, &m.Created, &m.Ended, &m.SessionsJoined, &m.UniqueParticipants,
			&m.SessionsWithTwoOrMore, &m.RepeatParticipants, &m.AverageEndedMinutes); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}
