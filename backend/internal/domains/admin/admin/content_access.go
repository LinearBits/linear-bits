package admin

// Content access — which courses and problems need Pro.
//
// A "plan paywall" is a billing.paywalls row that requires premium_content and
// names no offer: Pro opens it, nothing else does. That is the only kind of row
// this lens creates or removes. Any other row on the same ref (an offer, a
// different entitlement, or a row whose requirement was nulled by a cascade) is
// reported as `requirement` and left alone, so "make free" can never quietly
// delete something that is sold separately. Those rows stay editable in
// Billing Catalog → Paywalls.
//
// The GET also reports the EFFECTIVE state a signed-in free account sees, by
// the rule internal/content applies (proCourseWall, accountHoldsProblem): a
// problem is Pro when its own row is an entitlement wall, or when any
// placement sits in a course with an entitlement wall and NO placement is in
// the curated free set (membership on one placement opens them all). Offer
// walls are purchases the free-learning policy leaves open to members, legacy
// item rows reach guests only, and topic rows are off under that policy, so
// none of them counts; they are still reported (`requirement`, placement
// `gate`) so the operator sees them.
// The synthetic positional gate is not modelled: it only applies when the
// personalization entitlement is off, which the free-learning policy keeps on.

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	contentAccessEntitlement = "premium_content"
	maxContentAccessReason   = 500
	// The live catalog is ~30 courses and ~400 problems; this only bounds abuse.
	maxContentAccessChanges  = 2000
	contentAccessAuditAction = "billing.content_access_update"
)

// contentAccessRequirement describes a paywall row this lens does not own.
type contentAccessRequirement struct {
	// Kind is "offer" (a required offer, with or without an entitlement),
	// "entitlement" (an entitlement other than premium_content), or "locked"
	// (no requirement left — only admins open it).
	Kind        string `json:"kind"`
	ID          string `json:"id,omitempty"`
	Entitlement string `json:"entitlement,omitempty"`
	Preview     bool   `json:"preview"`
}

type contentAccessCourse struct {
	ID            string                    `json:"id"`
	Title         string                    `json:"title"`
	Family        string                    `json:"family"`
	Group         string                    `json:"group"`
	SortOrder     int                       `json:"sortOrder"`
	IsPro         bool                      `json:"isPro"`
	Preview       bool                      `json:"preview"`
	Requirement   *contentAccessRequirement `json:"requirement,omitempty"`
	TotalProblems int                       `json:"totalProblems"`
	ProProblems   int                       `json:"proProblems"`
}

type contentAccessPlacement struct {
	ItemID      string `json:"itemId"`
	CourseID    string `json:"courseId"`
	CourseTitle string `json:"courseTitle"`
	TopicID     string `json:"topicId"`
	TopicTitle  string `json:"topicTitle"`
	// Gate names the row that locks this placement beyond the problem's own:
	// "item", "topic", or "course". Empty when nothing above the problem does.
	Gate string `json:"gate,omitempty"`
	// FreeSet is true when the free set exempts THIS placement from its
	// course paywall, so the console can replay the rule over drafts.
	FreeSet bool `json:"freeSet,omitempty"`

	difficulty string
}

type contentAccessProblem struct {
	ID         string                   `json:"id"`
	Title      string                   `json:"title"`
	Difficulty string                   `json:"difficulty"`
	Placements []contentAccessPlacement `json:"placements"`
	// IsPro is the problem's own plan paywall — the switch this lens edits.
	IsPro       bool                      `json:"isPro"`
	Requirement *contentAccessRequirement `json:"requirement,omitempty"`
	// InheritedFrom lists the courses whose paywall locks one of its placements.
	InheritedFrom []string `json:"inheritedFrom,omitempty"`
	// EffectivePro is true when a signed-in free account cannot practise it.
	EffectivePro bool `json:"effectivePro"`
	// FreeSet is curated free-set (or category-rule) membership, which keeps a
	// placement open inside a Pro course. Only reported while the set is active.
	FreeSet bool `json:"freeSet,omitempty"`
}

type contentAccessTotals struct {
	Problems     int `json:"problems"`
	FreeProblems int `json:"freeProblems"`
	ProProblems  int `json:"proProblems"`
	Courses      int `json:"courses"`
	ProCourses   int `json:"proCourses"`
}

type contentAccessSnapshot struct {
	Courses  []contentAccessCourse  `json:"courses"`
	Problems []contentAccessProblem `json:"problems"`
	Totals   contentAccessTotals    `json:"totals"`
	// FreeSetActive reports whether curated free-set exemptions were applied.
	FreeSetActive bool `json:"freeSetActive"`
}

// contentPaywallRow is one billing.paywalls row as this lens classifies it.
type contentPaywallRow struct {
	entitlement string
	offer       string
	preview     bool
}

// isEntitlementWall is a row a plan satisfies (an entitlement, no offer): the
// only kind that walls a signed-in member under the free-learning policy.
func (row contentPaywallRow) isEntitlementWall() bool {
	return row.entitlement != "" && row.offer == ""
}

func (row contentPaywallRow) isPlan() bool {
	return row.entitlement == contentAccessEntitlement && row.offer == ""
}

func (row contentPaywallRow) requirement() *contentAccessRequirement {
	if row.isPlan() {
		return nil
	}
	switch {
	case row.offer != "":
		return &contentAccessRequirement{Kind: "offer", ID: row.offer, Entitlement: row.entitlement, Preview: row.preview}
	case row.entitlement != "":
		return &contentAccessRequirement{Kind: "entitlement", ID: row.entitlement, Preview: row.preview}
	default:
		return &contentAccessRequirement{Kind: "locked", Preview: row.preview}
	}
}

func (h *Handler) registerContentAccessRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/learn/content-access", h.handleGetContentAccess)
	mux.HandleFunc("PUT /api/admin/learn/content-access", h.handlePutContentAccess)
}

// Paywall settings affect paid access and stay with the platform owner.
func canViewContentAccess(p *identitykit.Profile) bool {
	return p.IsPlatformOwner()
}

func canManageContentAccess(p *identitykit.Profile) bool {
	return p.IsPlatformOwner()
}

func (h *Handler) handleGetContentAccess(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, canViewContentAccess); !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	snap, err := h.loadContentAccess(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "content access unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, snap)
}

type paywallKey struct{ refType, refID string }

func (h *Handler) loadContentAccess(ctx context.Context) (contentAccessSnapshot, error) {
	pool := h.db.Pool()
	out := contentAccessSnapshot{Courses: []contentAccessCourse{}, Problems: []contentAccessProblem{}}

	paywalls := map[paywallKey]contentPaywallRow{}
	rows, err := pool.Query(ctx, `
select ref_type, ref_id, coalesce(required_entitlement, ''), coalesce(required_offer_id, ''), preview
from billing.paywalls
where ref_type in ('course', 'topic', 'item', 'problem')`)
	if err != nil {
		return out, fmt.Errorf("content access paywalls: %w", err)
	}
	for rows.Next() {
		var key paywallKey
		var row contentPaywallRow
		if err := rows.Scan(&key.refType, &key.refID, &row.entitlement, &row.offer, &row.preview); err != nil {
			rows.Close()
			return out, fmt.Errorf("content access paywalls: %w", err)
		}
		row.entitlement = strings.TrimSpace(row.entitlement)
		row.offer = strings.TrimSpace(row.offer)
		paywalls[key] = row
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return out, fmt.Errorf("content access paywalls: %w", err)
	}

	courseIndex := map[string]int{}
	rows, err = pool.Query(ctx, `
select c.id, coalesce(nullif(btrim(c.title), ''), c.id), coalesce(c.family, ''),
  coalesce(c."group", ''), c.sort_order
from public.courses c
where c.archived_at is null
order by c.sort_order, c.title, c.id`)
	if err != nil {
		return out, fmt.Errorf("content access courses: %w", err)
	}
	for rows.Next() {
		var c contentAccessCourse
		if err := rows.Scan(&c.ID, &c.Title, &c.Family, &c.Group, &c.SortOrder); err != nil {
			rows.Close()
			return out, fmt.Errorf("content access courses: %w", err)
		}
		c.Preview = true
		if pw, ok := paywalls[paywallKey{"course", c.ID}]; ok {
			c.IsPro = pw.isPlan()
			c.Preview = pw.preview
			c.Requirement = pw.requirement()
		}
		courseIndex[c.ID] = len(out.Courses)
		out.Courses = append(out.Courses, c)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return out, fmt.Errorf("content access courses: %w", err)
	}

	// Placements in catalog order, so problems come out in the order a learner
	// meets them. Dead placements (archived item, course, or assigned topic)
	// are not reachable and do not count.
	problemIndex := map[string]int{}
	rows, err = pool.Query(ctx, `
select p.id, coalesce(nullif(btrim(p.title), ''), p.id), coalesce(p.difficulty, ''),
  i.id, c.id, coalesce(nullif(btrim(c.title), ''), c.id),
  coalesce(t.id, ''), coalesce(t.title, ''),
  coalesce(nullif(btrim(i.difficulty), ''), p.difficulty, '')
from public.problems p
join public.items i on i.problem_id = p.id and i.kind = 'problem' and i.archived_at is null
  and i.published_at is not null
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id and t.archived_at is null
where p.archived_at is null
  and (i.topic_id is null or t.id is not null)
order by c.sort_order, c.title, c.id, t.sort_order nulls first, i.sort_order, i.id`)
	if err != nil {
		return out, fmt.Errorf("content access problems: %w", err)
	}
	for rows.Next() {
		var id, title, difficulty string
		var pl contentAccessPlacement
		if err := rows.Scan(&id, &title, &difficulty, &pl.ItemID, &pl.CourseID, &pl.CourseTitle,
			&pl.TopicID, &pl.TopicTitle, &pl.difficulty); err != nil {
			rows.Close()
			return out, fmt.Errorf("content access problems: %w", err)
		}
		idx, seen := problemIndex[id]
		if !seen {
			idx = len(out.Problems)
			problemIndex[id] = idx
			out.Problems = append(out.Problems, contentAccessProblem{ID: id, Title: title, Difficulty: difficulty})
		}
		out.Problems[idx].Placements = append(out.Problems[idx].Placements, pl)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return out, fmt.Errorf("content access problems: %w", err)
	}

	out.FreeSetActive = h.freeAccess != nil && h.freeAccess.Active(ctx)
	applyContentAccessGates(out.Problems, paywalls, func(pl contentAccessPlacement) bool {
		return out.FreeSetActive &&
			(h.freeAccess.Rank(ctx, pl.ItemID) >= 0 || h.freeAccess.RuleFree(ctx, pl.CourseID, pl.difficulty))
	})

	out.Totals = contentAccessTotalsFor(out.Courses, out.Problems, courseIndex)
	return out, nil
}

func applyContentAccessGates(
	problems []contentAccessProblem,
	paywalls map[paywallKey]contentPaywallRow,
	inFreeSet func(contentAccessPlacement) bool,
) {
	for i := range problems {
		p := &problems[i]
		locked := false
		if pw, ok := paywalls[paywallKey{"problem", p.ID}]; ok {
			p.IsPro = pw.isPlan()
			p.Requirement = pw.requirement()
			locked = pw.isEntitlementWall()
		}
		for j := range p.Placements {
			pl := &p.Placements[j]
			pl.FreeSet = inFreeSet != nil && inFreeSet(*pl)
			p.FreeSet = p.FreeSet || pl.FreeSet
		}
		inherited := map[string]bool{}
		for j := range p.Placements {
			pl := &p.Placements[j]
			switch {
			case hasPaywall(paywalls, "item", pl.ItemID):
				pl.Gate = "item"
			case pl.TopicID != "" && hasPaywall(paywalls, "topic", pl.TopicID):
				pl.Gate = "topic"
			}
			// The course wall is judged per problem whatever legacy row also
			// sits on the placement (proCourseWall never looks at them).
			if !p.FreeSet && paywalls[paywallKey{"course", pl.CourseID}].isEntitlementWall() {
				if pl.Gate == "" {
					pl.Gate = "course"
				}
				locked = true
				if !inherited[pl.CourseID] {
					inherited[pl.CourseID] = true
					p.InheritedFrom = append(p.InheritedFrom, pl.CourseID)
				}
			}
		}
		p.EffectivePro = locked
	}
}

func hasPaywall(paywalls map[paywallKey]contentPaywallRow, refType, refID string) bool {
	_, ok := paywalls[paywallKey{refType, refID}]
	return ok
}

// contentAccessTotalsFor fills each course's counts and the headline totals.
// "Pro" here means locked for a free account, whatever row locks it.
func contentAccessTotalsFor(
	courses []contentAccessCourse, problems []contentAccessProblem, courseIndex map[string]int,
) contentAccessTotals {
	totals := contentAccessTotals{Problems: len(problems), Courses: len(courses)}
	for i := range courses {
		courses[i].TotalProblems, courses[i].ProProblems = 0, 0
		// Pro courses wall members: a plan paywall or another entitlement wall,
		// never an offer (a purchase) or a requirement-less legacy row.
		if courses[i].IsPro || (courses[i].Requirement != nil && courses[i].Requirement.Kind == "entitlement") {
			totals.ProCourses++
		}
	}
	for _, p := range problems {
		if p.EffectivePro {
			totals.ProProblems++
		}
		counted := map[string]bool{}
		for _, pl := range p.Placements {
			ci, ok := courseIndex[pl.CourseID]
			if !ok || counted[pl.CourseID] {
				continue
			}
			counted[pl.CourseID] = true
			courses[ci].TotalProblems++
			if p.EffectivePro {
				courses[ci].ProProblems++
			}
		}
	}
	totals.FreeProblems = totals.Problems - totals.ProProblems
	return totals
}
