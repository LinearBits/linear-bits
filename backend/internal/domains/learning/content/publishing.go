package content

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

type PublishingStore interface {
	UpdateItemPublished(context.Context, string, bool) (*ContentItem, error)
	ListItemRevisions(context.Context, string, int) ([]ContentItemRevision, error)
}

type PublishValidationError struct {
	Issues []string
}

func (e *PublishValidationError) Error() string {
	return "publish blocked: " + strings.Join(e.Issues, "; ")
}

func validateItemPublishContract(item *ContentItem) error {
	issues := []string{}
	if item.Archived {
		issues = append(issues, "unarchive the item first")
	}
	if item.CurriculumRole == "reference" && item.RequiredForCompletion {
		issues = append(issues, "reference items must remain optional")
	}
	if item.CurriculumRole == "assessment" && item.Kind != "quiz" {
		issues = append(issues, "assessment items must be checkpoints")
	}
	if item.Kind == "quiz" && item.CurriculumRole != "assessment" {
		issues = append(issues, "checkpoints must use the assessment role")
	}
	if item.CurriculumRole == "core" || item.CurriculumRole == "assessment" {
		if len(item.SkillIDs) == 0 {
			issues = append(issues, "add at least one skill")
		}
		if len(item.LearningObjectives) == 0 {
			issues = append(issues, "add at least one learning objective")
		}
	}
	if item.Kind == "reading" {
		if len(item.LessonBody) == 0 || !json.Valid(item.LessonBody) {
			issues = append(issues, "add a valid lesson body")
		}
	}
	if item.Kind == "quiz" {
		if _, ok := checkpointFromItem(item); !ok {
			issues = append(issues, "add valid checkpoint questions and a passing score")
		}
	}
	for _, prerequisite := range item.Prereqs {
		if prerequisite == item.ID {
			issues = append(issues, "an item cannot require itself")
			break
		}
	}
	if len(issues) > 0 {
		return &PublishValidationError{Issues: issues}
	}
	return nil
}

func (h *Handler) publishingStore(w http.ResponseWriter) (PublishingStore, bool) {
	store, ok := h.repo.(PublishingStore)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "publishing unavailable")
		return nil, false
	}
	return store, true
}

func (h *Handler) handleSetItemPublished(w http.ResponseWriter, r *http.Request, published bool) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.publishingStore(w)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var item *ContentItem
	var err error
	_, audited := h.repo.(transactionalPublishAuditStore)
	if auditedStore, ok := h.repo.(transactionalPublishAuditStore); ok {
		item, err = auditedStore.UpdateItemPublishedWithAudit(r.Context(), actor, r, id, published)
	} else {
		item, err = store.UpdateItemPublished(r.Context(), id, published)
	}
	if err != nil {
		var validation *PublishValidationError
		if errors.As(err, &validation) {
			httputil.WriteErr(w, http.StatusBadRequest, validation.Error())
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "publish failed")
		return
	}
	if item == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	action := "unpublish"
	if published {
		action = "publish"
	}
	if !audited {
		h.recordContentAudit(actor, r, action, "items", item.ID, item.Title)
	}
	httputil.WriteJSON(w, http.StatusOK, item)
}

func (h *Handler) handlePublishItem(w http.ResponseWriter, r *http.Request) {
	h.handleSetItemPublished(w, r, true)
}

func (h *Handler) handleUnpublishItem(w http.ResponseWriter, r *http.Request) {
	h.handleSetItemPublished(w, r, false)
}

type itemRevisionsResponse struct {
	Revisions []ContentItemRevision `json:"revisions"`
}

func (h *Handler) handleItemRevisions(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	store, ok := h.publishingStore(w)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	revisions, err := store.ListItemRevisions(r.Context(), id, 50)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "revision query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, itemRevisionsResponse{Revisions: revisions})
}

var _ PublishingStore = (*Repository)(nil)
