package freeaccess

import (
	"context"
	"encoding/json"
	"log/slog"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// DefaultTemplateID is the plan template migration 164 marks as the free set.
// It is also the id the "Free Practice Plan" is surfaced under.
const DefaultTemplateID = "free-practice"

// DefaultGuestTasteCount is the frozen v1 starter window: anonymous learners
// may practice the first ten curated problems. Signing in unlocks the rest.
const DefaultGuestTasteCount = database.CanonicalFreePracticeGuestTasteCount

// Settings is the curated-free-set policy stored in public.site_config.
type Settings struct {
	// Enabled applies the curated policy; off leaves access to the positional fallback.
	Enabled bool `json:"enabled"`
	// GuestTasteCount is how many leading curated problems an anonymous visitor
	// may practice (10 in the frozen v1 contract). Signing in unlocks every problem.
	GuestTasteCount int `json:"guestTasteCount"`
	// TemplateID is the plan template that holds the curated list. Reads key off
	// the is_free_set flag.
	TemplateID string `json:"templateId"`
	// Rules free whole categories (a difficulty, a course, one cell of the
	// course × difficulty grid) on top of the curated list. Unioned with it,
	// never subtractive.
	Rules Rules `json:"rules"`
	// KeepStarterProblems includes the first problem of every chapter alongside
	// the curated policy. Frozen v1 stores false; the unreadable-policy fallback
	// uses true to preserve positional access.
	KeepStarterProblems bool `json:"keepStarterProblems"`
}

// DefaultSettings is the safe fallback when the policy row is missing or unreadable.
//
// Note the fail direction: this feature's failure mode is locking practice
// away from learners because of a database blip — so it fails to OFF, which is
// not "open": it hands the decision back to the rule that ships today. There
// is no state of this package that grants more practice than the current
// product does.
func DefaultSettings() Settings {
	return Settings{
		Enabled:             false,
		GuestTasteCount:     DefaultGuestTasteCount,
		TemplateID:          DefaultTemplateID,
		KeepStarterProblems: true,
	}
}

// Equal compares two switchboards by value. Settings stopped being a
// comparable struct when it gained Rules, so `==` no longer compiles.
func (s Settings) Equal(other Settings) bool {
	return s.Enabled == other.Enabled &&
		s.GuestTasteCount == other.GuestTasteCount &&
		s.TemplateID == other.TemplateID &&
		s.KeepStarterProblems == other.KeepStarterProblems &&
		s.Rules.Equal(other.Rules)
}

// cacheTTL bounds stale reads without adding a query to each catalog item.
const cacheTTL = 15 * time.Second

// refreshTimeout bounds one shared refresh, which runs detached from the caller
// that started it so that caller's cancellation cannot fail the others.
const refreshTimeout = 5 * time.Second

type cachedSettings struct {
	value Settings
	// rules is the compiled form of value.Rules, built once per load because
	// the gate runs per catalog item on catalog renders.
	rules    *matcher
	loadedAt time.Time
}

type cachedList struct {
	ids      []string
	rank     map[string]int
	loadedAt time.Time
}

type cachedTitles struct {
	byID     map[string]string
	loadedAt time.Time
}

// Service answers whether a problem belongs to the curated free set for the
// current viewer.
//
// Both the settings and the list are cached in memory because the gate runs per
// catalog item on catalog renders, not once per request — a query there would
// be a self-inflicted DoS.
type Service struct {
	pool     *pgxpool.Pool
	settings atomic.Pointer[cachedSettings]
	list     atomic.Pointer[cachedList]
	titles   atomic.Pointer[cachedTitles]
	// cacheMu guards `gen` and every STORE of a freshly-loaded cache value
	// against a stale write racing a concurrent Invalidate*() call: a slow
	// refresh that started before an invalidation can otherwise finish after
	// it and silently resurrect the old value for a full cacheTTL. Mirrors
	// content/catalog_cache.go's catalogCacheVersion token, scoped to one
	// Service instead of a package global. Reads stay lock-free — the warm
	// cache fast path below only ever does an atomic Load — this mutex is
	// touched only on a cold refresh's commit and on invalidation.
	cacheMu sync.Mutex
	gen     uint64
	// loads shares one refresh among the callers that miss together.
	loads singleflight.Group
	// readSettings, readList, and readCourseTitles supply database reads via
	// owner ports (or test stubs) so platform/freeaccess avoids domain tables.
	readSettings     func(context.Context) Settings
	readRawSettings  func(context.Context) ([]byte, bool, error)
	readList         func(context.Context) ([]string, error)
	readCourseTitles func(context.Context, []string) (map[string]string, error)
}

// Option configures optional host callbacks passed to NewService.
type Option func(*Service)

// WithFreeSetLoader supplies the curated free-set item loader owned by
// domains/learning/prep so platform/freeaccess avoids importing domain packages.
func WithFreeSetLoader(fn func(context.Context) ([]string, error)) Option {
	return func(s *Service) {
		s.readList = fn
	}
}

// WithSettingsLoader supplies the raw freeAccess JSON loader owned by
// domains/identity/auth (public.site_config).
func WithSettingsLoader(fn func(context.Context) ([]byte, bool, error)) Option {
	return func(s *Service) {
		s.readRawSettings = fn
	}
}

// WithCourseTitleLoader supplies the course title loader owned by
// domains/learning/content (public.courses).
func WithCourseTitleLoader(fn func(context.Context, []string) (map[string]string, error)) Option {
	return func(s *Service) {
		s.readCourseTitles = fn
	}
}

// NewService builds the gate over an existing pool. A nil pool is legitimate
// (local dev without DATABASE_URL) and yields a service that reports the feature
// not configured rather than one that panics or locks.
func NewService(pool *pgxpool.Pool, opts ...Option) *Service {
	s := &Service{pool: pool}
	for _, opt := range opts {
		if opt != nil {
			opt(s)
		}
	}
	return s
}

// Settings returns the current switchboard, cached for cacheTTL.
func (s *Service) Settings(ctx context.Context) Settings {
	if s == nil {
		// A nil service means the feature was never wired; that is the rollback
		// path, so it must be OFF rather than clamped.
		return DefaultSettings()
	}
	if c := s.settings.Load(); c != nil && time.Since(c.loadedAt) < cacheTTL {
		return c.value
	}
	// A caller whose context died tells us nothing about the database, so its
	// fallback must not be cached: doing so would pin the gate OFF for the
	// whole TTL for every other request, and a single client disconnect could
	// hand the full library to every free account for 15 seconds.
	if ctx.Err() != nil {
		return DefaultSettings()
	}
	token := s.currentGeneration()
	read := s.loadSettings
	if s.readSettings != nil {
		read = s.readSettings
	}
	v, ok := s.refresh(ctx, "settings", token, func(loadCtx context.Context) any {
		if c := s.settings.Load(); c != nil && time.Since(c.loadedAt) < cacheTTL {
			return c.value
		}
		v := read(loadCtx)
		// A timed-out read is no more evidence than a cancelled one.
		if loadCtx.Err() == nil {
			s.storeSettingsIfCurrent(&cachedSettings{value: v, rules: newMatcher(v.Rules), loadedAt: time.Now()}, token)
		}
		return v
	})
	if !ok {
		return DefaultSettings()
	}
	return v.(Settings)
}

// refresh runs load once per (kind, generation) for every caller that misses
// together, detached from the caller that started it and bounded by
// refreshTimeout. ok is false when this caller gave up waiting.
func (s *Service) refresh(ctx context.Context, kind string, token uint64, load func(context.Context) any) (any, bool) {
	detached := context.WithoutCancel(ctx)
	flight := s.loads.DoChan(kind+"|"+strconv.FormatUint(token, 10), func() (any, error) {
		loadCtx, cancel := context.WithTimeout(detached, refreshTimeout)
		defer cancel()
		return load(loadCtx), nil
	})
	select {
	case <-ctx.Done():
		return nil, false
	case result := <-flight:
		return result.Val, true
	}
}

// currentGeneration snapshots the invalidation counter BEFORE a slow refresh
// starts, so the refresh's eventual store can detect whether an
// Invalidate*() ran while it was in flight.
func (s *Service) currentGeneration() uint64 {
	s.cacheMu.Lock()
	defer s.cacheMu.Unlock()
	return s.gen
}

// storeSettingsIfCurrent commits a freshly-loaded settings cache only if no
// invalidation happened since `token` was captured — otherwise the store is
// dropped and the next reader simply refreshes again.
func (s *Service) storeSettingsIfCurrent(v *cachedSettings, token uint64) {
	s.cacheMu.Lock()
	defer s.cacheMu.Unlock()
	if s.gen == token {
		s.settings.Store(v)
	}
}

// storeListIfCurrent is listSnapshot's flavor of storeSettingsIfCurrent.
func (s *Service) storeListIfCurrent(v *cachedList, token uint64) {
	s.cacheMu.Lock()
	defer s.cacheMu.Unlock()
	if s.gen == token {
		s.list.Store(v)
	}
}

// storeTitlesIfCurrent is CourseTitles's flavor of storeSettingsIfCurrent.
func (s *Service) storeTitlesIfCurrent(v *cachedTitles, token uint64) {
	s.cacheMu.Lock()
	defer s.cacheMu.Unlock()
	if s.gen == token {
		s.titles.Store(v)
	}
}

// rulesMatcher returns the compiled rules for the current settings, reusing the
// cached compilation when the settings cache is warm.
func (s *Service) rulesMatcher(ctx context.Context) *matcher {
	if s == nil {
		return nil
	}
	if c := s.settings.Load(); c != nil && time.Since(c.loadedAt) < cacheTTL {
		if c.rules != nil {
			return c.rules
		}
		return newMatcher(c.value.Rules)
	}
	return newMatcher(s.Settings(ctx).Rules)
}

// RuleFree reports whether a rule frees an item in this course at this
// difficulty. Membership only — it does not consult Enabled; Active does that.
func (s *Service) RuleFree(ctx context.Context, courseID, difficulty string) bool {
	return s.rulesMatcher(ctx).match(courseID, difficulty)
}

// RulesExtendToGuests reports whether rule matches are practiceable while
// signed OUT. Off by default: rules describe what a free ACCOUNT gets.
func (s *Service) RulesExtendToGuests(ctx context.Context) bool {
	m := s.rulesMatcher(ctx)
	return m != nil && m.any && m.guestPreview
}

// KeepStarterProblems reports whether positional chapter access applies
// alongside the curated list and rules.
func (s *Service) KeepStarterProblems(ctx context.Context) bool {
	if s == nil {
		return true
	}
	return s.Settings(ctx).KeepStarterProblems
}

// InvalidateList drops the cached curated list after plan-template changes.
func (s *Service) InvalidateList() {
	if s == nil {
		return
	}
	s.cacheMu.Lock()
	defer s.cacheMu.Unlock()
	s.gen++
	s.list.Store(nil)
	s.titles.Store(nil)
}

// CourseTitles resolves the display titles of the chapters the rules free.
//
// Cached like everything else here, and for the same reason: this rides the
// PUBLIC site-config response, which is `no-cache` and on the boot path of
// every visitor. An uncached join there is one query per page load for a string
// that changes when an operator renames a course.
//
// A failed lookup yields an empty map rather than an error: the caller drops
// unnamed chapters from its sentence, which costs a clause, where failing the
// site-config request would cost the whole boot.
func (s *Service) CourseTitles(ctx context.Context) map[string]string {
	if s == nil {
		return map[string]string{}
	}
	if c := s.titles.Load(); c != nil && time.Since(c.loadedAt) < cacheTTL {
		return c.byID
	}
	// Same rule as Settings: a cancelled caller says nothing about the
	// database, so its empty result must not be cached for everyone else.
	if ctx.Err() != nil {
		return map[string]string{}
	}
	token := s.currentGeneration()
	ids := s.Settings(ctx).Rules.CourseIDs
	out, ok := s.refresh(ctx, "titles|"+strings.Join(ids, "\x00"), token, func(loadCtx context.Context) any {
		if c := s.titles.Load(); c != nil && time.Since(c.loadedAt) < cacheTTL {
			return c.byID
		}
		out := s.loadCourseTitles(loadCtx, ids)
		if loadCtx.Err() == nil {
			s.storeTitlesIfCurrent(&cachedTitles{byID: out, loadedAt: time.Now()}, token)
		}
		return out
	})
	if !ok {
		return map[string]string{}
	}
	return out.(map[string]string)
}

func (s *Service) loadCourseTitles(ctx context.Context, ids []string) map[string]string {
	out := map[string]string{}
	if s.readCourseTitles == nil || len(ids) == 0 {
		return out
	}
	loaded, err := s.readCourseTitles(ctx, ids)
	if err != nil {
		slog.WarnContext(ctx, "freeaccess: course title lookup failed", "error", err)
		return out
	}
	if loaded == nil {
		return out
	}
	return loaded
}

func (s *Service) loadSettings(ctx context.Context) Settings {
	if s.readRawSettings == nil {
		return DefaultSettings()
	}
	raw, found, err := s.readRawSettings(ctx)
	if err != nil {
		if ctx.Err() == nil {
			slog.WarnContext(ctx, "freeaccess: load settings failed — falling back to defaults", "error", err)
		}
		return DefaultSettings()
	}
	if !found {
		return DefaultSettings()
	}
	out := DefaultSettings()
	if err := json.Unmarshal(raw, &out); err != nil {
		slog.WarnContext(ctx, "freeaccess: settings row is not valid JSON — falling back to defaults", "error", err)
		return DefaultSettings()
	}
	return sanitize(out)
}

func sanitize(in Settings) Settings {
	if in.GuestTasteCount < 0 {
		in.GuestTasteCount = 0
	}
	in.TemplateID = strings.TrimSpace(in.TemplateID)
	if in.TemplateID == "" {
		in.TemplateID = DefaultTemplateID
	}
	in.Rules = sanitizeRules(in.Rules)
	return in
}

// Enabled reports the raw switch, ignoring whether a list actually exists.
// Callers gating content want Active instead.
func (s *Service) Enabled(ctx context.Context) bool {
	if s == nil {
		return false
	}
	return s.Settings(ctx).Enabled
}

// Active is the one predicate the practice gate should ask. It is false when the
// switch is off, when the settings row is missing, and when the curated list is
// empty or unreadable AND no rule frees anything — in every one of those cases
// the product behaves exactly as it does today. An empty policy must never mean
// "nothing is practiceable".
//
// Rules alone are enough to make the set active: "every Easy problem is free"
// is a complete policy, and requiring a curated list beside it would mean a
// database blip on the list query silently narrowed the free tier.
func (s *Service) Active(ctx context.Context) bool {
	if s == nil {
		return false
	}
	if !s.Settings(ctx).Enabled {
		return false
	}
	// Reuses the matcher already compiled and cached by rulesMatcher, rather
	// than settings.Rules.HasRules() — which allocates and populates a fresh
	// matcher (three maps) on every call. Active runs once per problem-kind
	// catalog item on every catalog render and once per placement inside the
	// batch progress/attempts/reviews-sync endpoints, so a reallocation here
	// is a reallocation per item per request, not a one-off.
	if s.rulesMatcher(ctx).any {
		return true
	}
	return len(s.ItemIDs(ctx)) > 0
}

// ItemIDs returns the curated item ids in authored order. It reports list
// MEMBERSHIP only and does not consult the Enabled switch — Active does that —
// so the console can inspect the stored list while the feature is off.
func (s *Service) ItemIDs(ctx context.Context) []string {
	snap := s.listSnapshot(ctx)
	if snap == nil || len(snap.ids) == 0 {
		return []string{}
	}
	out := make([]string, len(snap.ids))
	copy(out, snap.ids)
	return out
}

// Rank is the item's 0-based position in the curated list, or -1 when the item
// is not curated. Like ItemIDs it answers membership, not policy.
func (s *Service) Rank(ctx context.Context, itemID string) int {
	itemID = strings.TrimSpace(itemID)
	if itemID == "" {
		return -1
	}
	snap := s.listSnapshot(ctx)
	if snap == nil {
		return -1
	}
	if r, ok := snap.rank[itemID]; ok {
		return r
	}
	return -1
}

// GuestPracticeable reports whether an ANONYMOUS visitor may practice this
// problem: it must be curated, and inside the leading GuestTasteCount entries.
// Signing in with a free account lifts this to the whole curated set, which is
// Rank(...) >= 0.
//
// It answers false whenever the feature is inactive: with the curated set off,
// the legacy rule — not this package — decides what a guest may practice.
func (s *Service) GuestPracticeable(ctx context.Context, itemID string) bool {
	if s == nil || !s.Active(ctx) {
		return false
	}
	limit := s.Settings(ctx).GuestTasteCount
	if limit <= 0 {
		return false
	}
	rank := s.Rank(ctx, itemID)
	return rank >= 0 && rank < limit
}

// listSnapshot returns the cached curated list, refreshing it past its TTL.
//
// A failed load is cached as an EMPTY list rather than left uncached: an empty
// list makes Active false, which is the status-quo behaviour we want during an
// outage, and caching it stops a database blip from turning every catalog render
// into a fresh failing query.
func (s *Service) listSnapshot(ctx context.Context) *cachedList {
	if s == nil {
		return nil
	}
	if c := s.list.Load(); c != nil && time.Since(c.loadedAt) < cacheTTL {
		return c
	}
	read := s.readList
	if read == nil {
		return nil
	}
	// Same rule as Settings: a cancelled caller is not evidence about the
	// list, so serve the previous snapshot if we have one rather than caching
	// an empty one that disables the gate for everybody.
	previous := func() *cachedList {
		if prev := s.list.Load(); prev != nil {
			return prev
		}
		return &cachedList{rank: map[string]int{}, loadedAt: time.Time{}}
	}
	if ctx.Err() != nil {
		return previous()
	}
	token := s.currentGeneration()
	snap, ok := s.refresh(ctx, "list", token, func(loadCtx context.Context) any {
		if c := s.list.Load(); c != nil && time.Since(c.loadedAt) < cacheTTL {
			return c
		}
		ids, err := read(loadCtx)
		if err != nil {
			if loadCtx.Err() != nil {
				return previous()
			}
			slog.WarnContext(loadCtx, "freeaccess: curated list refresh failed — treating the free set as not configured", "error", err)
			ids = nil
		}
		snap := &cachedList{ids: ids, rank: make(map[string]int, len(ids)), loadedAt: time.Now()}
		for i, id := range ids {
			if _, dup := snap.rank[id]; dup {
				continue
			}
			snap.rank[id] = i
		}
		s.storeListIfCurrent(snap, token)
		return snap
	})
	if !ok {
		return previous()
	}
	return snap.(*cachedList)
}
