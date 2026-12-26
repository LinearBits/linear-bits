package engagement

import (
	"context"
	"fmt"
	"sort"
)

var canonicalPatterns = []string{
	"bfs", "dfs", "2-coloring", "union-find", "topological-sort",
	"shortest-path", "dijkstra", "mst", "binary-search", "two-pointers", "sliding-window",
	"sorting", "dp", "greedy", "backtracking",
}

func (h *Handler) queryEngagementProblems(ctx context.Context, w engagementWindow, testIDs []string, testSet map[string]bool, patternProblemIDs []string, out *engagementReport) error {
	selectedSet := toSet(patternProblemIDs)
	if w.Pattern != "" {
		rows, err := h.db.Pool().Query(ctx, `
select distinct e.problem_id
from platform.product_engagement_events e
where e.pattern = $3 and e.problem_id <> ''
  and e.created_at >= $1 and e.created_at < $2`, w.From, w.To, w.Pattern)
		if err != nil {
			return fmt.Errorf("engagement problems: %w", err)
		}
		for rows.Next() {
			var pid string
			if err = rows.Scan(&pid); err != nil {
				break
			}
			selectedSet[pid] = true
		}
		if err == nil {
			err = rows.Err()
		}
		rows.Close()
		if err != nil {
			return fmt.Errorf("engagement problems: %w", err)
		}
	}
	selectedList := toKeys(selectedSet)

	type openAgg struct {
		opens    int
		visitors map[string]bool
	}
	opened := map[string]*openAgg{}
	rows, err := h.db.Pool().Query(ctx, `
select e.problem_id, e.profile_id::text
from platform.product_engagement_events e
where not (e.profile_id = any($5::uuid[]))
  and e.name = 'problem_opened' and e.problem_id <> ''
  and e.created_at >= $1 and e.created_at < $2
  and ($3 = '' or e.problem_id = $3)
  and ($4 = '' or e.problem_id = any($6::text[]))`,
		w.From, w.To, w.ProblemID, w.Pattern, testIDs, selectedList)
	if err != nil {
		return fmt.Errorf("engagement problems: %w", err)
	}
	for rows.Next() {
		var pid, uid string
		if err = rows.Scan(&pid, &uid); err != nil {
			break
		}
		oa := opened[pid]
		if oa == nil {
			oa = &openAgg{visitors: map[string]bool{}}
			opened[pid] = oa
		}
		oa.opens++
		oa.visitors[uid] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement problems: %w", err)
	}

	attempts, err := h.ports.Learning.SubmissionStatsByProblem(ctx, testIDs, w.From, w.To, w.ProblemID, selectedList, w.Pattern != "")
	if err != nil {
		return fmt.Errorf("engagement problems: %w", err)
	}
	solveRows, err := h.ports.Learning.VerifiedSolves(ctx, testIDs, w.From, w.To, w.ProblemID)
	if err != nil {
		return fmt.Errorf("engagement problems: %w", err)
	}
	solves := map[string]map[string]bool{}
	for _, s := range solveRows {
		if testSet[s.ProfileID] {
			continue
		}
		if w.Pattern != "" && !selectedSet[s.ProblemID] {
			continue
		}
		if solves[s.ProblemID] == nil {
			solves[s.ProblemID] = map[string]bool{}
		}
		solves[s.ProblemID][s.ProfileID] = true
	}

	allIDs := map[string]bool{}
	for id := range opened {
		allIDs[id] = true
	}
	for id := range attempts {
		allIDs[id] = true
	}
	for id := range solves {
		allIDs[id] = true
	}
	for id := range allIDs {
		var x engagementProblem
		x.ID = id
		if oa := opened[id]; oa != nil {
			x.Opens = oa.opens
			x.UniqueVisitors = len(oa.visitors)
		}
		if at, ok := attempts[id]; ok {
			x.Attempts = at.Attempts
			x.ReportedPasses = at.ReportedPasses
			x.FailedAttempts = at.Failed
		}
		x.VerifiedSolves = len(solves[id])
		out.Problems = append(out.Problems, x)
	}
	sort.Slice(out.Problems, func(i, j int) bool {
		a, b := out.Problems[i], out.Problems[j]
		if a.Attempts != b.Attempts {
			return a.Attempts > b.Attempts
		}
		if a.Opens != b.Opens {
			return a.Opens > b.Opens
		}
		return a.ID < b.ID
	})
	return nil
}

func (h *Handler) queryEngagementRooms(ctx context.Context, w engagementWindow, patternProblemIDs []string, out *engagementReport) error {
	catalogIDs, err := h.ports.Content.PublishedMemoryRoomIDs(ctx, w.ProblemID, w.Pattern)
	if err != nil {
		return fmt.Errorf("engagement rooms: %w", err)
	}
	rows, err := h.db.Pool().Query(ctx, `
select e.profile_id::text, e.problem_id, e.room_id, e.name
from platform.product_engagement_events e
where e.problem_id <> ''
  and e.created_at >= $1 and e.created_at < $2
  and e.name in ('room_opened', 'room_interaction')
  and ($3 = '' or e.problem_id = $3)
  and ($4 = '' or e.pattern = $4 or e.problem_id = any($5::text[]))`,
		w.From, w.To, w.ProblemID, w.Pattern, patternProblemIDs)
	if err != nil {
		return fmt.Errorf("engagement rooms: %w", err)
	}
	type roomEvent struct{ profileID, problemID, roomID, name string }
	evs := []roomEvent{}
	idSet := map[string]bool{}
	for rows.Next() {
		var r roomEvent
		if err = rows.Scan(&r.profileID, &r.problemID, &r.roomID, &r.name); err != nil {
			break
		}
		evs = append(evs, r)
		idSet[r.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement rooms: %w", err)
	}
	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return fmt.Errorf("engagement rooms profiles: %w", err)
	}
	type roomAgg struct {
		sceneID      string
		visits       int
		visitors     map[string]bool
		interactions int
	}
	observed := map[string]*roomAgg{}
	for _, ev := range evs {
		m, ok := meta[ev.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		ra := observed[ev.problemID]
		if ra == nil {
			ra = &roomAgg{visitors: map[string]bool{}}
			observed[ev.problemID] = ra
		}
		if ev.roomID > ra.sceneID {
			ra.sceneID = ev.roomID
		}
		if ev.name == "room_opened" {
			ra.visits++
			ra.visitors[ev.profileID] = true
		} else if ev.name == "room_interaction" {
			ra.interactions++
		}
	}
	allIDs := toSet(catalogIDs)
	for id := range observed {
		allIDs[id] = true
	}
	for id := range allIDs {
		x := engagementRoom{ID: id}
		if ra := observed[id]; ra != nil {
			x.SceneID = ra.sceneID
			x.Visits = ra.visits
			x.UniqueVisitors = len(ra.visitors)
			x.RepeatVisits = ra.visits - len(ra.visitors)
			x.Interactions = ra.interactions
		}
		out.Rooms = append(out.Rooms, x)
	}
	sort.Slice(out.Rooms, func(i, j int) bool {
		a, b := out.Rooms[i], out.Rooms[j]
		if a.UniqueVisitors != b.UniqueVisitors {
			return a.UniqueVisitors > b.UniqueVisitors
		}
		if a.Visits != b.Visits {
			return a.Visits > b.Visits
		}
		return a.ID < b.ID
	})
	return nil
}

func (h *Handler) queryEngagementPatterns(ctx context.Context, w engagementWindow, testIDs []string, out *engagementReport) error {
	rows, err := h.db.Pool().Query(ctx, `
select e.profile_id::text, e.name, e.action, e.pattern, e.problem_id
from platform.product_engagement_events e
where not (e.profile_id = any($5::uuid[]))
  and e.created_at >= $1 and e.created_at < $2
  and ($4 = '' or e.problem_id = $4)
  and ((e.pattern <> '' and ($3 = '' or e.pattern = $3)) or (e.pattern = '' and e.problem_id <> ''))`,
		w.From, w.To, w.Pattern, w.ProblemID, testIDs)
	if err != nil {
		return fmt.Errorf("engagement patterns: %w", err)
	}
	type patEvent struct{ profileID, name, action, pattern, problemID string }
	evs := []patEvent{}
	fallbackPIDs := map[string]bool{}
	for rows.Next() {
		var r patEvent
		if err = rows.Scan(&r.profileID, &r.name, &r.action, &r.pattern, &r.problemID); err != nil {
			break
		}
		evs = append(evs, r)
		if r.pattern == "" && r.problemID != "" {
			fallbackPIDs[r.problemID] = true
		}
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement patterns: %w", err)
	}
	tagFilter := canonicalPatterns
	if w.Pattern != "" {
		found := false
		for _, p := range canonicalPatterns {
			if p == w.Pattern {
				found = true
				break
			}
		}
		if found {
			tagFilter = []string{w.Pattern}
		} else {
			tagFilter = nil
		}
	}
	tagsByProblem, err := h.ports.Content.ProblemTagsForProblems(ctx, toKeys(fallbackPIDs), tagFilter)
	if err != nil {
		return fmt.Errorf("engagement patterns tags: %w", err)
	}
	type patAgg struct {
		users    map[string]bool
		opens    int
		attempts int
	}
	byPat := map[string]*patAgg{}
	record := func(pat string, ev patEvent) {
		pa := byPat[pat]
		if pa == nil {
			pa = &patAgg{users: map[string]bool{}}
			byPat[pat] = pa
		}
		pa.users[ev.profileID] = true
		if ev.name == "problem_opened" {
			pa.opens++
		}
		if ev.name == "editor_action" && (ev.action == "run" || ev.action == "submit") {
			pa.attempts++
		}
	}
	for _, ev := range evs {
		if ev.pattern != "" {
			record(ev.pattern, ev)
		} else {
			for _, tag := range tagsByProblem[ev.problemID] {
				record(tag, ev)
			}
		}
	}
	for pat, pa := range byPat {
		out.Patterns = append(out.Patterns, engagementPattern{
			ID: pat, Users: len(pa.users), Opens: pa.opens, Attempts: pa.attempts,
		})
	}
	sort.Slice(out.Patterns, func(i, j int) bool {
		a, b := out.Patterns[i], out.Patterns[j]
		if a.Users != b.Users {
			return a.Users > b.Users
		}
		if a.Opens != b.Opens {
			return a.Opens > b.Opens
		}
		return a.ID < b.ID
	})
	return nil
}

func (h *Handler) queryEngagementNavigation(ctx context.Context, w engagementWindow, testIDs []string, out *engagementReport) error {
	rows, err := h.db.Pool().Query(ctx, `
with path as (
 select e.profile_id, e.session_id, e.section as target,
 lag(e.section) over (partition by e.profile_id,e.session_id order by e.created_at,e.id) as source
 from platform.product_engagement_events e
 where not (e.profile_id = any($3::uuid[]))
   and e.name='screen_view' and e.section<>''
   and e.created_at >= $1 and e.created_at < $2
)
select source, target, count(distinct profile_id)::int, count(*)::int
from path where source is not null and source<>target
group by source,target order by 4 desc, 1,2 limit 30`, w.From, w.To, testIDs)
	if err != nil {
		return fmt.Errorf("engagement navigation: %w", err)
	}
	for rows.Next() {
		var x engagementNavigation
		if err = rows.Scan(&x.From, &x.To, &x.Users, &x.Moves); err != nil {
			break
		}
		out.Navigation = append(out.Navigation, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement navigation: %w", err)
	}
	return nil
}
