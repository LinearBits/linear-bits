package engagement

import (
	"context"
	"fmt"
	"time"
)

type engagementCoding struct {
	Executions                              int     `json:"executions"`
	SuccessfulExecutions                    int     `json:"successfulExecutions"`
	FailedExecutions                        int     `json:"failedExecutions"`
	RunnerErrors                            int     `json:"runnerErrors"`
	UngradedExecutions                      int     `json:"ungradedExecutions"`
	UniqueRunners                           int     `json:"uniqueRunners"`
	ExecutionsPerActiveUser                 float64 `json:"executionsPerActiveUser"`
	AverageReportedAttemptsBeforeFirstSolve float64 `json:"averageReportedAttemptsBeforeFirstSolve"`
	RepeatWithoutProgressUsers              int     `json:"repeatWithoutProgressUsers"`
}

func (h *Handler) queryEngagementCodingInsights(ctx context.Context, w engagementWindow, out *engagementReport) error {
	if err := h.requirePort("learning", h.ports.Learning != nil); err != nil {
		return err
	}
	testIDs, _, err := h.loadTestProfileIDs(ctx)
	if err != nil {
		return fmt.Errorf("coding insights test profiles: %w", err)
	}
	patternProblemIDs, err := h.loadPatternProblemIDs(ctx, w.Pattern)
	if err != nil {
		return fmt.Errorf("coding insights pattern catalog: %w", err)
	}
	rows, err := h.db.Pool().Query(ctx, `
select e.profile_id::text, e.outcome
from platform.product_engagement_events e
where e.name='run_completed'
  and e.created_at >= $1 and e.created_at < $2
  and ($3='' or e.problem_id=$3)
  and ($4='' or e.pattern=$4 or e.problem_id = any($6::text[]))
  and ($5='' or e.plan_id=$5)`,
		w.From, w.To, w.ProblemID, w.Pattern, w.PlanID, patternProblemIDs)
	if err != nil {
		return fmt.Errorf("coding executions: %w", err)
	}
	type runEv struct{ profileID, outcome string }
	runs := []runEv{}
	idSet := map[string]bool{}
	for rows.Next() {
		var r runEv
		if err = rows.Scan(&r.profileID, &r.outcome); err != nil {
			break
		}
		runs = append(runs, r)
		idSet[r.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("coding executions: %w", err)
	}
	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return fmt.Errorf("coding executions profiles: %w", err)
	}
	runners := map[string]bool{}
	for _, r := range runs {
		m, ok := meta[r.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		out.Coding.Executions++
		runners[r.profileID] = true
		switch r.outcome {
		case "accepted":
			out.Coding.SuccessfulExecutions++
		case "wrong-answer", "compile-error", "runtime-error", "time-limit-exceeded":
			out.Coding.FailedExecutions++
		case "internal-error":
			out.Coding.RunnerErrors++
		case "ungraded":
			out.Coding.UngradedExecutions++
		}
	}
	out.Coding.UniqueRunners = len(runners)
	if out.Overview.ActiveUsers > 0 {
		out.Coding.ExecutionsPerActiveUser = float64(out.Coding.Executions) / float64(out.Overview.ActiveUsers)
	}

	solves, err := h.ports.Learning.VerifiedSolves(ctx, testIDs, w.From, w.To, w.ProblemID)
	if err != nil {
		return fmt.Errorf("coding attempts before solve: %w", err)
	}
	type pair struct{ profileID, problemID string }
	firstSolve := map[pair]time.Time{}
	solvesByPair := map[pair][]time.Time{}
	for _, s := range solves {
		p := pair{s.ProfileID, s.ProblemID}
		solvesByPair[p] = append(solvesByPair[p], s.ConsumedAt)
		if prev, ok := firstSolve[p]; !ok || s.ConsumedAt.Before(prev) {
			firstSolve[p] = s.ConsumedAt
		}
	}
	if len(firstSolve) > 0 {
		pIDs := make([]string, 0, len(firstSolve))
		probIDs := make([]string, 0, len(firstSolve))
		solvedAts := make([]time.Time, 0, len(firstSolve))
		for k, at := range firstSolve {
			pIDs = append(pIDs, k.profileID)
			probIDs = append(probIDs, k.problemID)
			solvedAts = append(solvedAts, at)
		}
		counts, err := h.ports.Learning.SubmissionCountsBefore(ctx, w.From, pIDs, probIDs, solvedAts)
		if err != nil {
			return fmt.Errorf("coding attempts before solve: %w", err)
		}
		if len(counts) > 0 {
			sum := 0
			for _, c := range counts {
				sum += c
			}
			out.Coding.AverageReportedAttemptsBeforeFirstSolve = float64(sum) / float64(len(counts))
		}
	}

	repRows, err := h.db.Pool().Query(ctx, `
select e.profile_id::text, e.problem_id
from platform.product_engagement_events e
where e.name='run_completed'
  and e.outcome in ('wrong-answer','compile-error','runtime-error','time-limit-exceeded')
  and e.problem_id<>'' and e.created_at >= $1 and e.created_at < $2
  and ($3='' or e.problem_id=$3)
  and ($4='' or e.pattern=$4 or e.problem_id = any($5::text[]))
  and not exists (
    select 1 from platform.product_engagement_events ok
    where ok.profile_id=e.profile_id and ok.problem_id=e.problem_id and ok.name='run_completed'
      and ok.outcome='accepted' and ok.created_at >= $1 and ok.created_at < $2
  )
group by e.profile_id, e.problem_id having count(*) >= 3`,
		w.From, w.To, w.ProblemID, w.Pattern, patternProblemIDs)
	if err != nil {
		return fmt.Errorf("coding repeated failures: %w", err)
	}
	repPairs := []pair{}
	repIDs := map[string]bool{}
	for repRows.Next() {
		var p pair
		if err = repRows.Scan(&p.profileID, &p.problemID); err != nil {
			break
		}
		repPairs = append(repPairs, p)
		repIDs[p.profileID] = true
	}
	if err == nil {
		err = repRows.Err()
	}
	repRows.Close()
	if err != nil {
		return fmt.Errorf("coding repeated failures: %w", err)
	}
	repMeta, err := h.loadProfileMetaMap(ctx, repIDs)
	if err != nil {
		return fmt.Errorf("coding repeated failures profiles: %w", err)
	}
	stuckUsers := map[string]bool{}
	for _, p := range repPairs {
		m, ok := repMeta[p.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		if len(solvesByPair[p]) > 0 {
			continue
		}
		stuckUsers[p.profileID] = true
	}
	out.Coding.RepeatWithoutProgressUsers = len(stuckUsers)

	opRows, err := h.db.Pool().Query(ctx, `
with openers as (
  select e.profile_id, e.problem_id, min(e.created_at) first_open,
         count(distinct e.session_id)::int sessions
  from platform.product_engagement_events e
  where e.name='problem_opened' and e.problem_id<>''
    and e.created_at >= $1 and e.created_at < $2
    and ($3='' or e.problem_id=$3)
    and ($4='' or e.pattern=$4 or e.problem_id = any($5::text[]))
  group by e.profile_id, e.problem_id
)
select o.profile_id::text, o.problem_id, o.first_open, o.sessions,
  exists (select 1 from platform.product_engagement_events e
    where e.profile_id=o.profile_id and e.problem_id=o.problem_id
      and e.name in ('editor_action','run_completed') and e.created_at >= o.first_open
      and e.created_at < least(o.first_open+interval '7 days',$2)) followed_event
from openers o`, w.From, w.To, w.ProblemID, w.Pattern, patternProblemIDs)
	if err != nil {
		return fmt.Errorf("coding opener journeys: %w", err)
	}
	type opener struct {
		profileID, problemID string
		firstOpen            time.Time
		sessions             int
		followedEvent        bool
	}
	openers := []opener{}
	opIDs := map[string]bool{}
	for opRows.Next() {
		var o opener
		if err = opRows.Scan(&o.profileID, &o.problemID, &o.firstOpen, &o.sessions, &o.followedEvent); err != nil {
			break
		}
		openers = append(openers, o)
		opIDs[o.profileID] = true
	}
	if err == nil {
		err = opRows.Err()
	}
	opRows.Close()
	if err != nil {
		return fmt.Errorf("coding opener journeys: %w", err)
	}
	opMeta, err := h.loadProfileMetaMap(ctx, opIDs)
	if err != nil {
		return fmt.Errorf("coding opener profiles: %w", err)
	}
	filtered := make([]opener, 0, len(openers))
	subPIDs, subProbs, subOpens := []string{}, []string{}, []time.Time{}
	for _, o := range openers {
		m, ok := opMeta[o.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		filtered = append(filtered, o)
		subPIDs = append(subPIDs, o.profileID)
		subProbs = append(subProbs, o.problemID)
		subOpens = append(subOpens, o.firstOpen)
	}
	followedSub, err := h.ports.Learning.SubmissionFollowedOpeners(ctx, w.To, subPIDs, subProbs, subOpens)
	if err != nil {
		return fmt.Errorf("coding opener submissions: %w", err)
	}
	byID := make(map[string]int, len(out.Problems))
	for i := range out.Problems {
		byID[out.Problems[i].ID] = i
	}
	maturedCutoff := w.To.Add(-7 * 24 * time.Hour)
	for i, o := range filtered {
		index, ok := byID[o.problemID]
		if !ok {
			continue
		}
		if o.sessions > 1 {
			out.Problems[index].RevisitUsers++
		}
		end := o.firstOpen.Add(7 * 24 * time.Hour)
		if w.To.Before(end) {
			end = w.To
		}
		completed, followedSolve := false, false
		for _, at := range solvesByPair[pair{o.profileID, o.problemID}] {
			if !at.Before(o.firstOpen) && at.Before(w.To) {
				completed = true
			}
			if !at.Before(o.firstOpen) && at.Before(end) {
				followedSolve = true
			}
		}
		if completed {
			out.Problems[index].CompletedOpeners++
		}
		if !o.firstOpen.After(maturedCutoff) {
			out.Problems[index].MaturedOpeners++
			hasFollowedSub := i < len(followedSub) && followedSub[i]
			if !o.followedEvent && !hasFollowedSub && !followedSolve {
				out.Problems[index].AbandonedOpeners++
			}
		}
	}
	return nil
}
