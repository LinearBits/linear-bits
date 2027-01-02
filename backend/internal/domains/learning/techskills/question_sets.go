package techskills

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/mail"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	questionSetsPath = "/api/tech-skills/question-sets"
	maxQuestions     = 20
	takeHome         = "take-home"
	practice         = "practice"
)

type questionRef struct {
	SkillID    string `json:"skillId"`
	QuestionID string `json:"questionId"`
}

type questionPrompt struct {
	questionRef
	Prompt string `json:"prompt"`
}

type createSetRequest struct {
	Title          string        `json:"title"`
	Mode           string        `json:"mode"`
	CandidateEmail string        `json:"candidateEmail"`
	Questions      []questionRef `json:"questions"`
}

type sharedSet struct {
	ID              string           `json:"id"`
	Title           string           `json:"title"`
	Mode            string           `json:"mode"`
	Questions       []questionPrompt `json:"questions"`
	ExpiresAt       time.Time        `json:"expiresAt"`
	SubmittedAt     *time.Time       `json:"submittedAt,omitempty"`
	InterviewerName string           `json:"interviewerName,omitempty"`
}

type ownedSet struct {
	sharedSet
	CandidateEmail string     `json:"candidateEmail,omitempty"`
	RevokedAt      *time.Time `json:"revokedAt,omitempty"`
	Token          string     `json:"token,omitempty"`
}

type questionSetHandler struct {
	*Handler
	repo    *Repository
	queries *sqlcgen.Queries
}

func (h *Handler) registerQuestionSets(mux httproute.Router) {
	sets := &questionSetHandler{Handler: h}
	if h != nil {
		if repo, ok := h.repo.(*Repository); ok && repo != nil && repo.db.Pool() != nil {
			sets.repo = repo
			sets.queries = sqlcgen.New(repo.db.Pool())
		}
	}
	pro := httproute.With(mux, httproute.Access(httproute.User),
		httproute.Entitlement(entitlementkit.FlagPersonalization), httproute.PaidOperation("sharing question sets requires Pro"))
	owner := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	public := httproute.With(mux, httproute.Access(httproute.Delegated), httproute.Free())
	upload := httproute.With(mux, httproute.Access(httproute.User), httproute.Free(),
		httproute.Timeout(httproute.UploadTimeout), httproute.MaxBody(maxSubmitBytes))
	pro.HandleFunc("POST "+questionSetsPath+"/authorize", sets.route(sets.authorize))
	pro.HandleFunc("POST "+questionSetsPath, sets.route(sets.create))
	owner.HandleFunc("GET "+questionSetsPath, sets.route(sets.list))
	owner.HandleFunc("DELETE "+questionSetsPath+"/{id}", sets.route(sets.revoke))
	owner.HandleFunc("GET "+questionSetsPath+"/{id}/submission", sets.route(sets.readSubmission))
	owner.HandleFunc("GET "+questionSetsPath+"/{id}/submission/audio/{questionId}", sets.route(sets.readAudio))
	public.HandleFunc("POST "+questionSetsPath+"/open", sets.route(sets.open))
	upload.HandleFunc("POST "+questionSetsPath+"/submit", sets.route(sets.submit))
}

func (h *questionSetHandler) route(next http.HandlerFunc) http.HandlerFunc {
	return h.publicFeature(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if h.queries == nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "question sets unavailable")
			return
		}
		next(w, r)
	})
}

func (h *questionSetHandler) member(w http.ResponseWriter, r *http.Request, pro bool) (*identitykit.Profile, setID, bool) {
	p, ok := h.profileWith(w, r, func(p *identitykit.Profile) bool {
		return !pro || h.incidentAccess != nil && h.incidentAccess(r.Context(), p)
	}, "Pro required")
	if !ok {
		return nil, setID{}, false
	}
	id, err := questionSetID(p.ID)
	if err != nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, id, false
	}
	return p, id, true
}

func (h *questionSetHandler) authorize(w http.ResponseWriter, r *http.Request) {
	if _, _, ok := h.member(w, r, true); ok {
		w.WriteHeader(http.StatusNoContent)
	}
}

func (in *createSetRequest) valid() bool {
	in.Title = strings.TrimSpace(in.Title)
	if in.Title == "" || utf8.RuneCountInString(in.Title) > 120 || strings.ContainsRune(in.Title, 0) ||
		len(in.Questions) == 0 || len(in.Questions) > maxQuestions {
		return false
	}
	if in.Mode == practice {
		return in.CandidateEmail == ""
	}
	in.CandidateEmail = strings.ToLower(strings.TrimSpace(in.CandidateEmail))
	addr, err := mail.ParseAddress(in.CandidateEmail)
	return in.Mode == takeHome && err == nil && addr.Address == in.CandidateEmail && len(in.CandidateEmail) <= 254
}

func resolvePrompts(skills map[string]*Skill, refs []questionRef) []questionPrompt {
	seen := make(map[string]bool, len(refs))
	out := make([]questionPrompt, 0, len(refs))
	for _, ref := range refs {
		skill := skills[ref.SkillID]
		if skill == nil || ref.QuestionID == "" || seen[ref.QuestionID] {
			return nil
		}
		seen[ref.QuestionID] = true
		var prompt string
		for _, q := range skill.InterviewQuestions {
			if q.ID == ref.QuestionID {
				prompt = q.Question
				break
			}
		}
		if len(skill.InterviewQuestions) == 0 {
			for i, angle := range skill.InterviewAngles {
				if ref.QuestionID == skill.ID+"-angle-"+strconv.Itoa(i) {
					prompt = angle.Prompt
					break
				}
			}
		}
		if strings.TrimSpace(prompt) == "" {
			return nil
		}
		out = append(out, questionPrompt{questionRef: ref, Prompt: prompt})
	}
	return out
}

func tokenHash(token string) []byte {
	if len(token) != base64.RawURLEncoding.EncodedLen(32) {
		return nil
	}
	hash := sha256.Sum256([]byte(token))
	return hash[:]
}

func (h *questionSetHandler) create(w http.ResponseWriter, r *http.Request) {
	p, owner, ok := h.member(w, r, true)
	if !ok {
		return
	}
	var in createSetRequest
	if err := httputil.DecodeStrictJSON(w, r, &in, 32<<10); err != nil || !in.valid() {
		httputil.WriteErr(w, http.StatusUnprocessableEntity, "invalid question set")
		return
	}
	catalog, err := h.publicCatalog(r.Context())
	if err != nil {
		setError(w, r, err)
		return
	}
	prompts := resolvePrompts(catalog.full.byID, in.Questions)
	if prompts == nil {
		httputil.WriteErr(w, http.StatusUnprocessableEntity, "unknown or duplicate question")
		return
	}
	questions, err := json.Marshal(prompts)
	if err != nil {
		setError(w, r, err)
		return
	}
	var rawToken [32]byte
	rand.Read(rawToken[:])
	token := base64.RawURLEncoding.EncodeToString(rawToken[:])
	args := sqlcgen.CreateQuestionSetParams{
		OwnerProfileID: owner, Title: in.Title, Mode: in.Mode, TokenHash: tokenHash(token),
		Questions: questions, CandidateEmail: in.CandidateEmail,
	}
	if in.Mode == takeHome {
		args.InterviewerName = p.DisplayName
	}
	created, err := h.queries.CreateQuestionSet(r.Context(), args)
	if err != nil {
		setError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, ownedSet{
		sharedSet:      sharedSet{ID: created.ID.String(), Title: in.Title, Mode: in.Mode, Questions: prompts, ExpiresAt: created.ExpiresAt.Time},
		CandidateEmail: in.CandidateEmail, Token: token,
	})
}

func setError(w http.ResponseWriter, r *http.Request, err error) {
	if setNotFound(err) {
		missingSet(w)
		return
	}
	httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "question set unavailable")
}

func missingSet(w http.ResponseWriter) {
	httputil.WriteErr(w, http.StatusNotFound, "question set unavailable")
}

func (h *questionSetHandler) list(w http.ResponseWriter, r *http.Request) {
	_, owner, ok := h.member(w, r, false)
	if !ok {
		return
	}
	rows, err := h.queries.ListQuestionSets(r.Context(), owner)
	if err != nil {
		setError(w, r, err)
		return
	}
	out := make([]ownedSet, 0, len(rows))
	for _, row := range rows {
		set := ownedSet{
			sharedSet:      sharedSet{ID: row.ID.String(), Title: row.Title, Mode: row.Mode, ExpiresAt: row.ExpiresAt.Time, SubmittedAt: optionalTime(row.SubmittedAt)},
			CandidateEmail: row.CandidateEmail, RevokedAt: optionalTime(row.RevokedAt),
		}
		if err := json.Unmarshal(row.Questions, &set.Questions); err != nil {
			setError(w, r, err)
			return
		}
		out = append(out, set)
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Sets []ownedSet `json:"sets"`
	}{out})
}

func (h *questionSetHandler) ownerSet(w http.ResponseWriter, r *http.Request) (setID, setID, bool) {
	_, owner, ok := h.member(w, r, false)
	if !ok {
		return setID{}, owner, false
	}
	id, err := questionSetID(r.PathValue("id"))
	if err != nil {
		missingSet(w)
		return id, owner, false
	}
	return id, owner, true
}

func (h *questionSetHandler) revoke(w http.ResponseWriter, r *http.Request) {
	id, owner, ok := h.ownerSet(w, r)
	if !ok {
		return
	}
	n, err := h.queries.RevokeQuestionSet(r.Context(), sqlcgen.RevokeQuestionSetParams{ID: id, OwnerProfileID: owner})
	if err == nil && n == 0 {
		missingSet(w)
		return
	}
	if err != nil {
		setError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *questionSetHandler) access(w http.ResponseWriter, r *http.Request, token string) (sharedSet, setID, bool) {
	var candidate setID
	hash := tokenHash(token)
	if hash == nil {
		missingSet(w)
		return sharedSet{}, candidate, false
	}
	row, err := h.queries.OpenQuestionSet(r.Context(), hash)
	if err != nil {
		setError(w, r, err)
		return sharedSet{}, candidate, false
	}
	if row.RevokedAt.Valid || !row.ExpiresAt.Time.After(time.Now()) {
		httputil.WriteErr(w, http.StatusGone, "link expired or revoked")
		return sharedSet{}, candidate, false
	}
	if row.Mode == takeHome {
		p, id, ok := h.member(w, r, false)
		if !ok {
			return sharedSet{}, candidate, false
		}
		if p.EmailVerifiedAt == nil || !strings.EqualFold(p.Email, row.CandidateEmail) ||
			row.CandidateProfileID.Valid && id != row.CandidateProfileID {
			httputil.WriteErr(w, http.StatusForbidden, "verified invited account required")
			return sharedSet{}, candidate, false
		}
		candidate = id
	}
	out := sharedSet{ID: row.ID.String(), Title: row.Title, Mode: row.Mode, ExpiresAt: row.ExpiresAt.Time,
		SubmittedAt: optionalTime(row.SubmittedAt), InterviewerName: row.InterviewerName}
	if err := json.Unmarshal(row.Questions, &out.Questions); err != nil {
		setError(w, r, err)
		return sharedSet{}, candidate, false
	}
	return out, candidate, true
}

func (h *questionSetHandler) open(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Token string `json:"token"`
	}
	if err := httputil.DecodeStrictJSON(w, r, &in, 1024); err != nil {
		httputil.WriteErr(w, http.StatusUnprocessableEntity, "invalid invitation")
		return
	}
	if set, _, ok := h.access(w, r, in.Token); ok {
		httputil.WriteJSON(w, http.StatusOK, set)
	}
}
