package admin

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const frozenFreePracticeVersion = "v1"

// SetFreeAccessService wires the curated free set into the admin routes.
// Without it the endpoints answer 503 rather than 404, so the admin app can
// render the workbench and explain why it is inert rather than 404ing.
func (h *Handler) SetFreeAccessService(svc *freeaccess.Service) {
	h.freeAccess = svc
}

func (h *Handler) registerFreeSetRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/learn/free-set", h.handleGetFreeSet)
	mux.HandleFunc("PUT /api/admin/learn/free-set", h.handlePutFreeSet)
}

// freeSetAdmin authorizes a curated-free-set request. The list decides what a
// non-subscriber may practice, so it follows site config (full admin only)
// rather than the wider support boundary.
func (h *Handler) freeSetAdmin(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.freeSetAdminWith(w, r, (*identitykit.Profile).CanManageSiteConfig)
}

// permFreeSetRead also admits Content Studio, whose Free access panel displays
// the policy read-only. Changing it stays with site config.
func permFreeSetRead(p *identitykit.Profile) bool {
	return p.CanViewModule(identitykit.ModuleContent) || p.CanManageSiteConfig()
}

func (h *Handler) freeSetAdminWith(
	w http.ResponseWriter, r *http.Request, allowed func(*identitykit.Profile) bool,
) (*identitykit.Profile, bool) {
	p, ok := h.adminProfileWith(w, r, allowed)
	if !ok {
		return nil, false
	}
	if h.freeAccess == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "free set service unavailable")
		return nil, false
	}
	return p, true
}

// FreeLibraryFilter keeps the curated ids whose problem the content paywall
// leaves in the Free library. Satisfied by *content.Handler.
type FreeLibraryFilter interface {
	FreeLibraryItemIDs(ctx context.Context, ids []string) ([]string, bool)
}

// SetFreeLibraryFilter wires the paywall check the public free set is derived
// through. Without it the public block lists the curated set as authored.
func (h *Handler) SetFreeLibraryFilter(filter FreeLibraryFilter) {
	h.freeLibrary = filter
}

// freeLibraryLookupTimeout bounds the public site config's wait on that check.
// It reads the catalog snapshot, which an expired TTL or a cold replica rebuilds
// from the database; the config is on every visitor's boot path and otherwise
// answers from memory, so a slow build must not hold it to the API deadline
// (a 503). The build keeps running detached and the next request reads it.
var freeLibraryLookupTimeout = 2 * time.Second

// publicFreeItemIDs is the curated list as the public config states it: only
// the steps the paywall leaves free. The Free Practice Plan keeps all 24 steps
// (five are Pro since migration 330, and a problem paywall outranks curated
// membership), but `freeAccess.itemIds` answers "what is free", and listing a
// Pro step there told every client a locked problem was free.
//
// The guest window is restated over the narrowed list: the public count is how
// many of the authored first guestTasteCount steps survive, so "the first N of
// the public list" names exactly the problems the server's window names.
//
// An unreadable catalog or paywall registry keeps the authored list: the
// client already drops Pro problems by their stamped tier, so the fallback
// shows nothing the catalog does not. So does a lookup that outlasts
// freeLibraryLookupTimeout.
func publicFreeItemIDs(
	ctx context.Context, ids []string, guestTaste int, filter FreeLibraryFilter,
) ([]string, int) {
	if filter == nil || len(ids) == 0 {
		return ids, guestTaste
	}
	lookupCtx, cancel := context.WithTimeout(ctx, freeLibraryLookupTimeout)
	free, ok := filter.FreeLibraryItemIDs(lookupCtx, ids)
	cancel()
	if !ok {
		return ids, guestTaste
	}
	keep := make(map[string]bool, len(free))
	for _, id := range free {
		keep[id] = true
	}
	window := 0
	for i, id := range ids {
		if i >= guestTaste {
			break
		}
		if keep[id] {
			window++
		}
	}
	if free == nil {
		free = []string{}
	}
	return free, window
}

// freeAccessPublicBlock is the freeAccess section of the public site config.
//
// Split out of the handler so its contract can be asserted without a database:
// the invariant that matters is that a service which can read nothing reports
// the feature OFF, never omits `enabled`, and never reports an empty list as an
// active one. `enabled` is Active() rather than the raw switch for that reason.
//
// Nil means "do not publish the section at all" — the rollback state, in which
// the learner app falls back to its own defaults.
func freeAccessPublicBlock(
	ctx context.Context, svc *freeaccess.Service, filter FreeLibraryFilter,
) map[string]any {
	if svc == nil {
		return nil
	}
	s := svc.Settings(ctx)
	// Cached in the service: this response is `no-cache` and on every
	// visitor's boot path, so the title join must not run per request.
	courseTitles := svc.CourseTitles(ctx)
	itemIDs, guestTaste := publicFreeItemIDs(ctx, svc.ItemIDs(ctx), s.GuestTasteCount, filter)
	return map[string]any{
		"enabled":             svc.Active(ctx),
		"guestTasteCount":     guestTaste,
		"itemIds":             itemIDs,
		"keepStarterProblems": s.KeepStarterProblems,
		// Rules are published rather than expanded to ids on purpose: the
		// learner app already holds the catalog, and a materialized list would
		// be both large and stale the moment a problem is added or re-rated.
		"rules": map[string]any{
			"difficulties":       s.Rules.Difficulties,
			"courseIds":          s.Rules.CourseIDs,
			"courseDifficulties": s.Rules.CourseDifficulties,
			"guestPreview":       s.Rules.GuestPreview,
			// Titles ride along because the surfaces that state the policy in a
			// sentence — /pricing, the landing band — render without the
			// catalog loaded, and a rule that cannot be named gets dropped from
			// the sentence rather than printed as an id.
			"courseTitles": courseTitles,
		},
	}
}

// freeSetView reports the fixed policy and how much of its list remains public.
type freeSetView struct {
	Settings      freeaccess.Settings `json:"settings"`
	ItemIDs       []string            `json:"itemIds"`
	PolicyVersion string              `json:"policyVersion"`
	Editable      bool                `json:"editable"`
	// ResolvedCount is how many curated ids still point at a public problem.
	ResolvedCount int `json:"resolvedCount"`
	// Active is the learner-facing gate. It is false when the switch is off or
	// both the curated list and category rules are empty.
	Active bool `json:"active"`
}

func (h *Handler) freeSetView(ctx context.Context) (freeSetView, error) {
	ids := h.freeAccess.ItemIDs(ctx)
	resolved, err := h.resolvedFreeSetCount(ctx, ids)
	if err != nil {
		return freeSetView{}, err
	}
	return freeSetView{
		Settings:      h.freeAccess.Settings(ctx),
		ItemIDs:       ids,
		PolicyVersion: frozenFreePracticeVersion,
		ResolvedCount: resolved,
		Active:        h.freeAccess.Active(ctx),
	}, nil
}

// Match the public problem preview: a live item also needs a live problem,
// course, and (when assigned) topic. Counting only the item row made the admin
// report say a retired problem was still available to learners.
const resolvedFreeSetCountSQL = `
select count(*)::int
from public.items i
join public.problems p on p.id = i.problem_id and p.archived_at is null
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id
  and t.course_id = i.course_id and t.archived_at is null
where i.id = any($1::text[])
  and i.kind = 'problem'
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or t.id is not null)`

// resolvedFreeSetCount counts curated ids learners can still open.
func (h *Handler) resolvedFreeSetCount(ctx context.Context, ids []string) (int, error) {
	if h.db == nil || h.db.Pool() == nil {
		return 0, errors.New("free set database unavailable")
	}
	var n int
	err := h.db.Pool().QueryRow(ctx, resolvedFreeSetCountSQL, ids).Scan(&n)
	if err != nil {
		return 0, err
	}
	return n, nil
}

func (h *Handler) handleGetFreeSet(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.freeSetAdminWith(w, r, permFreeSetRead); !ok {
		return
	}
	view, err := h.freeSetView(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "free set availability unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, view)
}

// The v1 list is part of the shipped public preview contract. A later editable
// policy needs its own version and release; this endpoint cannot change v1.
func (h *Handler) handlePutFreeSet(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.freeSetAdmin(w, r); !ok {
		return
	}
	httputil.WriteErr(w, http.StatusConflict, "Free Practice v1 is fixed")
}
