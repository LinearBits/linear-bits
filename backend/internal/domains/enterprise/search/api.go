// Package search provides unified cross-domain full-text search over
// Learn, Collab, Knowledge, Support, Bookings, Jobs, People, and active
// ERP workspace entities.
package search

import (
	"context"
	"log/slog"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/textutil"
)

const (
	defaultLimit = 20
	maxLimit     = 40
	minQueryLen  = 2
	// maxQueryRunes bounds what is forwarded to websearch_to_tsquery and to the
	// trigram similarity() evaluated against every candidate row.
	maxQueryRunes = 200
)

// Hit is one ranked search result across any platform domain.
type Hit struct {
	Kind       string  `json:"kind"`
	Category   string  `json:"category,omitempty"`
	ID         string  `json:"id"`
	Title      string  `json:"title"`
	Subtitle   string  `json:"subtitle,omitempty"`
	URL        string  `json:"url,omitempty"`
	TenantID   string  `json:"tenantId,omitempty"`
	TenantName string  `json:"tenantName,omitempty"`
	Score      float64 `json:"score"`
}

// Store runs owner-scoped FTS queries across Pad's owned tables.
type Store interface {
	Search(ctx context.Context, ownerID, query string, limit int) ([]Hit, error)
}

// JobsSearcher searches a member's career entities (resumes, applications, companies).
type JobsSearcher interface {
	SearchJobs(ctx context.Context, profileID, query string, limit int) ([]Hit, error)
}

// ERPSearcher searches tenant-RLS-scoped entities across the member's ERP workspaces.
type ERPSearcher interface {
	SearchERP(ctx context.Context, profileID, verifiedEmail, tenantID, query string, limit int) ([]Hit, error)
}

// PeopleSearcher searches platform members for authorized staff callers.
type PeopleSearcher interface {
	SearchPeople(ctx context.Context, query string, limit int) ([]Hit, error)
}

// ModuleSearcher allows mounted extension/platform modules to participate in /api/search.
type ModuleSearcher interface {
	Name() string
	Search(ctx context.Context, profileID, query string, limit int) ([]extcontract.SearchHit, error)
}

// Handler serves GET /api/search.
type Handler struct {
	repo    Store
	auth    identitykit.Authenticator
	jobs    JobsSearcher
	erp     ERPSearcher
	people  PeopleSearcher
	extraMu sync.RWMutex
	extra   []ModuleSearcher
}

// HandlerOption configures optional Handler collaborators at construction time.
type HandlerOption func(*Handler)

// WithCrossModuleSources wires optional Jobs, ERP, and staff People search ports.
func WithCrossModuleSources(jobs JobsSearcher, erp ERPSearcher, people PeopleSearcher) HandlerOption {
	return func(h *Handler) {
		h.jobs = jobs
		h.erp = erp
		h.people = people
	}
}

func NewHandler(repo Store, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{repo: repo, auth: auth}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// AddModuleSearcher registers an additional dynamic module search provider.
func (h *Handler) AddModuleSearcher(searcher ModuleSearcher) {
	if h == nil || searcher == nil {
		return
	}
	h.extraMu.Lock()
	defer h.extraMu.Unlock()
	h.extra = append(h.extra, searcher)
}

func (h *Handler) Register(mux httproute.Router) {
	httproute.With(mux, httproute.Access(httproute.User)).HandleFunc("GET /api/search", h.handleSearch)
}

func requireSignedIn(p *identitykit.Profile) (int, string) {
	if p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		return http.StatusUnauthorized, "sign in required"
	}
	return 0, ""
}

func categoryForKind(kind string) string {
	switch kind {
	case "course", "problem", "lesson", "plan", "game":
		return "learn"
	case "canvas", "room":
		return "collab"
	case "interview", "resume", "job_application", "company":
		return "jobs"
	case "article", "knowledge", "erp_document":
		return "knowledge"
	case "ticket", "erp_ticket":
		return "support"
	case "booking":
		return "bookings"
	case "person":
		return "people"
	default:
		if strings.HasPrefix(kind, "erp_") {
			return "erp"
		}
		return "learn"
	}
}

func hitMatchesScope(hit Hit, scope string) bool {
	switch scope {
	case "", "all":
		return true
	case "erp":
		return hit.Category == "erp" || strings.HasPrefix(hit.Kind, "erp_")
	case "jobs":
		return hit.Category == "jobs"
	case "learn":
		return !strings.HasPrefix(hit.Kind, "erp_") && hit.Category != "erp" && hit.Category != "jobs"
	default:
		return hit.Category == scope
	}
}

func filterHits(hits []Hit, scope string) []Hit {
	filtered := make([]Hit, 0, len(hits))
	for _, hit := range hits {
		if hit.Category == "" {
			hit.Category = categoryForKind(hit.Kind)
		}
		if !hitMatchesScope(hit, scope) {
			continue
		}
		filtered = append(filtered, hit)
	}
	return filtered
}

func (h *Handler) handleSearch(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if h.auth == nil || h.repo == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return
	}
	p, code, msg := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if code, msg := requireSignedIn(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}

	raw := r.URL.Query().Get("q")
	// Postgres text parameters reject NUL and invalid UTF-8 outright, so a query
	// carrying either could only ever come back as a 500.
	if strings.ContainsRune(raw, 0) || !utf8.ValidString(raw) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid query")
		return
	}
	q := strings.TrimSpace(raw)
	if utf8.RuneCountInString(q) < minQueryLen {
		httputil.WriteJSON(w, http.StatusOK, searchResponse{
			Hits:   []Hit{},
			Groups: map[string][]Hit{},
		})
		return
	}
	q = strings.TrimSpace(textutil.ClipRunes(q, maxQueryRunes))

	limit := defaultLimit
	if rawLim := strings.TrimSpace(r.URL.Query().Get("limit")); rawLim != "" {
		if n, err := strconv.Atoi(rawLim); err == nil && n > 0 {
			limit = n
		}
	}
	if limit > maxLimit {
		limit = maxLimit
	}

	scope := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("scope")))
	tenantID := strings.TrimSpace(r.URL.Query().Get("tenant_id"))
	if tenantID != "" {
		if _, err := database.ParseUUID(tenantID); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid tenant_id")
			return
		}
	}

	h.extraMu.RLock()
	extraSearchers := append([]ModuleSearcher(nil), h.extra...)
	h.extraMu.RUnlock()

	// Run enabled search backends concurrently with bounded fan-out while
	// preserving deterministic merge order and core-vs-optional error semantics.
	const (
		slotCore = iota
		slotJobs
		slotERP
		slotPeople
		slotExtraBase
	)
	buckets := make([][]Hit, slotExtraBase+len(extraSearchers))
	var coreErr error
	eg, _ := safe.NewErrGroup(ctx)
	eg.SetLimit(4)

	// The core store also returns "jobs" hits (interview sessions).
	if scope == "" || scope == "all" || scope == "learn" || scope == "collab" || scope == "knowledge" || scope == "support" || scope == "bookings" || scope == "jobs" {
		eg.Go("search.core", func(gctx context.Context) error {
			var (
				coreHits []Hit
				err      error
			)
			if scoped, ok := h.repo.(interface {
				SearchScoped(ctx context.Context, ownerID, query string, limit int, scope string) ([]Hit, error)
			}); ok {
				coreHits, err = scoped.SearchScoped(gctx, p.ID, q, limit, scope)
			} else {
				coreHits, err = h.repo.Search(gctx, p.ID, q, limit)
			}
			if err != nil {
				coreErr = err
				//nolint:nilerr // captured in coreErr so sibling search buckets still finish
				return nil
			}
			buckets[slotCore] = coreHits
			return nil
		})
	}

	if h.jobs != nil && (scope == "" || scope == "all" || scope == "jobs") {
		eg.Go("search.jobs", func(gctx context.Context) error {
			if jobHits, err := h.jobs.SearchJobs(gctx, p.ID, q, min(limit, 12)); err != nil {
				slog.WarnContext(gctx, "search: jobs search failed", "error", err)
			} else {
				buckets[slotJobs] = jobHits
			}
			return nil
		})
	}

	if h.erp != nil && p.EmailVerifiedAt != nil && strings.TrimSpace(p.Email) != "" && !p.IsSuspended() &&
		(scope == "" || scope == "all" || scope == "erp" || scope == "knowledge" || scope == "support") {
		eg.Go("search.erp", func(gctx context.Context) error {
			if erpHits, err := h.erp.SearchERP(gctx, p.ID, p.Email, tenantID, q, min(limit, 15)); err != nil {
				slog.WarnContext(gctx, "search: erp search failed", "error", err)
			} else {
				buckets[slotERP] = erpHits
			}
			return nil
		})
	}

	if h.people != nil && p.HasAdminPanelAccess() && p.CanManageUsers() &&
		(scope == "" || scope == "all" || scope == "people") {
		eg.Go("search.people", func(gctx context.Context) error {
			if peopleHits, err := h.people.SearchPeople(gctx, q, min(limit, 8)); err != nil {
				slog.WarnContext(gctx, "search: people search failed", "error", err)
			} else {
				buckets[slotPeople] = peopleHits
			}
			return nil
		})
	}

	for idx, searcher := range extraSearchers {
		modName := strings.ToLower(strings.TrimSpace(searcher.Name()))
		if scope != "" && scope != "all" && scope != modName && scope != "learn" {
			continue
		}
		slot := slotExtraBase + idx
		s := searcher
		name := modName
		eg.Go("search.module."+name, func(gctx context.Context) error {
			modHits, err := s.Search(gctx, p.ID, q, min(limit, 8))
			if err != nil {
				slog.WarnContext(gctx, "search: module search failed", "module", name, "error", err)
				return nil
			}
			converted := make([]Hit, 0, len(modHits))
			for _, mh := range modHits {
				cat := strings.TrimSpace(mh.Category)
				if cat == "" {
					cat = name
				}
				converted = append(converted, Hit{
					Kind:     mh.Kind,
					Category: cat,
					ID:       mh.ID,
					Title:    mh.Title,
					Subtitle: mh.Subtitle,
					URL:      mh.URL,
					Score:    mh.Score,
				})
			}
			buckets[slot] = converted
			return nil
		})
	}

	_ = eg.Wait()
	if coreErr != nil {
		httputil.LogAndWriteErrForRequest(w, r, coreErr, http.StatusInternalServerError, "search failed")
		return
	}
	hits := make([]Hit, 0, limit)
	for _, b := range buckets {
		hits = append(hits, b...)
	}

	filtered := filterHits(hits, scope)

	sort.SliceStable(filtered, func(i, j int) bool {
		if filtered[i].Score != filtered[j].Score {
			return filtered[i].Score > filtered[j].Score
		}
		return filtered[i].Title < filtered[j].Title
	})
	if len(filtered) > limit {
		filtered = filtered[:limit]
	}

	groups := make(map[string][]Hit)
	for _, hit := range filtered {
		groups[hit.Category] = append(groups[hit.Category], hit)
	}

	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, searchResponse{
		Hits:   filtered,
		Groups: groups,
	})
}

type searchResponse struct {
	Hits   []Hit            `json:"hits"`
	Groups map[string][]Hit `json:"groups"`
}
