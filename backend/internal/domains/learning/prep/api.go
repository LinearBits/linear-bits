// Package prep manages study plans, daily questions, and user preparation tracking.
package prep

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const maxPrepPlanTitle = 200
const maxPrepPlanItems = 500
const maxPrepPlanItemID = 200

// A multi-week schedule stores its per-week item ids here, so the cap has to
// hold every id a plan may carry, not only the session generator's settings.
const maxGenerationParamsBytes = 64 << 10
const maxPrepRequestBytes = 256 << 10

func requireSignedIn(p *identitykit.Profile) (int, string) {
	if p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		return http.StatusUnauthorized, "sign in required"
	}
	return 0, ""
}

func sanitizePrepPlanTitle(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return "Untitled plan"
	}
	runes := []rune(s)
	if len(runes) > maxPrepPlanTitle {
		s = string(runes[:maxPrepPlanTitle])
	}
	return s
}

func decodePrepJSON(w http.ResponseWriter, r *http.Request, dst any, optional bool) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxPrepRequestBytes)
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(dst); err != nil {
		if optional && errors.Is(err, io.EOF) {
			return true
		}
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		}
		return false
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		}
		return false
	}
	return true
}

// jsonHasNUL reports whether raw holds a \u0000 in any string or key. jsonb
// refuses that escape (SQLSTATE 22P05), so storing it could only fail as a 500.
func jsonHasNUL(raw json.RawMessage) bool {
	var v any
	if err := json.Unmarshal(raw, &v); err != nil {
		return false
	}
	var walk func(any) bool
	walk = func(v any) bool {
		switch node := v.(type) {
		case string:
			return strings.ContainsRune(node, 0)
		case []any:
			for _, child := range node {
				if walk(child) {
					return true
				}
			}
		case map[string]any:
			for key, child := range node {
				if strings.ContainsRune(key, 0) || walk(child) {
					return true
				}
			}
		}
		return false
	}
	return walk(v)
}

func validatePrepItemIDs(ids []string) (map[string]bool, string) {
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		if strings.TrimSpace(id) == "" || strings.TrimSpace(id) != id ||
			len(id) > maxPrepPlanItemID || strings.ContainsRune(id, 0) {
			return nil, "invalid item id"
		}
		if seen[id] {
			return nil, "duplicate item id"
		}
		seen[id] = true
	}
	return seen, ""
}

// canonicalPrepItemIDs resolves each retired twin (itemalias) in a request's
// item list to its canonical item, before validation and the catalog gate.
// The twin of an id the list already names is dropped instead of reading as a
// duplicate; every other id, a padded or repeated one included, is left for
// validatePrepItemIDs to judge as before.
func canonicalPrepItemIDs(ids []string) []string {
	if ids == nil {
		return nil
	}
	out := make([]string, 0, len(ids))
	listed := make(map[string]bool, len(ids))
	viaAlias := make(map[string]bool)
	for _, id := range ids {
		canonical, retired := itemalias.Lookup(id)
		if retired {
			if listed[canonical] {
				continue
			}
			id = canonical
			viaAlias[id] = true
		} else if viaAlias[id] {
			continue
		}
		listed[id] = true
		out = append(out, id)
	}
	return out
}

// Store defines the data access methods required by this domain.
type Store interface {
	ListPrepPlans(ctx context.Context, ownerID string) ([]PrepPlanSummary, error)
	ListFullPrepPlans(ctx context.Context, ownerID string) ([]PrepPlan, error)
	CreatePrepPlan(ctx context.Context, ownerID, title, origin string, sourceTemplateID *string, generationParams json.RawMessage, itemIDs []string) (*PrepPlan, error)
	GetPrepPlan(ctx context.Context, id, ownerID string) (*PrepPlan, error)
	UpdatePrepPlan(ctx context.Context, id, ownerID string, title, notes *string, itemIDs []string, completedItems map[string]bool) (*PrepPlan, bool, error)
	AppendPrepPlanItems(ctx context.Context, id, ownerID string, itemIDs []string) (*PrepPlan, bool, error)
	// ApplyPrepPlanCompletion marks add complete and remove incomplete against
	// the stored set, leaving every other item's completion as it is.
	ApplyPrepPlanCompletion(ctx context.Context, id, ownerID string, add, remove []string) (*PrepPlan, bool, error)
	DeletePrepPlan(ctx context.Context, id, ownerID string) (bool, error)
	// UpdatePrepPlanArchived hides a plan from the working list or restores it.
	// It reports false when the plan is missing or owned by someone else.
	UpdatePrepPlanArchived(ctx context.Context, id, ownerID string, archived bool) (*time.Time, bool, error)
}

type Handler struct {
	repo      Store
	auth      identitykit.Authenticator
	flags     featureflags.Gate
	generator SessionDraftGenerator
	itemGate  ItemAccessGate
	templates planTemplateCache
}

// HandlerOption configures optional dependencies on a prep Handler.
type HandlerOption func(*Handler)

// WithFeatureGate wires the release flag gate for prep plans.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

// WithSessionGenerator wires draft session generation into prep handlers.
func WithSessionGenerator(g SessionDraftGenerator) HandlerOption {
	return func(h *Handler) { h.generator = g }
}

// WithItemAccessGate wires the content policy bridge for plan items.
func WithItemAccessGate(gate ItemAccessGate) HandlerOption {
	return func(h *Handler) { h.itemGate = gate }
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

func (h *Handler) ownerProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if code, msg := requireSignedIn(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	return p, true
}

func (h *Handler) storeAvailable(w http.ResponseWriter) bool {
	if h.repo != nil {
		return true
	}
	httputil.WriteErr(w, http.StatusServiceUnavailable, "prep plans unavailable")
	return false
}

func (h *Handler) Register(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User),
		httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	open := httproute.With(mux, httproute.Access(httproute.Public), httproute.Free())
	saved.HandleFunc("GET /api/prep-plans", h.handleListPrepPlans)
	saved.HandleFunc("POST /api/prep-plans", h.handleCreatePrepPlan)
	// Literal segments outrank {id} in Go 1.22 routing, so these never shadow.
	open.HandleFunc("GET /api/prep-plans/templates", h.handleListPlanTemplates)
	free.HandleFunc("POST /api/prep-plans/generate", h.handleGeneratePrepPlan)
	saved.HandleFunc("GET /api/prep-plans/{id}", h.handleGetPrepPlan)
	saved.HandleFunc("PUT /api/prep-plans/{id}", h.handleUpdatePrepPlan)
	saved.HandleFunc("POST /api/prep-plans/{id}/refresh-free-set", h.handleRefreshFreePracticePlan)
	saved.HandleFunc("POST /api/prep-plans/{id}/archive", h.handleArchivePrepPlan)
	saved.HandleFunc("POST /api/prep-plans/{id}/restore", h.handleRestorePrepPlan)
	free.HandleFunc("DELETE /api/prep-plans/{id}", h.handleDeletePrepPlan)
}

func (h *Handler) handleRefreshFreePracticePlan(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	id := r.PathValue("id")
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if code, msg := h.requirePlansAccess(ctx, p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if !h.storeAvailable(w) {
		return
	}
	var body struct {
		ItemIDs []string `json:"itemIds"`
	}
	if !decodePrepJSON(w, r, &body, false) {
		return
	}
	body.ItemIDs = canonicalPrepItemIDs(body.ItemIDs)
	if len(body.ItemIDs) == 0 || len(body.ItemIDs) > maxPrepPlanItems {
		httputil.WriteErr(w, http.StatusBadRequest, "itemIds required")
		return
	}
	requested, msg := validatePrepItemIDs(body.ItemIDs)
	if msg != "" {
		httputil.WriteErr(w, http.StatusBadRequest, msg)
		return
	}
	current, err := h.repo.GetPrepPlan(ctx, id, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if current == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if current.Origin != "template" || current.SourceTemplateID == "" {
		httputil.WriteErr(w, http.StatusForbidden, "only Free Practice plans can be refreshed")
		return
	}
	tpl, err := h.publishedTemplate(ctx, current.SourceTemplateID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "template lookup failed")
		return
	}
	if tpl == nil || !tpl.IsFreeSet {
		httputil.WriteErr(w, http.StatusForbidden, "only Free Practice plans can be refreshed")
		return
	}
	ordered := make([]string, 0, len(requested))
	for _, itemID := range tpl.ItemIDs {
		if requested[itemID] {
			ordered = append(ordered, itemID)
			delete(requested, itemID)
		}
	}
	if len(requested) != 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "item is not in the published Free Practice set")
		return
	}
	currentIDs := make(map[string]bool, len(current.Items))
	for _, item := range current.Items {
		currentIDs[item.ItemID] = true
	}
	added := make([]string, 0, len(ordered))
	for _, itemID := range ordered {
		if !currentIDs[itemID] {
			added = append(added, itemID)
		}
	}
	if len(current.Items)+len(added) > maxPrepPlanItems {
		httputil.WriteErr(w, http.StatusBadRequest, "too many plan items")
		return
	}
	locked, accessOK := h.lockedItems(w, ctx, p, added)
	if !accessOK || rejectLockedPrepItems(w, added, locked) {
		return
	}
	plan, ok, err := h.repo.AppendPrepPlanItems(ctx, id, p.ID, ordered)
	if err != nil {
		if errors.Is(err, errTooManyPrepPlanItems) {
			httputil.WriteErr(w, http.StatusBadRequest, "too many plan items")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "refresh failed")
		return
	}
	if !ok || plan == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	allIDs := make([]string, len(plan.Items))
	for i, item := range plan.Items {
		allIDs[i] = item.ItemID
	}
	allLocked, accessOK := h.lockedItems(w, ctx, p, allIDs)
	if !accessOK {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, projectPrepPlan(plan, allLocked))
}
