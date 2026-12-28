package prep

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

func (h *Handler) handleListPrepPlans(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if code, msg := h.requirePlansRelease(ctx); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	p, ok := h.ownerProfile(w, r)
	if !ok || !h.storeAvailable(w) {
		return
	}
	if h.itemGate == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "item access unavailable")
		return
	}
	view := strings.TrimSpace(r.URL.Query().Get("view"))
	switch view {
	case "", "summary":
	case "full":
		list, err := h.repo.ListFullPrepPlans(ctx, p.ID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if list == nil {
			list = []PrepPlan{}
		}
		itemIDs := make([]string, 0)
		for _, plan := range list {
			for _, item := range plan.Items {
				itemIDs = append(itemIDs, item.ItemID)
			}
		}
		locked, ok := h.lockedItems(w, ctx, p, itemIDs)
		if !ok {
			return
		}
		out := make([]PrepPlan, len(list))
		for i := range list {
			out[i] = *projectPrepPlan(&list[i], locked)
		}
		httputil.WriteJSON(w, http.StatusOK, out)
		return
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "view must be summary or full")
		return
	}
	list, err := h.repo.ListPrepPlans(ctx, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if list == nil {
		list = []PrepPlanSummary{}
	}
	httputil.WriteJSON(w, http.StatusOK, list)
}

func (h *Handler) handleCreatePrepPlan(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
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
		Title            string          `json:"title"`
		ItemIDs          []string        `json:"itemIds"`
		Origin           string          `json:"origin"`
		SourceTemplateID string          `json:"sourceTemplateId"`
		GenerationParams json.RawMessage `json:"generationParams"`
	}
	if !decodePrepJSON(w, r, &body, true) {
		return
	}
	body.ItemIDs = canonicalPrepItemIDs(body.ItemIDs)
	origin := body.Origin
	if origin == "" {
		origin = "manual"
	}
	// Curated templates + generated daily sessions. Blank/"manual" custom plans
	// stay rejected — those were removed from the product surface.
	switch origin {
	case "template", "generated":
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "only template or generated plans can be created")
		return
	}
	if len(body.GenerationParams) > maxGenerationParamsBytes {
		httputil.WriteErr(w, http.StatusBadRequest, "generation params too large")
		return
	}
	if strings.ContainsRune(body.Title, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid title")
		return
	}

	var (
		title            string
		itemIDs          []string
		sourceTemplateID *string
		generationParams json.RawMessage
	)

	if origin == "template" {
		// Title/generationParams on the wire are ignored — content always snaps
		// from the published template. The Free Practice template may be narrowed
		// to a client-requested published subset because the live free-access
		// policy can remove a formerly-free problem before the template row is
		// republished. Ordinary templates still ignore itemIds completely.
		s := strings.TrimSpace(body.SourceTemplateID)
		if s == "" {
			httputil.WriteErr(w, http.StatusBadRequest, "sourceTemplateId required for template origin")
			return
		}
		if len(s) > maxPrepPlanItemID || strings.ContainsRune(s, 0) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid source template")
			return
		}
		tpl, err := h.publishedTemplate(ctx, s)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "template lookup failed")
			return
		}
		if tpl == nil {
			httputil.WriteErr(w, http.StatusBadRequest, "unknown source template")
			return
		}
		itemIDs = tpl.ItemIDs
		if tpl.IsFreeSet {
			if body.ItemIDs == nil {
				httputil.WriteErr(w, http.StatusBadRequest, "itemIds required for Free Practice")
				return
			}
			requested := make(map[string]struct{}, len(body.ItemIDs))
			for _, id := range body.ItemIDs {
				requested[id] = struct{}{}
			}
			itemIDs = itemIDs[:0]
			for _, id := range tpl.ItemIDs {
				if _, ok := requested[id]; ok {
					itemIDs = append(itemIDs, id)
				}
			}
			if len(itemIDs) == 0 {
				httputil.WriteErr(w, http.StatusBadRequest, "Free Practice requires a published item")
				return
			}
		}
		if itemIDs == nil {
			itemIDs = []string{}
		}
		title = sanitizePrepPlanTitle(tpl.Title)
		sourceTemplateID = &s
	} else {
		// generated — trust client itemIds (already filtered to catalog-openable
		// ids by the session builder) and keep provenance for shuffle/replay.
		if strings.TrimSpace(body.SourceTemplateID) != "" {
			httputil.WriteErr(w, http.StatusBadRequest, "sourceTemplateId only valid for template origin")
			return
		}
		itemIDs = body.ItemIDs
		if itemIDs == nil {
			itemIDs = []string{}
		}
		title = sanitizePrepPlanTitle(body.Title)
		if len(body.GenerationParams) > 0 {
			if jsonHasNUL(body.GenerationParams) {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid generation params")
				return
			}
			// Half an emoji (an unpaired surrogate escape) decodes fine in Go
			// but jsonb refuses it (22P02), which was a 500.
			safe, err := pgtext.JSONB(body.GenerationParams)
			if err != nil {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid generation params")
				return
			}
			generationParams = safe
		}
	}

	if len(itemIDs) > maxPrepPlanItems {
		httputil.WriteErr(w, http.StatusBadRequest, "too many items")
		return
	}
	if _, msg := validatePrepItemIDs(itemIDs); msg != "" {
		httputil.WriteErr(w, http.StatusBadRequest, msg)
		return
	}
	locked, ok := h.lockedItems(w, ctx, p, itemIDs)
	if !ok || (origin != "template" && rejectLockedPrepItems(w, itemIDs, locked)) {
		return
	}
	plan, err := h.repo.CreatePrepPlan(ctx, p.ID, title, origin, sourceTemplateID, generationParams, itemIDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "create failed")
		return
	}
	if plan == nil {
		httputil.LogAndWriteErrForRequest(w, r, errors.New("prep store returned nil plan"), http.StatusInternalServerError, "create failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, projectPrepPlan(plan, locked))
}

func (h *Handler) handleGetPrepPlan(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if code, msg := h.requirePlansRelease(ctx); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	id := r.PathValue("id")
	p, ok := h.ownerProfile(w, r)
	if !ok || !h.storeAvailable(w) {
		return
	}
	plan, err := h.repo.GetPrepPlan(ctx, id, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if plan == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	itemIDs := make([]string, len(plan.Items))
	for i := range plan.Items {
		itemIDs[i] = plan.Items[i].ItemID
	}
	locked, ok := h.lockedItems(w, ctx, p, itemIDs)
	if !ok {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, projectPrepPlan(plan, locked))
}

func (h *Handler) handleUpdatePrepPlan(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	id := r.PathValue("id")
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if code, msg := h.requirePlansAccess(r.Context(), p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if !h.storeAvailable(w) {
		return
	}
	var body struct {
		Title          *string  `json:"title"`
		Notes          *string  `json:"notes"`
		ItemIDs        []string `json:"itemIds"`
		CompletedItems []string `json:"completedItems"`
		// What changed, applied to the stored set: a tab still holding an older
		// copy of the plan cannot erase progress saved from another device.
		// completedItems (the whole set) stays for older clients.
		CompletedAdd    []string `json:"completedAdd"`
		CompletedRemove []string `json:"completedRemove"`
	}
	if !decodePrepJSON(w, r, &body, false) {
		return
	}
	// Learners may only mark progress. Title, notes, and membership are
	// frozen from the template snapshot at create time (admins edit templates
	// in linear-admin, not via this surface).
	if body.Title != nil || body.Notes != nil || body.ItemIDs != nil {
		httputil.WriteErr(w, http.StatusForbidden, "plan content is read-only")
		return
	}
	isDelta := body.CompletedAdd != nil || body.CompletedRemove != nil
	if body.CompletedItems == nil && !isDelta {
		httputil.WriteErr(w, http.StatusBadRequest, "no changes")
		return
	}
	if body.CompletedItems != nil && isDelta {
		httputil.WriteErr(w, http.StatusBadRequest, "send completedItems or a completion delta, not both")
		return
	}
	body.CompletedItems = canonicalPrepItemIDs(body.CompletedItems)
	body.CompletedAdd = canonicalPrepItemIDs(body.CompletedAdd)
	body.CompletedRemove = canonicalPrepItemIDs(body.CompletedRemove)
	if len(body.CompletedItems) > maxPrepPlanItems ||
		len(body.CompletedAdd)+len(body.CompletedRemove) > maxPrepPlanItems {
		httputil.WriteErr(w, http.StatusBadRequest, "too many completed items")
		return
	}
	completedSet, msg := validatePrepItemIDs(body.CompletedItems)
	if msg != "" {
		httputil.WriteErr(w, http.StatusBadRequest, msg)
		return
	}
	// One list, so an id named in both directions reads as the duplicate it is.
	if _, msg := validatePrepItemIDs(append(append([]string(nil), body.CompletedAdd...), body.CompletedRemove...)); msg != "" {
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
	itemIDs := make([]string, len(current.Items))
	for i := range current.Items {
		itemIDs[i] = current.Items[i].ItemID
	}
	locked, accessOK := h.lockedItems(w, ctx, p, itemIDs)
	if !accessOK {
		return
	}
	var plan *PrepPlan
	if isDelta {
		add, remove, code, msg := prepCompletionDelta(current.Items, locked, body.CompletedAdd, body.CompletedRemove)
		if code != 0 {
			httputil.WriteErr(w, code, msg)
			return
		}
		plan, ok, err = h.repo.ApplyPrepPlanCompletion(ctx, id, p.ID, add, remove)
	} else {
		for _, item := range current.Items {
			isLocked, known := locked[item.ItemID]
			if known && !isLocked {
				continue
			}
			if !item.Completed {
				if _, requested := completedSet[item.ItemID]; requested {
					httputil.WriteErr(w, http.StatusForbidden, "item access denied")
					return
				}
				continue
			}
			completedSet[item.ItemID] = true
		}
		plan, ok, err = h.repo.UpdatePrepPlan(ctx, id, p.ID, nil, nil, nil, completedSet)
	}
	if err != nil {
		if errors.Is(err, errCompletedItemNotInPlan) {
			httputil.WriteErr(w, http.StatusBadRequest, "completed item is not in plan")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if plan == nil {
		httputil.LogAndWriteErrForRequest(w, r, errors.New("prep store returned nil plan"), http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, projectPrepPlan(plan, locked))
}

// prepCompletionDelta narrows a requested completion delta to what the caller
// may change. Membership is frozen at create time, so the ids are checked
// against the plan as read; completion itself is applied to the stored rows.
// Locked items keep the full-set rule: finishing one is refused, and progress
// already recorded on one cannot be withdrawn.
func prepCompletionDelta(
	items []PrepPlanItem,
	locked map[string]bool,
	add, remove []string,
) ([]string, []string, int, string) {
	completed := make(map[string]bool, len(items))
	for _, item := range items {
		completed[item.ItemID] = item.Completed
	}
	itemLocked := func(id string) bool {
		isLocked, known := locked[id]
		return !known || isLocked
	}
	keepAdd := make([]string, 0, len(add))
	for _, id := range add {
		done, member := completed[id]
		if !member {
			return nil, nil, http.StatusBadRequest, errCompletedItemNotInPlan.Error()
		}
		if itemLocked(id) {
			if done {
				continue
			}
			return nil, nil, http.StatusForbidden, "item access denied"
		}
		keepAdd = append(keepAdd, id)
	}
	keepRemove := make([]string, 0, len(remove))
	for _, id := range remove {
		if _, member := completed[id]; !member {
			return nil, nil, http.StatusBadRequest, errCompletedItemNotInPlan.Error()
		}
		if !itemLocked(id) {
			keepRemove = append(keepRemove, id)
		}
	}
	return keepAdd, keepRemove, 0, ""
}

func (h *Handler) handleDeletePrepPlan(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	id := r.PathValue("id")
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if code, msg := h.requirePlansAccess(r.Context(), p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if !h.storeAvailable(w) {
		return
	}
	ok, err := h.repo.DeletePrepPlan(ctx, id, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) handleArchivePrepPlan(w http.ResponseWriter, r *http.Request) {
	h.setPrepPlanArchived(w, r, true)
}

func (h *Handler) handleRestorePrepPlan(w http.ResponseWriter, r *http.Request) {
	h.setPrepPlanArchived(w, r, false)
}

// setPrepPlanArchived flips the owner's archive flag. Archive never deletes:
// the plan, its items, and its progress stay as they were.
func (h *Handler) setPrepPlanArchived(w http.ResponseWriter, r *http.Request, archived bool) {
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
	at, ok, err := h.repo.UpdatePrepPlanArchived(ctx, id, p.ID, archived)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "archive failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		OK         bool       `json:"ok"`
		ArchivedAt *time.Time `json:"archivedAt"`
	}{OK: true, ArchivedAt: at})
}
