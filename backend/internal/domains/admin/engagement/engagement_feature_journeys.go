package engagement

import (
	"context"
	"fmt"
	"sort"
	"time"
)

type engagementFeatureJourney struct {
	Name                string `json:"name"`
	Contexts            int    `json:"contexts"`
	ProblemLinked       int    `json:"problemLinked"`
	LaterAttempts       int    `json:"laterAttempts"`
	LaterVerifiedSolves int    `json:"laterVerifiedSolves"`
	ReturningUsers      int    `json:"returningUsers"`
	CompletedContexts   int    `json:"completedContexts"`
}

type engagementFeatureResource struct {
	Name              string `json:"name"`
	Context           string `json:"context"`
	Action            string `json:"action"`
	ContentID         string `json:"contentId"`
	Uses              int    `json:"uses"`
	Users             int    `json:"users"`
	LaterProblemUsers int    `json:"laterProblemUsers"`
	LaterRunUsers     int    `json:"laterRunUsers"`
}

func (h *Handler) queryEngagementFeatureJourneys(ctx context.Context, w engagementWindow, out *engagementReport) error {
	if err := h.requirePort("learning", h.ports.Learning != nil); err != nil {
		return err
	}
	testIDs, _, err := h.loadTestProfileIDs(ctx)
	if err != nil {
		return fmt.Errorf("feature journeys test profiles: %w", err)
	}
	patternProblemIDs, err := h.loadPatternProblemIDs(ctx, w.Pattern)
	if err != nil {
		return fmt.Errorf("feature journeys pattern catalog: %w", err)
	}
	pool := h.db.Pool()
	rows, err := pool.Query(ctx, `
with first_use as (
  select e.profile_id,e.session_id,e.name,e.problem_id,e.room_id,e.content_id,
         min(e.created_at) used_at
  from platform.product_engagement_events e
  where e.created_at >= $1 and e.created_at < $2
    and e.name in ('room_opened','animation_started','dojo_started','similarity_opened',
      'explanation_requested','room_3d_activated','library_viewed','big_o_viewed','alphabet_viewed')
    and ($3='' or e.problem_id=$3)
    and ($4='' or e.pattern=$4 or e.problem_id = any($6::text[]))
    and ($5='' or e.plan_id=$5)
  group by e.profile_id,e.session_id,e.name,e.problem_id,e.room_id,e.content_id
)
select f.profile_id::text, f.session_id::text, f.name, f.problem_id, f.used_at,
  exists (select 1 from platform.product_engagement_events e
    where e.profile_id=f.profile_id and e.name='editor_action' and e.action in ('run','submit')
      and e.created_at > f.used_at and e.created_at < $2
      and ((f.problem_id<>'' and e.problem_id=f.problem_id and e.created_at < f.used_at+interval '7 days')
        or (f.problem_id='' and e.session_id=f.session_id and e.created_at < f.used_at+interval '1 hour'))) attempted,
  exists (select 1 from platform.product_engagement_events e
    where e.profile_id=f.profile_id and e.session_id=f.session_id
      and e.name=case when f.name='animation_started' then 'animation_completed'
                      when f.name='dojo_started' then 'dojo_completed' else '' end
      and (f.problem_id='' or e.problem_id=f.problem_id)
      and e.created_at >= f.used_at and e.created_at < $2) completed
from first_use f`, w.From, w.To, w.ProblemID, w.Pattern, w.PlanID, patternProblemIDs)
	if err != nil {
		return fmt.Errorf("feature follow-up journeys: %w", err)
	}
	type useRow struct {
		profileID, sessionID, name, problemID string
		usedAt                                time.Time
		attempted, completed                  bool
	}
	uses := []useRow{}
	idSet := map[string]bool{}
	for rows.Next() {
		var r useRow
		if err = rows.Scan(&r.profileID, &r.sessionID, &r.name, &r.problemID, &r.usedAt, &r.attempted, &r.completed); err != nil {
			break
		}
		uses = append(uses, r)
		idSet[r.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("feature follow-up journeys: %w", err)
	}
	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return fmt.Errorf("feature follow-up profiles: %w", err)
	}
	solves, err := h.ports.Learning.VerifiedSolves(ctx, testIDs, w.From, w.To, w.ProblemID)
	if err != nil {
		return fmt.Errorf("feature follow-up solves: %w", err)
	}
	type solveKey struct{ profileID, problemID string }
	solveTimes := map[solveKey][]time.Time{}
	for _, s := range solves {
		k := solveKey{s.ProfileID, s.ProblemID}
		solveTimes[k] = append(solveTimes[k], s.ConsumedAt)
	}
	byName := map[string]*engagementFeatureJourney{}
	sessionsByNameUser := map[string]map[string]map[string]bool{}
	for _, r := range uses {
		m, ok := meta[r.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		j := byName[r.name]
		if j == nil {
			j = &engagementFeatureJourney{Name: r.name}
			byName[r.name] = j
			sessionsByNameUser[r.name] = map[string]map[string]bool{}
		}
		j.Contexts++
		if r.problemID != "" {
			j.ProblemLinked++
		}
		if r.attempted {
			j.LaterAttempts++
		}
		if r.completed {
			j.CompletedContexts++
		}
		if r.problemID != "" {
			end := r.usedAt.Add(7 * 24 * time.Hour)
			if w.To.Before(end) {
				end = w.To
			}
			for _, at := range solveTimes[solveKey{r.profileID, r.problemID}] {
				if at.After(r.usedAt) && at.Before(end) {
					j.LaterVerifiedSolves++
					break
				}
			}
		}
		if sessionsByNameUser[r.name][r.profileID] == nil {
			sessionsByNameUser[r.name][r.profileID] = map[string]bool{}
		}
		sessionsByNameUser[r.name][r.profileID][r.sessionID] = true
	}
	for name, j := range byName {
		for _, sessSet := range sessionsByNameUser[name] {
			if len(sessSet) > 1 {
				j.ReturningUsers++
			}
		}
		out.FeatureJourneys = append(out.FeatureJourneys, *j)
	}
	sort.Slice(out.FeatureJourneys, func(i, j int) bool {
		a, b := out.FeatureJourneys[i], out.FeatureJourneys[j]
		if a.Contexts != b.Contexts {
			return a.Contexts > b.Contexts
		}
		return a.Name < b.Name
	})

	rows, err = pool.Query(ctx, `
select e.profile_id::text, e.name,
  case when e.name='room_3d_activated' then e.content_id else '' end context,
  e.action,
  case when e.name='room_3d_activated' then e.room_id
       when e.problem_id<>'' then e.problem_id else e.content_id end subject,
  exists (select 1 from platform.product_engagement_events next
    where next.profile_id=e.profile_id and next.session_id=e.session_id and next.name='problem_opened'
      and next.created_at>e.created_at and next.created_at<least(e.created_at+interval '1 hour',$2)) later_problem,
  exists (select 1 from platform.product_engagement_events next
    where next.profile_id=e.profile_id and next.session_id=e.session_id
      and (next.name='run_completed' or (next.name='editor_action' and next.action in ('run','submit')))
      and next.created_at>e.created_at and next.created_at<least(e.created_at+interval '1 hour',$2)) later_run
from platform.product_engagement_events e
where e.created_at >= $1 and e.created_at < $2
  and e.name in ('room_opened','animation_started','dojo_started','similarity_opened',
    'similar_problem_opened','explanation_requested','room_3d_activated',
    'library_viewed','big_o_viewed','alphabet_viewed')
  and ($3='' or e.problem_id=$3)
  and ($4='' or e.pattern=$4 or e.problem_id = any($6::text[]))
  and ($5='' or e.plan_id=$5)`, w.From, w.To, w.ProblemID, w.Pattern, w.PlanID, patternProblemIDs)
	if err != nil {
		return fmt.Errorf("feature resource popularity: %w", err)
	}
	type resEv struct {
		profileID, name, context, action, subject string
		laterProblem, laterRun                    bool
	}
	resEvents := []resEv{}
	resIDs := map[string]bool{}
	for rows.Next() {
		var r resEv
		if err = rows.Scan(&r.profileID, &r.name, &r.context, &r.action, &r.subject, &r.laterProblem, &r.laterRun); err != nil {
			break
		}
		if r.subject == "" {
			continue
		}
		resEvents = append(resEvents, r)
		resIDs[r.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("feature resource popularity: %w", err)
	}
	resMeta, err := h.loadProfileMetaMap(ctx, resIDs)
	if err != nil {
		return fmt.Errorf("feature resource profiles: %w", err)
	}
	type resKey struct{ name, context, action, subject string }
	type resAgg struct {
		uses                                 int
		users, laterProbUsers, laterRunUsers map[string]bool
	}
	counted := map[resKey]*resAgg{}
	for _, r := range resEvents {
		m, ok := resMeta[r.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		k := resKey{r.name, r.context, r.action, r.subject}
		a := counted[k]
		if a == nil {
			a = &resAgg{users: map[string]bool{}, laterProbUsers: map[string]bool{}, laterRunUsers: map[string]bool{}}
			counted[k] = a
		}
		a.uses++
		a.users[r.profileID] = true
		if r.laterProblem {
			a.laterProbUsers[r.profileID] = true
		}
		if r.laterRun {
			a.laterRunUsers[r.profileID] = true
		}
	}
	type partKey struct{ name, context, action string }
	grouped := map[partKey][]engagementFeatureResource{}
	for k, a := range counted {
		pk := partKey{k.name, k.context, k.action}
		grouped[pk] = append(grouped[pk], engagementFeatureResource{
			Name: k.name, Context: k.context, Action: k.action, ContentID: k.subject,
			Uses: a.uses, Users: len(a.users),
			LaterProblemUsers: len(a.laterProbUsers), LaterRunUsers: len(a.laterRunUsers),
		})
	}
	for _, list := range grouped {
		sort.Slice(list, func(i, j int) bool {
			if list[i].Uses != list[j].Uses {
				return list[i].Uses > list[j].Uses
			}
			return list[i].ContentID < list[j].ContentID
		})
		if len(list) > 30 {
			list = list[:30]
		}
		out.FeatureResources = append(out.FeatureResources, list...)
	}
	sort.Slice(out.FeatureResources, func(i, j int) bool {
		a, b := out.FeatureResources[i], out.FeatureResources[j]
		if a.Name != b.Name {
			return a.Name < b.Name
		}
		if a.Uses != b.Uses {
			return a.Uses > b.Uses
		}
		return a.ContentID < b.ContentID
	})
	return nil
}
