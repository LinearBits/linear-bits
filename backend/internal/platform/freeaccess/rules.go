package freeaccess

import (
	"sort"
	"strings"
)

// Rules widen the free tier by CATEGORY rather than by hand-picked id.
//
// The curated list answers "is this exact item free"; rules answer "is every
// problem of this shape free". Both are unioned: an item is free-practiceable
// when it is curated OR it matches a rule. Rules exist because the shipped
// policy — every Easy problem in every chapter, the whole System Design
// chapter, and the language micro-courses — is a statement about categories,
// and maintaining it as a list of ids would silently rot every time a problem
// is added or re-rated.
//
// Difficulty here is the difficulty the catalog SERVES for the item, which is
// the same value the learner app displays. Keeping those two the same is what
// stops a card that reads "Easy · Free" from opening a wall.
type Rules struct {
	// Difficulties are free in every course. Canonical values are "Easy",
	// "Medium", "Hard"; matching is case-insensitive.
	Difficulties []string `json:"difficulties,omitempty"`
	// CourseIDs are free whole, at every difficulty.
	CourseIDs []string `json:"courseIds,omitempty"`
	// CourseDifficulties frees single cells of the course × difficulty grid.
	// Unioned with Difficulties, never subtractive: a global Easy rule cannot
	// be revoked for one course by omitting it here.
	CourseDifficulties map[string][]string `json:"courseDifficulties,omitempty"`
	// GuestPreview extends rule matches to signed-OUT visitors. Default false:
	// rules describe what a free ACCOUNT gets, and the guest taste window
	// (GuestTasteCount over the curated list) stays the sign-in incentive.
	GuestPreview bool `json:"guestPreview,omitempty"`
}

// matcher is the normalized, lookup-shaped form of Rules. Built once per
// settings load because the gate runs per catalog item on catalog renders.
type matcher struct {
	difficulties map[string]bool
	courses      map[string]bool
	cells        map[string]map[string]bool
	guestPreview bool
	any          bool
}

func normalizeKey(v string) string {
	return strings.ToLower(strings.TrimSpace(v))
}

func keySet(values []string) map[string]bool {
	if len(values) == 0 {
		return nil
	}
	out := make(map[string]bool, len(values))
	for _, v := range values {
		if k := normalizeKey(v); k != "" {
			out[k] = true
		}
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

func newMatcher(r Rules) *matcher {
	m := &matcher{
		difficulties: keySet(r.Difficulties),
		courses:      keySet(r.CourseIDs),
		guestPreview: r.GuestPreview,
	}
	for course, diffs := range r.CourseDifficulties {
		courseKey := normalizeKey(course)
		if courseKey == "" {
			continue
		}
		set := keySet(diffs)
		if set == nil {
			continue
		}
		if m.cells == nil {
			m.cells = make(map[string]map[string]bool, len(r.CourseDifficulties))
		}
		// Keys differing only by case or spacing name one course: union them
		// rather than letting map order pick one.
		if prior := m.cells[courseKey]; prior != nil {
			for diff := range set {
				prior[diff] = true
			}
			continue
		}
		m.cells[courseKey] = set
	}
	m.any = m.difficulties != nil || m.courses != nil || m.cells != nil
	return m
}

// match reports whether an item in this course, at this difficulty, is freed by
// a rule.
//
// An item with no difficulty (a reading, or a problem whose rating was never
// set) can only be freed by a whole-course rule. Treating a missing rating as
// matching any difficulty rule would hand out every unrated problem the moment
// an operator ticks one box.
func (m *matcher) match(courseID, difficulty string) bool {
	if m == nil || !m.any {
		return false
	}
	course := normalizeKey(courseID)
	if course != "" && m.courses[course] {
		return true
	}
	diff := normalizeKey(difficulty)
	if diff == "" {
		return false
	}
	if m.difficulties[diff] {
		return true
	}
	if cell, ok := m.cells[course]; ok && cell[diff] {
		return true
	}
	return false
}

// sanitizeRules drops blanks and empty cells so a stored rule set is the same
// shape the admin console rendered, and so `any` is honest.
func sanitizeRules(r Rules) Rules {
	out := Rules{GuestPreview: r.GuestPreview}
	out.Difficulties = cleanValues(r.Difficulties)
	out.CourseIDs = cleanValues(r.CourseIDs)
	// Keys differing only by case or spacing name one course (the matcher
	// normalizes them), so they merge into one cell under the first key in
	// sorted order: the stored shape is then deterministic and Equal-stable.
	courses := make([]string, 0, len(r.CourseDifficulties))
	for course := range r.CourseDifficulties {
		courses = append(courses, course)
	}
	sort.Strings(courses)
	keyFor := make(map[string]string, len(courses))
	for _, raw := range courses {
		course := strings.TrimSpace(raw)
		norm := normalizeKey(course)
		if norm == "" {
			continue
		}
		clean := cleanValues(r.CourseDifficulties[raw])
		if len(clean) == 0 {
			continue
		}
		if out.CourseDifficulties == nil {
			out.CourseDifficulties = make(map[string][]string, len(r.CourseDifficulties))
		}
		if kept, ok := keyFor[norm]; ok {
			out.CourseDifficulties[kept] = cleanValues(append(out.CourseDifficulties[kept], clean...))
			continue
		}
		keyFor[norm] = course
		out.CourseDifficulties[course] = clean
	}
	return out
}

// cleanValues trims, drops blanks, and de-duplicates case-insensitively while
// preserving the operator's order.
func cleanValues(values []string) []string {
	if len(values) == 0 {
		return nil
	}
	seen := make(map[string]bool, len(values))
	out := make([]string, 0, len(values))
	for _, v := range values {
		v = strings.TrimSpace(v)
		key := strings.ToLower(v)
		if v == "" || seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, v)
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

// HasRules reports whether the stored rules free anything at all. It is what
// makes the feature usable with NO curated list: a policy of "every Easy
// problem" is complete on its own.
func (r Rules) HasRules() bool {
	return newMatcher(r).any
}

// Equal compares two rule sets by value. Rules holds slices and a map, so the
// enclosing Settings is no longer a comparable struct and `==` does not
// compile; this is the replacement callers (and tests) reach for.
func (r Rules) Equal(other Rules) bool {
	if r.GuestPreview != other.GuestPreview ||
		!sameValues(r.Difficulties, other.Difficulties) ||
		!sameValues(r.CourseIDs, other.CourseIDs) ||
		len(r.CourseDifficulties) != len(other.CourseDifficulties) {
		return false
	}
	for course, diffs := range r.CourseDifficulties {
		if !sameValues(diffs, other.CourseDifficulties[course]) {
			return false
		}
	}
	return true
}

func sameValues(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
