package engagement

import (
	"context"
	"fmt"
	"sort"
	"time"
)

type engagementSection struct {
	ID            string `json:"id"`
	Visitors      int    `json:"visitors"`
	Views         int    `json:"views"`
	Entrances     int    `json:"entrances"`
	FirstObserved int    `json:"firstObserved"`
	LastObserved  int    `json:"lastObserved"`
	CodingAfter   int    `json:"codingAfter"`
}

type engagementPath struct {
	First  string `json:"first"`
	Second string `json:"second"`
	Third  string `json:"third"`
	Users  int    `json:"users"`
	Paths  int    `json:"paths"`
}

func (h *Handler) queryEngagementNavigationDetail(ctx context.Context, w engagementWindow, out *engagementReport) error {
	pool := h.db.Pool()
	rows, err := pool.Query(ctx, `
with screens as (
  select e.id, e.profile_id, e.session_id, e.section, e.created_at,
    row_number() over (partition by e.profile_id,e.session_id order by e.created_at,e.id) first_rank,
    row_number() over (partition by e.profile_id,e.session_id order by e.created_at desc,e.id desc) last_rank
  from platform.product_engagement_events e
  where e.name='screen_view' and e.section<>''
    and e.created_at >= $1 and e.created_at < $2
)
select s.profile_id::text, s.session_id::text, s.section, s.created_at,
  s.first_rank = 1, s.last_rank = 1,
  exists (
    select 1 from platform.product_engagement_events e
    where e.profile_id=s.profile_id and e.session_id=s.session_id
      and e.created_at>s.created_at and e.created_at<=s.created_at+interval '1 hour'
      and (e.name='run_completed' or (e.name='editor_action' and e.action in ('run','submit')))
  ) coded,
  not exists (
    select 1 from platform.product_engagement_events previous
    where previous.profile_id=s.profile_id and previous.name='screen_view'
      and previous.section=s.section and previous.created_at<s.created_at
  ) discovered
from screens s
order by s.profile_id, s.session_id, s.created_at, s.id`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("navigation sections: %w", err)
	}
	type screenRow struct {
		profileID, sessionID, section            string
		createdAt                                time.Time
		isFirst, isLast, isCoded, isDiscovered   bool
	}
	screens := []screenRow{}
	idSet := map[string]bool{}
	for rows.Next() {
		var r screenRow
		if err = rows.Scan(&r.profileID, &r.sessionID, &r.section, &r.createdAt,
			&r.isFirst, &r.isLast, &r.isCoded, &r.isDiscovered); err != nil {
			break
		}
		screens = append(screens, r)
		idSet[r.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("navigation sections: %w", err)
	}
	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return fmt.Errorf("navigation sections profiles: %w", err)
	}

	type secAgg struct {
		visitors, firstObs, codingAfter map[string]bool
		views, entrances, lastObs       int
	}
	secs := map[string]*secAgg{}
	type sessKey struct{ profileID, sessionID string }
	bySess := map[sessKey][]string{}
	for _, r := range screens {
		m, ok := meta[r.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		a := secs[r.section]
		if a == nil {
			a = &secAgg{visitors: map[string]bool{}, firstObs: map[string]bool{}, codingAfter: map[string]bool{}}
			secs[r.section] = a
		}
		a.visitors[r.profileID] = true
		a.views++
		if r.isFirst {
			a.entrances++
		}
		if r.isDiscovered {
			a.firstObs[r.profileID] = true
		}
		if r.isLast {
			a.lastObs++
		}
		if r.isCoded {
			a.codingAfter[r.profileID] = true
		}
		sk := sessKey{r.profileID, r.sessionID}
		bySess[sk] = append(bySess[sk], r.section)
	}
	for id, a := range secs {
		out.Sections = append(out.Sections, engagementSection{
			ID: id, Visitors: len(a.visitors), Views: a.views, Entrances: a.entrances,
			FirstObserved: len(a.firstObs), LastObserved: a.lastObs, CodingAfter: len(a.codingAfter),
		})
	}
	sort.Slice(out.Sections, func(i, j int) bool {
		a, b := out.Sections[i], out.Sections[j]
		if a.Visitors != b.Visitors {
			return a.Visitors > b.Visitors
		}
		if a.Views != b.Views {
			return a.Views > b.Views
		}
		return a.ID < b.ID
	})

	type pathKey struct{ first, second, third string }
	type pathAgg struct {
		users map[string]bool
		paths int
	}
	paths := map[pathKey]*pathAgg{}
	for sk, list := range bySess {
		for i := 0; i+2 < len(list); i++ {
			pk := pathKey{list[i], list[i+1], list[i+2]}
			a := paths[pk]
			if a == nil {
				a = &pathAgg{users: map[string]bool{}}
				paths[pk] = a
			}
			a.users[sk.profileID] = true
			a.paths++
		}
	}
	for pk, a := range paths {
		out.NavigationPaths = append(out.NavigationPaths, engagementPath{
			First: pk.first, Second: pk.second, Third: pk.third, Users: len(a.users), Paths: a.paths,
		})
	}
	sort.Slice(out.NavigationPaths, func(i, j int) bool {
		a, b := out.NavigationPaths[i], out.NavigationPaths[j]
		if a.Paths != b.Paths {
			return a.Paths > b.Paths
		}
		if a.First != b.First {
			return a.First < b.First
		}
		if a.Second != b.Second {
			return a.Second < b.Second
		}
		return a.Third < b.Third
	})
	if len(out.NavigationPaths) > 30 {
		out.NavigationPaths = out.NavigationPaths[:30]
	}
	return nil
}
