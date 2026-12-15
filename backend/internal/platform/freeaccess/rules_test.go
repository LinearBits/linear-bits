package freeaccess

import (
	"encoding/json"
	"testing"
	"time"
)

func TestRulesMatch(t *testing.T) {
	rules := Rules{
		Difficulties:       []string{"Easy"},
		CourseIDs:          []string{"design", "golang-tiny"},
		CourseDifficulties: map[string][]string{"trees": {"Medium"}},
	}
	m := newMatcher(rules)

	cases := []struct {
		name       string
		course     string
		difficulty string
		want       bool
	}{
		{"global difficulty anywhere", "arrays", "Easy", true},
		{"global difficulty is case-insensitive", "arrays", "easy", true},
		{"whole course at any difficulty", "design", "Hard", true},
		{"whole course with no difficulty at all", "golang-tiny", "", true},
		{"per-course cell", "trees", "Medium", true},
		{"per-course cell does not leak to other courses", "graphs", "Medium", false},
		{"unmatched difficulty", "arrays", "Hard", false},
		// A missing rating must not ride a difficulty rule: one ticked box
		// would otherwise free every unrated problem in the catalog.
		{"missing difficulty outside a course rule", "arrays", "", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := m.match(tc.course, tc.difficulty); got != tc.want {
				t.Fatalf("match(%q, %q) = %v, want %v", tc.course, tc.difficulty, got, tc.want)
			}
		})
	}
}

func TestEmptyRulesMatchNothing(t *testing.T) {
	var empty Rules
	if empty.HasRules() {
		t.Fatal("zero-value rules report as configured")
	}
	if newMatcher(empty).match("arrays", "Easy") {
		t.Fatal("zero-value rules freed an item")
	}
	// Blank entries are not a policy: an operator who saves an empty text field
	// must not activate a rule that frees everything with a blank difficulty.
	blank := Rules{Difficulties: []string{"", "   "}, CourseIDs: []string{" "}}
	if sanitizeRules(blank).HasRules() {
		t.Fatal("blank rule values survived sanitize")
	}
}

func TestSanitizeRulesDropsEmptyCells(t *testing.T) {
	got := sanitizeRules(Rules{
		Difficulties:       []string{"Easy", "easy", " Hard "},
		CourseDifficulties: map[string][]string{"trees": {"Medium"}, "graphs": {""}, "  ": {"Easy"}},
	})
	if len(got.Difficulties) != 2 || got.Difficulties[0] != "Easy" || got.Difficulties[1] != "Hard" {
		t.Fatalf("difficulties = %v, want [Easy Hard]", got.Difficulties)
	}
	if len(got.CourseDifficulties) != 1 {
		t.Fatalf("courseDifficulties = %v, want only trees", got.CourseDifficulties)
	}
	if _, ok := got.CourseDifficulties["trees"]; !ok {
		t.Fatalf("courseDifficulties lost trees: %v", got.CourseDifficulties)
	}
}

// Settings stored before this feature existed carry no `rules` and no
// `keepStarterProblems` key. Decoding must leave the starter allowance ON, or
// a deploy would silently narrow the free tier on every existing database.
func TestSettingsDecodeKeepsStarterAllowanceByDefault(t *testing.T) {
	out := DefaultSettings()
	if err := json.Unmarshal(
		[]byte(`{"enabled":true,"guestTasteCount":2,"templateId":"free-practice"}`), &out,
	); err != nil {
		t.Fatal(err)
	}
	out = sanitize(out)
	if !out.KeepStarterProblems {
		t.Fatal("a legacy settings row turned the starter allowance off")
	}
	if out.Rules.HasRules() {
		t.Fatal("a legacy settings row produced category rules")
	}
}

func TestSettingsRoundTripRules(t *testing.T) {
	in := sanitize(Settings{
		Enabled: true, GuestTasteCount: 1, TemplateID: DefaultTemplateID,
		KeepStarterProblems: true,
		Rules: Rules{
			Difficulties:       []string{"Easy"},
			CourseIDs:          []string{"design"},
			CourseDifficulties: map[string][]string{"trees": {"Medium"}},
		},
	})
	raw, err := json.Marshal(in)
	if err != nil {
		t.Fatal(err)
	}
	out := DefaultSettings()
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatal(err)
	}
	if !sanitize(out).Equal(in) {
		t.Fatalf("round trip = %+v, want %+v", out, in)
	}
}

// The title cache rides the PUBLIC site-config response, which is `no-cache`
// and on every visitor's boot path. A service with no database must answer
// without touching one, and must answer with a map rather than nil so the
// caller can index it.
func TestCourseTitlesWithoutDatabase(t *testing.T) {
	s := NewService(nil)
	got := s.CourseTitles(t.Context())
	if got == nil {
		t.Fatal("CourseTitles = nil, want an empty map")
	}
	if len(got) != 0 {
		t.Fatalf("CourseTitles = %v, want empty", got)
	}
	// A nil service is the rollback path and must not panic either.
	var missing *Service
	if len(missing.CourseTitles(t.Context())) != 0 {
		t.Fatal("a nil service resolved titles")
	}
}

// Plan-template changes drop cached titles with the curated list.
func TestInvalidateListDropsCachedTitles(t *testing.T) {
	s := NewService(nil)
	s.titles.Store(&cachedTitles{byID: map[string]string{"design": "System Design"}})
	s.InvalidateList()
	if s.titles.Load() != nil {
		t.Fatal("list invalidation left the title cache in place")
	}
}

// A slow refresh that captured its generation token BEFORE a concurrent
// Invalidate*() must not resurrect the pre-invalidation value by storing
// after it — the exact race content/catalog_cache.go's catalogCacheVersion
// exists to close, mirrored here with the same deterministic technique
// (capture the token, invalidate, THEN attempt the stale store) rather than
// relying on goroutine-scheduling timing.
func TestStaleSettingsRefreshCannotUndoInvalidation(t *testing.T) {
	s := NewService(nil)
	token := s.currentGeneration()
	s.InvalidateList()
	s.storeSettingsIfCurrent(&cachedSettings{value: Settings{Enabled: true}, loadedAt: time.Now()}, token)
	if c := s.settings.Load(); c != nil {
		t.Fatalf("stale settings refresh was stored after invalidation: %+v", c.value)
	}
}

func TestStaleListRefreshCannotUndoInvalidation(t *testing.T) {
	s := NewService(nil)
	token := s.currentGeneration()
	s.InvalidateList()
	s.storeListIfCurrent(&cachedList{ids: []string{"stale"}, loadedAt: time.Now()}, token)
	if c := s.list.Load(); c != nil {
		t.Fatalf("stale list refresh was stored after invalidation: %+v", c.ids)
	}
}

func TestStaleTitlesRefreshCannotUndoInvalidation(t *testing.T) {
	s := NewService(nil)
	token := s.currentGeneration()
	s.InvalidateList()
	s.storeTitlesIfCurrent(&cachedTitles{byID: map[string]string{"design": "stale"}, loadedAt: time.Now()}, token)
	if c := s.titles.Load(); c != nil {
		t.Fatalf("stale titles refresh was stored after invalidation: %+v", c.byID)
	}
}

// The common case must still work: a refresh whose token is still current
// commits normally.
func TestCurrentSettingsRefreshCommits(t *testing.T) {
	s := NewService(nil)
	token := s.currentGeneration()
	s.storeSettingsIfCurrent(&cachedSettings{value: Settings{Enabled: true}, loadedAt: time.Now()}, token)
	c := s.settings.Load()
	if c == nil || !c.value.Enabled {
		t.Fatalf("current-token refresh was not stored: %+v", c)
	}
}

// Active runs once per problem-kind catalog item on every catalog render (and
// once per placement inside the batch progress/attempts/reviews-sync
// endpoints), so it must reuse the matcher rulesMatcher already compiled and
// cached rather than recompiling one via settings.Rules.HasRules() on every
// call. testing.AllocsPerRun is the right tool here — both implementations
// return the identical boolean, so allocation count is the only externally
// observable difference between "reused" and "recompiled every time".
func TestActiveReusesTheCachedMatcherWithoutAllocating(t *testing.T) {
	s := NewService(nil)
	rules := Rules{Difficulties: []string{"Easy"}, CourseIDs: []string{"design"}}
	s.storeSettingsIfCurrent(&cachedSettings{
		value:    Settings{Enabled: true, Rules: rules},
		rules:    newMatcher(rules),
		loadedAt: time.Now(),
	}, s.currentGeneration())

	ctx := t.Context()
	if !s.Active(ctx) {
		t.Fatal("Active() = false with a warm, rule-bearing settings cache")
	}
	allocs := testing.AllocsPerRun(200, func() { s.Active(ctx) })
	if allocs > 0 {
		t.Fatalf("Active() allocated %.1f times per call with a warm cache — want 0 (reuse the cached matcher, don't recompile it)", allocs)
	}
}

// Course keys differing only by case collapsed to one matcher cell chosen by
// map order, so a rule could free Easy on one load and Medium on the next.
func TestCourseDifficultyKeysMergeAcrossCase(t *testing.T) {
	rules := Rules{CourseDifficulties: map[string][]string{"Arrays": {"Easy"}, " arrays": {"Medium", "easy"}}}
	for i := 0; i < 20; i++ {
		m := newMatcher(rules)
		if !m.match("arrays", "Easy") || !m.match("ARRAYS", "medium") {
			t.Fatal("matcher dropped one of two case-variant cells")
		}
	}
	got := sanitizeRules(rules)
	if len(got.CourseDifficulties) != 1 {
		t.Fatalf("sanitized cells = %v, want one merged cell", got.CourseDifficulties)
	}
	for key, diffs := range got.CourseDifficulties {
		if key != "arrays" || len(diffs) != 2 {
			t.Fatalf("merged cell %q = %v, want arrays: [Medium easy]", key, diffs)
		}
	}
}
