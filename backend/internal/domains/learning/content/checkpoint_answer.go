package content

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// checkpointAnswerMaxBody bounds one answer: two ids and a version string.
const checkpointAnswerMaxBody = 4 << 10

// checkpointAnswerMaxField caps each id and the version a caller may send.
const checkpointAnswerMaxField = 200

// checkpointAnswerChangedMessage is the 409 body for an answer made against a
// quest that is no longer the one the learner was shown. It reads the same as
// the grader's so both refusals look alike to a client.
const checkpointAnswerChangedMessage = "This checkpoint changed. Reopen it before submitting your answers."

type checkpointAnswerBody struct {
	QuestionID             string  `json:"questionId"`
	ChoiceID               string  `json:"choiceId"`
	ExpectedContentVersion *string `json:"expectedContentVersion"`
}

type checkpointAnswerVerdict struct {
	Correct         bool   `json:"correct"`
	CorrectChoiceID string `json:"correctChoiceId"`
	Explain         string `json:"explain"`
	ContentVersion  string `json:"contentVersion"`
}

func decodeCheckpointAnswer(w http.ResponseWriter, r *http.Request, dst *checkpointAnswerBody) bool {
	r.Body = http.MaxBytesReader(w, r.Body, checkpointAnswerMaxBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	err := decoder.Decode(dst)
	if err == nil {
		if trailing := decoder.Decode(&struct{}{}); !errors.Is(trailing, io.EOF) {
			err = trailing
			if err == nil {
				err = errors.New("trailing json")
			}
		}
	}
	if err == nil {
		return true
	}
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		return false
	}
	httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
	return false
}

// handleContentCheckpointAnswer checks one committed Pattern Quest answer and
// says which choice was right and why.
//
// It is practice feedback: nothing is recorded and nothing is awarded. It
// answers for Pattern Quests only. A graded course checkpoint keeps its key
// behind whole-attempt grading (/api/learning/grade-checkpoint); answering one
// question at a time there would hand out the key the public payload withholds.
func (h *Handler) handleContentCheckpointAnswer(w http.ResponseWriter, r *http.Request) {
	setPersonalizedContentCacheHeaders(w)
	id := sanitizeID(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing id")
		return
	}
	var body checkpointAnswerBody
	if !decodeCheckpointAnswer(w, r, &body) {
		return
	}
	questionID := strings.TrimSpace(body.QuestionID)
	choiceID := strings.TrimSpace(body.ChoiceID)
	if questionID == "" || choiceID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "questionId and choiceId are required")
		return
	}
	if len(questionID) > checkpointAnswerMaxField || len(choiceID) > checkpointAnswerMaxField ||
		(body.ExpectedContentVersion != nil && len(*body.ExpectedContentVersion) > checkpointAnswerMaxField) {
		httputil.WriteErr(w, http.StatusBadRequest, "answer fields are too long")
		return
	}
	if !storableID(id) {
		httputil.WriteErr(w, http.StatusNotFound, "pattern quest not found")
		return
	}
	item, err := h.repo.PublicContentItemByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !isPublicContentItem(item) {
		httputil.WriteErr(w, http.StatusNotFound, "pattern quest not found")
		return
	}
	// Read the key before gating: a locked item has its body stripped, and a
	// checkpoint that is not a Pattern Quest must be refused the same way
	// whether or not the caller could open it.
	checkpoint, ok := checkpointFromItem(item)
	if !ok || checkpoint.QuestKind != "pattern" {
		httputil.WriteErr(w, http.StatusNotFound, "pattern quest not found")
		return
	}
	viewer := h.profileOrNil(r)
	h.gateItem(r.Context(), viewer, item)
	if item.Locked {
		status, message := http.StatusPaymentRequired, "upgrade required"
		if viewer == nil && item.Unlock.RequiresAuth {
			status, message = http.StatusUnauthorized, "sign in required"
		}
		httputil.WriteJSON(w, status, problemQuizLockedResponse{
			Error: message, Locked: true, Unlock: item.Unlock,
		})
		return
	}
	if body.ExpectedContentVersion != nil && *body.ExpectedContentVersion != checkpoint.ContentVersion {
		httputil.WriteErr(w, http.StatusConflict, checkpointAnswerChangedMessage)
		return
	}
	verdict, known := checkpointAnswer(checkpoint, questionID, choiceID)
	if !known {
		// An id the quest does not offer came from a payload that no longer
		// exists; the learner needs the current quest, not a "wrong" mark.
		httputil.WriteErr(w, http.StatusConflict, checkpointAnswerChangedMessage)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, verdict)
}

// checkpointAnswer judges one pick. known is false when the checkpoint does not
// offer that question or that choice.
func checkpointAnswer(checkpoint *ContentCheckpoint, questionID, choiceID string) (verdict checkpointAnswerVerdict, known bool) {
	for _, question := range checkpoint.Questions {
		if question.ID != questionID {
			continue
		}
		offered := false
		correctID := ""
		for _, choice := range question.Choices {
			if choice.ID == choiceID {
				offered = true
			}
			if choice.IsCorrect && correctID == "" {
				correctID = choice.ID
			}
		}
		if !offered || correctID == "" {
			return checkpointAnswerVerdict{}, false
		}
		return checkpointAnswerVerdict{
			Correct:         choiceID == correctID,
			CorrectChoiceID: correctID,
			Explain:         question.Explain,
			ContentVersion:  checkpoint.ContentVersion,
		}, true
	}
	return checkpointAnswerVerdict{}, false
}
