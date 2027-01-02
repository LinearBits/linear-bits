package techskills

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills/sqlcgen"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxAnswerBytes = 10 << 20
	maxAudioBytes  = 40 << 20
	maxSubmitBytes = maxAudioBytes + 2<<20
)

type answerInput struct {
	QuestionID string `json:"questionId"`
	Text       string `json:"text,omitempty"`
}

type submittedAnswer struct {
	answerInput
	AudioType  string `json:"audioType,omitempty"`
	AudioBytes int    `json:"audioBytes,omitempty"`
}

type submittedSet struct {
	SubmittedAt time.Time         `json:"submittedAt"`
	Answers     []submittedAnswer `json:"answers,omitempty"`
}

type submissionInput struct {
	token   string
	answers []answerInput
	audio   map[string]sqlcgen.InsertQuestionAudioParams
}

func audioType(declared string, data []byte) string {
	kind, _, err := mime.ParseMediaType(declared)
	if err != nil || len(data) < 16 {
		return ""
	}
	switch kind {
	case "audio/webm":
		if bytes.HasPrefix(data, []byte{0x1a, 0x45, 0xdf, 0xa3}) && bytes.Contains(data[:min(128, len(data))], []byte("webm")) {
			return kind
		}
	case "audio/ogg":
		if bytes.HasPrefix(data, []byte("OggS")) {
			return kind
		}
	case "audio/mp4":
		if string(data[4:8]) == "ftyp" {
			return kind
		}
	case "audio/wav":
		if string(data[:4]) == "RIFF" && string(data[8:12]) == "WAVE" {
			return kind
		}
	}
	return ""
}

func parseSubmission(w http.ResponseWriter, r *http.Request) (submissionInput, bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxSubmitBytes)
	reader, err := r.MultipartReader()
	if err != nil {
		return submissionInput{}, false
	}
	in := submissionInput{audio: make(map[string]sqlcgen.InsertQuestionAudioParams)}
	var total int
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			return in, in.token != "" && len(in.answers) > 0
		}
		if err != nil {
			return submissionInput{}, false
		}
		name := part.FormName()
		limit := 1 << 20
		if strings.HasPrefix(name, "audio:") {
			limit = maxAnswerBytes
		}
		data, err := io.ReadAll(io.LimitReader(part, int64(limit)+1))
		if err != nil || len(data) > limit {
			return submissionInput{}, false
		}
		switch name {
		case "token":
			if in.token != "" || len(data) != 43 {
				return submissionInput{}, false
			}
			in.token = string(data)
		case "answers":
			dec := json.NewDecoder(bytes.NewReader(data))
			dec.DisallowUnknownFields()
			if in.answers != nil || dec.Decode(&in.answers) != nil || dec.Decode(&struct{}{}) != io.EOF ||
				len(in.answers) == 0 || len(in.answers) > maxQuestions {
				return submissionInput{}, false
			}
		default:
			id, ok := strings.CutPrefix(name, "audio:")
			kind := audioType(part.Header.Get("Content-Type"), data)
			total += len(data)
			if !ok || id == "" || kind == "" || in.audio[id].Recording != nil || total > maxAudioBytes || len(in.audio) >= maxQuestions {
				return submissionInput{}, false
			}
			in.audio[id] = sqlcgen.InsertQuestionAudioParams{QuestionID: id, MediaType: kind, Recording: data}
		}
	}
}

func (in submissionInput) validate(questions []questionPrompt) []submittedAnswer {
	if len(in.answers) != len(questions) {
		return nil
	}
	byID := make(map[string]answerInput, len(in.answers))
	for _, a := range in.answers {
		a.Text = strings.TrimSpace(a.Text)
		if a.QuestionID == "" || byID[a.QuestionID].QuestionID != "" ||
			utf8.RuneCountInString(a.Text) > 12000 || strings.ContainsRune(a.Text, 0) {
			return nil
		}
		byID[a.QuestionID] = a
	}
	out := make([]submittedAnswer, 0, len(questions))
	for _, q := range questions {
		a, ok := byID[q.QuestionID]
		audio := in.audio[q.QuestionID]
		if !ok || a.Text == "" && len(audio.Recording) == 0 {
			return nil
		}
		out = append(out, submittedAnswer{answerInput: a, AudioType: audio.MediaType, AudioBytes: len(audio.Recording)})
	}
	for id := range in.audio {
		if _, ok := byID[id]; !ok {
			return nil
		}
	}
	return out
}

func (h *questionSetHandler) submit(w http.ResponseWriter, r *http.Request) {
	in, ok := parseSubmission(w, r)
	if !ok {
		httputil.WriteErr(w, http.StatusUnprocessableEntity, "invalid submission or recording")
		return
	}
	set, candidate, ok := h.access(w, r, in.token)
	if !ok {
		return
	}
	if set.Mode != takeHome {
		httputil.WriteErr(w, http.StatusForbidden, "practice links do not accept submissions")
		return
	}
	if set.SubmittedAt != nil {
		httputil.WriteJSON(w, http.StatusOK, submittedSet{SubmittedAt: *set.SubmittedAt})
		return
	}
	answers := in.validate(set.Questions)
	if answers == nil {
		httputil.WriteErr(w, http.StatusUnprocessableEntity, "provide an answer for each question")
		return
	}
	id, err := questionSetID(set.ID)
	if err != nil {
		setError(w, r, err)
		return
	}
	submitted, err := h.repo.submitQuestionSet(r.Context(), id, candidate, answers, in.audio)
	if setNotFound(err) {
		// The conditional update lost a race to revocation, expiry or another
		// submission. Only the original candidate may retrieve the receipt.
		current, _, ok := h.access(w, r, in.token)
		if !ok {
			return
		}
		if current.SubmittedAt == nil {
			httputil.WriteErr(w, http.StatusConflict, "submission unavailable")
			return
		}
		submitted = *current.SubmittedAt
	} else if err != nil {
		setError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, submittedSet{SubmittedAt: submitted})
}

func (h *questionSetHandler) readSubmission(w http.ResponseWriter, r *http.Request) {
	id, owner, ok := h.ownerSet(w, r)
	if !ok {
		return
	}
	row, err := h.queries.ReadQuestionSubmission(r.Context(), sqlcgen.ReadQuestionSubmissionParams{ID: id, OwnerProfileID: owner})
	if err != nil {
		setError(w, r, err)
		return
	}
	out := submittedSet{SubmittedAt: row.SubmittedAt.Time}
	if err := json.Unmarshal(row.Answers, &out.Answers); err != nil {
		setError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *questionSetHandler) readAudio(w http.ResponseWriter, r *http.Request) {
	id, owner, ok := h.ownerSet(w, r)
	if !ok {
		return
	}
	qid := r.PathValue("questionId")
	if qid == "" || len(qid) > 200 || !utf8.ValidString(qid) || strings.ContainsRune(qid, 0) {
		missingSet(w)
		return
	}
	row, err := h.queries.ReadQuestionAudio(r.Context(), sqlcgen.ReadQuestionAudioParams{
		SetID: id, OwnerProfileID: owner, QuestionID: qid,
	})
	if err != nil {
		setError(w, r, err)
		return
	}
	w.Header().Set("Content-Type", row.MediaType)
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(row.Recording))
}
