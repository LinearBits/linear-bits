package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxStudyListsPerOwner   = 40
	maxStudyListItems       = 250
	maxStudyListTitleRunes  = 80
	maxStudyListDescRunes   = 400
	maxStudyListPayloadSize = 64 * 1024
)

var (
	errStudyListLimitReached = errors.New("study list limit reached")
	errStudyListItemsTooMany = errors.New("too many items in study list")
	errStudyListNotFound     = errors.New("study list not found")
)

// StudyListDTO represents a learner's personal curated problem playlist.
type StudyListDTO struct {
	ID          string    `json:"id"`
	Title       string    `json:"title"`
	Description string    `json:"description"`
	Color       string    `json:"color"`
	ItemIDs     []string  `json:"itemIds"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type studyListsResponse struct {
	Lists []StudyListDTO `json:"lists"`
}

type studyListResponse struct {
	List StudyListDTO `json:"list"`
}

type studyListDeletedResponse struct {
	OK bool `json:"ok"`
}

// StudyListStore is the persistence interface for learner custom study lists.
type StudyListStore interface {
	ListStudyLists(ctx context.Context, ownerID string) ([]StudyListDTO, error)
	CreateStudyList(ctx context.Context, ownerID, title, description, color string, itemIDs []string) (StudyListDTO, error)
	UpdateStudyList(ctx context.Context, ownerID, listID string, title, description, color *string, itemIDs []string, replaceItems bool) (StudyListDTO, error)
	DeleteStudyList(ctx context.Context, ownerID, listID string) (bool, error)
	MutateStudyListItem(ctx context.Context, ownerID, listID, itemID, action string) (StudyListDTO, error)
}

func (h *Handler) registerStudyListRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	free.HandleFunc("GET /api/learning/lists", h.learnGated(h.handleListStudyLists))
	free.HandleFunc("POST /api/learning/lists", h.learnGated(h.handleCreateStudyList))
	free.HandleFunc("PATCH /api/learning/lists/{id}", h.learnGated(h.handleUpdateStudyList))
	free.HandleFunc("DELETE /api/learning/lists/{id}", h.learnGated(h.handleDeleteStudyList))
	free.HandleFunc("POST /api/learning/lists/{id}/items", h.learnGated(h.handleMutateStudyListItem))
}

func (h *Handler) studyListStore(w http.ResponseWriter) (StudyListStore, bool) {
	return storeOrUnavailable[StudyListStore](h, w, "study lists store unavailable")
}

func validStudyListColor(color string) string {
	switch strings.ToLower(strings.TrimSpace(color)) {
	case "", "blue":
		return "blue"
	case "emerald", "amber", "rose", "violet", "slate":
		return strings.ToLower(strings.TrimSpace(color))
	default:
		return ""
	}
}

func sanitizeStudyListTitle(raw string) (string, bool) {
	t := strings.TrimSpace(raw)
	if t == "" || strings.ContainsRune(t, 0) || utf8.RuneCountInString(t) > maxStudyListTitleRunes {
		return "", false
	}
	return t, true
}

func sanitizeStudyListDescription(raw string) (string, bool) {
	d := strings.TrimSpace(raw)
	if strings.ContainsRune(d, 0) || utf8.RuneCountInString(d) > maxStudyListDescRunes {
		return "", false
	}
	return d, true
}

func sanitizeStudyListItemIDs(raw []string) ([]string, bool) {
	if len(raw) > maxStudyListItems {
		return nil, false
	}
	out := make([]string, 0, len(raw))
	seen := make(map[string]struct{}, len(raw))
	for _, entry := range raw {
		id := strings.TrimSpace(entry)
		if id == "" || len(id) > maxLearningID || strings.ContainsRune(id, 0) {
			return nil, false
		}
		if _, dup := seen[id]; dup {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	return out, true
}

func decodeStudyListJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxStudyListPayloadSize)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "this study list is too large; remove some items and try again")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json payload")
		}
		return false
	}
	return true
}

func (h *Handler) handleListStudyLists(w http.ResponseWriter, r *http.Request) {
	ownerID, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.studyListStore(w)
	if !ok {
		return
	}
	lists, err := store.ListStudyLists(r.Context(), ownerID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not load study lists")
		return
	}
	if lists == nil {
		lists = []StudyListDTO{}
	}
	httputil.WriteJSON(w, http.StatusOK, studyListsResponse{Lists: lists})
}

func (h *Handler) handleCreateStudyList(w http.ResponseWriter, r *http.Request) {
	ownerID, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.studyListStore(w)
	if !ok {
		return
	}
	var body struct {
		Title       string   `json:"title"`
		Description string   `json:"description"`
		Color       string   `json:"color"`
		ItemIDs     []string `json:"itemIds"`
	}
	if !decodeStudyListJSON(w, r, &body) {
		return
	}
	title, valid := sanitizeStudyListTitle(body.Title)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "title must be 1 to 80 characters")
		return
	}
	desc, valid := sanitizeStudyListDescription(body.Description)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "description must be 400 characters or fewer")
		return
	}
	color := validStudyListColor(body.Color)
	if color == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "unsupported list color")
		return
	}
	items, valid := sanitizeStudyListItemIDs(body.ItemIDs)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid item list")
		return
	}
	created, err := store.CreateStudyList(r.Context(), ownerID, title, desc, color, items)
	if err != nil {
		if errors.Is(err, errStudyListLimitReached) {
			httputil.WriteErr(w, http.StatusConflict, "maximum number of study lists reached")
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not create study list")
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, studyListResponse{List: created})
}

func (h *Handler) handleUpdateStudyList(w http.ResponseWriter, r *http.Request) {
	ownerID, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.studyListStore(w)
	if !ok {
		return
	}
	listID := strings.TrimSpace(r.PathValue("id"))
	if listID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing list id")
		return
	}
	var body struct {
		Title       *string   `json:"title"`
		Description *string   `json:"description"`
		Color       *string   `json:"color"`
		ItemIDs     *[]string `json:"itemIds"`
	}
	if !decodeStudyListJSON(w, r, &body) {
		return
	}
	if body.Title == nil && body.Description == nil && body.Color == nil && body.ItemIDs == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "no changes specified")
		return
	}
	var titlePtr, descPtr, colorPtr *string
	if body.Title != nil {
		t, valid := sanitizeStudyListTitle(*body.Title)
		if !valid {
			httputil.WriteErr(w, http.StatusBadRequest, "title must be 1 to 80 characters")
			return
		}
		titlePtr = &t
	}
	if body.Description != nil {
		d, valid := sanitizeStudyListDescription(*body.Description)
		if !valid {
			httputil.WriteErr(w, http.StatusBadRequest, "description must be 400 characters or fewer")
			return
		}
		descPtr = &d
	}
	if body.Color != nil {
		c := validStudyListColor(*body.Color)
		if c == "" {
			httputil.WriteErr(w, http.StatusBadRequest, "unsupported list color")
			return
		}
		colorPtr = &c
	}
	var itemIDs []string
	replaceItems := false
	if body.ItemIDs != nil {
		clean, valid := sanitizeStudyListItemIDs(*body.ItemIDs)
		if !valid {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid item list")
			return
		}
		itemIDs = clean
		replaceItems = true
	}
	updated, err := store.UpdateStudyList(r.Context(), ownerID, listID, titlePtr, descPtr, colorPtr, itemIDs, replaceItems)
	if err != nil {
		if errors.Is(err, errStudyListNotFound) {
			httputil.WriteErr(w, http.StatusNotFound, "study list not found")
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not update study list")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, studyListResponse{List: updated})
}

func (h *Handler) handleDeleteStudyList(w http.ResponseWriter, r *http.Request) {
	ownerID, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.studyListStore(w)
	if !ok {
		return
	}
	listID := strings.TrimSpace(r.PathValue("id"))
	if listID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing list id")
		return
	}
	deleted, err := store.DeleteStudyList(r.Context(), ownerID, listID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not delete study list")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "study list not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, studyListDeletedResponse{OK: true})
}

func (h *Handler) handleMutateStudyListItem(w http.ResponseWriter, r *http.Request) {
	ownerID, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.studyListStore(w)
	if !ok {
		return
	}
	listID := strings.TrimSpace(r.PathValue("id"))
	if listID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing list id")
		return
	}
	var body struct {
		ItemID string `json:"itemId"`
		Action string `json:"action"`
	}
	if !decodeStudyListJSON(w, r, &body) {
		return
	}
	itemID := strings.TrimSpace(body.ItemID)
	if itemID == "" || len(itemID) > maxLearningID || strings.ContainsRune(itemID, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid itemId")
		return
	}
	action := strings.ToLower(strings.TrimSpace(body.Action))
	if action == "" {
		action = "toggle"
	}
	switch action {
	case "add", "remove", "toggle":
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "action must be add, remove, or toggle")
		return
	}
	updated, err := store.MutateStudyListItem(r.Context(), ownerID, listID, itemID, action)
	if err != nil {
		if errors.Is(err, errStudyListNotFound) {
			httputil.WriteErr(w, http.StatusNotFound, "study list not found")
			return
		}
		if errors.Is(err, errStudyListItemsTooMany) {
			httputil.WriteErr(w, http.StatusConflict, "study list item limit reached")
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not update study list items")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, studyListResponse{List: updated})
}
