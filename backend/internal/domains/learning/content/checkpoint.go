package content

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type checkpointChoicePayload struct {
	ID        string `json:"id"`
	Label     string `json:"label"`
	Correct   *bool  `json:"correct"`
	IsCorrect *bool  `json:"isCorrect"`
	Icon      string `json:"icon"`
}

type checkpointQuestionPayload struct {
	ID         string                    `json:"id"`
	Prompt     string                    `json:"prompt"`
	Explain    string                    `json:"explain"`
	Highlights []string                  `json:"highlights"`
	Choices    []checkpointChoicePayload `json:"choices"`
}

type checkpointPayload struct {
	PassPct        int                         `json:"passPct"`
	DrawCount      *int                        `json:"drawCount"`
	ContentVersion string                      `json:"contentVersion"`
	QuestKind      string                      `json:"questKind"`
	Questions      []checkpointQuestionPayload `json:"questions"`
}

func isPublicContentItem(item *ContentItem) bool {
	return item != nil && item.Published && item.PublishedAt != nil && !item.Archived
}

func normalizeHighlights(raw []string) []string {
	if len(raw) == 0 {
		return nil
	}
	out := make([]string, 0, len(raw))
	seen := make(map[string]struct{}, len(raw))
	for _, h := range raw {
		h = strings.TrimSpace(h)
		if h == "" {
			continue
		}
		key := strings.ToLower(h)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, h)
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

func checkpointFromItem(item *ContentItem) (*ContentCheckpoint, bool) {
	if item == nil || item.Archived || item.Kind != "quiz" || len(item.LessonBody) == 0 {
		return nil, false
	}
	var payload checkpointPayload
	if err := json.Unmarshal(item.LessonBody, &payload); err != nil {
		return nil, false
	}
	const passPct = 100
	if len(payload.Questions) == 0 {
		return nil, false
	}
	if payload.DrawCount != nil && (*payload.DrawCount <= 0 || *payload.DrawCount > len(payload.Questions)) {
		return nil, false
	}

	questKind := checkpointQuestKind(item.ID, payload.QuestKind)
	version := checkpointServedVersion(authoredCheckpointVersion(
		strings.TrimSpace(item.ContentVersion), strings.TrimSpace(payload.ContentVersion),
	), questKind)
	questions := make([]ContentQuestion, 0, len(payload.Questions))
	// Questions and choices are graded by id: a repeated question id collapses
	// in the grade key (every grade 404s), and a repeated choice id lets the
	// wrong pick score as the right one.
	questionIDs := make(map[string]struct{}, len(payload.Questions))
	for qi, question := range payload.Questions {
		id := strings.TrimSpace(question.ID)
		prompt := strings.TrimSpace(question.Prompt)
		if id == "" || prompt == "" || len(question.Choices) < 2 {
			return nil, false
		}
		if _, dup := questionIDs[id]; dup {
			return nil, false
		}
		questionIDs[id] = struct{}{}
		labels := make([]string, len(question.Choices))
		explicitIDs := make([]string, len(question.Choices))
		correctFlags := make([]bool, len(question.Choices))
		correctCount := 0
		for ci, choice := range question.Choices {
			label := strings.TrimSpace(choice.Label)
			if label == "" {
				return nil, false
			}
			switch {
			case choice.IsCorrect != nil:
				correctFlags[ci] = *choice.IsCorrect
			case choice.Correct != nil:
				correctFlags[ci] = *choice.Correct
			}
			if correctFlags[ci] {
				correctCount++
			}
			labels[ci] = label
			explicitIDs[ci] = strings.TrimSpace(choice.ID)
		}
		if correctCount != 1 {
			return nil, false
		}
		// The authored position stops here: from this point a choice is known by
		// its derived id and listed where its digest puts it.
		arranged := arrangeChoices(item.ID, version, id, explicitIDs, labels)
		choiceIDs := make(map[string]struct{}, len(arranged.IDs))
		for _, choiceID := range arranged.IDs {
			if _, dup := choiceIDs[choiceID]; dup {
				return nil, false
			}
			choiceIDs[choiceID] = struct{}{}
		}
		choices := make([]ContentChoice, len(arranged.Order))
		for pos, ci := range arranged.Order {
			choices[pos] = ContentChoice{
				ID: arranged.IDs[ci], Label: labels[ci], IsCorrect: correctFlags[ci], SortOrder: pos,
				Icon: strings.TrimSpace(question.Choices[ci].Icon),
			}
		}
		questions = append(questions, ContentQuestion{
			ID: id, Prompt: prompt, Explain: strings.TrimSpace(question.Explain),
			SortOrder: qi, Choices: choices, Highlights: normalizeHighlights(question.Highlights),
		})
	}

	return &ContentCheckpoint{
		ID: item.ID, CourseID: item.CourseID, Title: item.Title, Summary: item.Summary,
		PassPct: passPct, DrawCount: payload.DrawCount,
		ContentVersion: version, Questions: questions, QuestKind: questKind,
	}, true
}

func checkpointQuestKind(itemID, authoredKind string) string {
	kind := strings.TrimSpace(authoredKind)
	if kind == "" && strings.HasSuffix(itemID, "-pattern-quest") {
		return "pattern"
	}
	return kind
}

type lockedCheckpointResponse struct {
	ID        string                    `json:"id"`
	CourseID  string                    `json:"courseId"`
	Title     string                    `json:"title"`
	Locked    bool                      `json:"locked"`
	Unlock    entitlementkit.UnlockHint `json:"unlock"`
	Questions []ContentQuestion         `json:"questions"`
}

func (h *Handler) handleContentCheckpoint(w http.ResponseWriter, r *http.Request) {
	setPersonalizedContentCacheHeaders(w)
	id := sanitizeID(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing id")
		return
	}
	if !storableID(id) {
		httputil.WriteErr(w, http.StatusNotFound, "published checkpoint not found")
		return
	}
	item, err := h.repo.PublicContentItemByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !isPublicContentItem(item) {
		httputil.WriteErr(w, http.StatusNotFound, "published checkpoint not found")
		return
	}
	viewer := h.profileOrNil(r)
	h.gateItem(r.Context(), viewer, item)
	if item.Locked {
		httputil.WriteJSON(w, http.StatusOK, lockedCheckpointResponse{
			ID: item.ID, CourseID: item.CourseID, Title: item.Title,
			Locked: true, Unlock: item.Unlock, Questions: []ContentQuestion{},
		})
		return
	}
	checkpoint, ok := checkpointFromItem(item)
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "published checkpoint not found")
		return
	}

	viewerID := ""
	if viewer != nil {
		viewerID = viewer.ID
	}
	clientCheckpoint := publicCheckpointForViewer(checkpoint, viewerID)
	httputil.WriteJSON(w, http.StatusOK, clientCheckpoint)
}

func publicCheckpointForViewer(checkpoint *ContentCheckpoint, viewerID string) ContentCheckpoint {
	clientCheckpoint := *checkpoint
	clientCheckpoint.Questions = make([]ContentQuestion, len(checkpoint.Questions))
	for i, index := range checkpointQuestionOrder(checkpoint, viewerID) {
		q := checkpoint.Questions[index]
		clientQ := q
		clientQ.Explain = ""
		clientQ.SortOrder = i
		clientQ.Choices = make([]ContentChoice, len(q.Choices))
		for j, c := range q.Choices {
			clientC := c
			clientC.IsCorrect = false
			clientQ.Choices[j] = clientC
		}
		clientCheckpoint.Questions[i] = clientQ
	}
	return clientCheckpoint
}
