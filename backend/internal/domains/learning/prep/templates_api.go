package prep

import (
	"context"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// PlanTemplate is one curated starter plan served at /api/prep-plans/templates.
type PlanTemplate struct {
	ID            string            `json:"id"`
	Title         string            `json:"title"`
	Tagline       string            `json:"tagline"`
	Icon          string            `json:"icon"`
	Accent        *string           `json:"accent,omitempty"`
	TargetMinutes *int              `json:"targetMinutes,omitempty"`
	SortOrder     int               `json:"sortOrder"`
	ItemIDs       []string          `json:"itemIds"`
	Stats         PlanTemplateStats `json:"stats"`
	// IsFreeSet marks the one template that doubles as the curated free-practice
	// list. The learner app needs it to present that template as the Free
	// Practice Plan rather than as one more starter plan among many. Omitted
	// when false so every other template's payload is byte-identical to before.
	IsFreeSet bool `json:"isFreeSet,omitempty"`
}

// PlanTemplateStats summarizes the published catalog items a template resolves
// to (seeded item ids may outlive a content reseed, hence resolvedCount).
type PlanTemplateStats struct {
	ItemCount        int `json:"itemCount"`
	ResolvedCount    int `json:"resolvedCount"`
	EstimatedMinutes int `json:"estimatedMinutes"`
	Easy             int `json:"easy"`
	Medium           int `json:"medium"`
	Hard             int `json:"hard"`
}

// TemplateStore is the optional data surface for plan templates (pattern:
// learning.MasteryStore). Repository implements it; the handler degrades to an
// empty catalog when the store does not, so existing stub stores compile.
type TemplateStore interface {
	ListPlanTemplates(ctx context.Context) ([]PlanTemplate, error)
}

// planTemplateCacheTTL bounds how long an admin template edit (served by the
// admin package, which cannot reach this handler) or an item publish change
// takes to reach the list and create paths. Templates change rarely and the
// list costs three catalog-wide queries.
const planTemplateCacheTTL = 30 * time.Second

type planTemplateCache struct {
	mu   sync.Mutex
	at   time.Time
	gen  uint64
	list []PlanTemplate
	// loads shares one read among the callers that miss together.
	loads singleflight.Group
}

// planTemplateLoadTimeout bounds the shared read, which runs detached from the
// caller that started it so its cancellation cannot fail the others.
const planTemplateLoadTimeout = 10 * time.Second

// InvalidatePlanTemplates drops the memoized list so an admin template edit is
// visible on this replica's next read; other replicas converge within the TTL.
func (h *Handler) InvalidatePlanTemplates() {
	c := &h.templates
	c.mu.Lock()
	c.at, c.list = time.Time{}, nil
	c.gen++
	c.mu.Unlock()
}

// cachedPlanTemplates returns a list shared between requests; callers must
// not mutate it.
func (h *Handler) cachedPlanTemplates(ctx context.Context, store TemplateStore) ([]PlanTemplate, error) {
	c := &h.templates
	c.mu.Lock()
	if !c.at.IsZero() && time.Since(c.at) < planTemplateCacheTTL {
		list := c.list
		c.mu.Unlock()
		return list, nil
	}
	gen := c.gen
	c.mu.Unlock()
	detached := context.WithoutCancel(ctx)
	flight := c.loads.DoChan(strconv.FormatUint(gen, 10), func() (any, error) {
		loadCtx, cancel := context.WithTimeout(detached, planTemplateLoadTimeout)
		defer cancel()
		list, err := store.ListPlanTemplates(loadCtx)
		if err != nil {
			return nil, err
		}
		c.mu.Lock()
		// A read that raced an invalidation may carry the pre-edit list; serve
		// it once but do not cache it.
		if c.gen == gen {
			c.at, c.list = time.Now(), list
		}
		c.mu.Unlock()
		return list, nil
	})
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case result := <-flight:
		if result.Err != nil {
			return nil, result.Err
		}
		return result.Val.([]PlanTemplate), nil
	}
}

func (h *Handler) handleListPlanTemplates(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-cache, must-revalidate")
	if code, msg := h.requirePlansRelease(r.Context()); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	templates := []PlanTemplate{}
	if store, ok := h.repo.(TemplateStore); ok {
		list, err := h.cachedPlanTemplates(r.Context(), store)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if list != nil {
			templates = append([]PlanTemplate(nil), list...)
		}
	}
	// Every published item id ships, locked or not. Narrowing the list per
	// viewer is what collapsed the Free Practice template to the single guest
	// taste problem: the plan a signed-out visitor created then held ONE item,
	// the runner declared it complete after that item, and signing in could not
	// restore the missing ones because the saved clone had been created short.
	// Item ids are not secret — bodies stay gated by the content endpoints —
	// and the client paints its own lock verdict per row.
	sort.SliceStable(templates, func(i, j int) bool {
		if templates[i].SortOrder != templates[j].SortOrder {
			return templates[i].SortOrder < templates[j].SortOrder
		}
		return templates[i].ID < templates[j].ID
	})
	httputil.WriteJSON(w, http.StatusOK, planTemplatesResponse{Templates: templates})
}

type planTemplatesResponse struct {
	Templates []PlanTemplate `json:"templates"`
}

// publishedTemplate returns a published catalog template by id, or nil when
// missing. Client create payloads must not supply title/items — those come
// from this snapshot so forged custom plans cannot masquerade as templates.
func (h *Handler) publishedTemplate(ctx context.Context, id string) (*PlanTemplate, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		return nil, nil
	}
	store, ok := h.repo.(TemplateStore)
	if !ok {
		return nil, nil
	}
	list, err := h.cachedPlanTemplates(ctx, store)
	if err != nil {
		return nil, err
	}
	for i := range list {
		if list[i].ID == id {
			// The list is the shared cache; hand out a private item slice.
			tpl := list[i]
			tpl.ItemIDs = append([]string(nil), tpl.ItemIDs...)
			return &tpl, nil
		}
	}
	return nil, nil
}
