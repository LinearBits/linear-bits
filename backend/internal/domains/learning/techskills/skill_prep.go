package techskills

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxSkillPrepSkills      = 60
	maxSkillPrepAnswerRunes = 12000
	maxSkillPrepJDRunes     = 20000
	maxSkillPrepKeyPoints   = 12
	maxSkillPrepPointRunes  = 400
)

var (
	ErrTooManyPrepSkills = errors.New("too many skills requested for interview prep")
	ErrAnswerRequired    = errors.New("answer is required")

	skillTokenRe = regexp.MustCompile(`(?i)[a-z0-9+#./-]+`)
)

// ResumeSkillEvidence records where on a candidate's resume a matched skill appears.
type ResumeSkillEvidence struct {
	Source      string `json:"source"` // "skills" | "experience" | "project" | "summary"
	Role        string `json:"role,omitempty"`
	Company     string `json:"company,omitempty"`
	ProjectName string `json:"projectName,omitempty"`
	Snippet     string `json:"snippet,omitempty"`
}

// SkillInterviewQuestion is a structured interview prep question grounded in the
// Tech Encyclopedia and (when available) the candidate's own resume evidence.
type SkillInterviewQuestion struct {
	ID            string   `json:"id"`
	SkillID       string   `json:"skillId"`
	SkillName     string   `json:"skillName"`
	Kind          string   `json:"kind"`       // "concept" | "pitfall" | "tradeoff" | "debugging" | "system_design" | "resume_experience"
	Difficulty    string   `json:"difficulty"` // "core" | "production" | "staff"
	Question      string   `json:"question"`
	WhyAsked      string   `json:"whyAsked"`
	ResumeHook    string   `json:"resumeHook,omitempty"`
	KeyPoints     []string `json:"keyPoints"`
	ModelAnswer   string   `json:"modelAnswer"`
	ConciseAnswer string   `json:"conciseAnswer,omitempty"`
	DeepAnswer    string   `json:"deepAnswer,omitempty"`
	RedFlags      []string `json:"redFlags,omitempty"`
	FollowUps     []string `json:"followUps"`
	Roles         []string `json:"roles,omitempty"`
	Source        string   `json:"source,omitempty"`
}

// ResumeSkillPrepItem pairs a matched Encyclopedia skill with resume provenance
// and tailored multi-angle interview questions.
type ResumeSkillPrepItem struct {
	Skill            Skill                    `json:"skill"`
	MatchedFrom      []string                 `json:"matchedFrom"`
	DeclaredInSkills bool                     `json:"declaredInSkills"`
	InJobDescription bool                     `json:"inJobDescription,omitempty"`
	ResumeCategory   string                   `json:"resumeCategory,omitempty"`
	Evidence         []ResumeSkillEvidence    `json:"evidence"`
	Questions        []SkillInterviewQuestion `json:"questions"`
}

// SkillPrepPlan is the response payload for POST /api/tech-skills/skill-prep
// and POST /api/resumes/{id}/skill-prep.
type SkillPrepPlan struct {
	TargetRole        string                `json:"targetRole,omitempty"`
	TargetCompany     string                `json:"targetCompany,omitempty"`
	TotalResumeSkills int                   `json:"totalResumeSkills"`
	MatchedCount      int                   `json:"matchedCount"`
	UnmatchedSkills   []string              `json:"unmatchedSkills"`
	MissingJobSkills  []string              `json:"missingJobSkills"`
	Items             []ResumeSkillPrepItem `json:"items"`
	Source            string                `json:"source"`
}

// SkillPrepRequest is the input for building an Encyclopedia-backed skill prep plan.
type SkillPrepRequest struct {
	Resume         json.RawMessage `json:"resume,omitempty"`
	Skills         []string        `json:"skills,omitempty"`
	TargetRole     string          `json:"targetRole,omitempty"`
	TargetCompany  string          `json:"targetCompany,omitempty"`
	JobDescription string          `json:"jobDescription,omitempty"`
}

// EvaluateSkillAnswerRequest scores a candidate's practice answer against the
// skill's Encyclopedia rubric and STAR/technical depth heuristics.
type EvaluateSkillAnswerRequest struct {
	SkillID     string   `json:"skillId"`
	QuestionID  string   `json:"questionId,omitempty"`
	Kind        string   `json:"kind,omitempty"`
	Question    string   `json:"question"`
	KeyPoints   []string `json:"keyPoints,omitempty"`
	ModelAnswer string   `json:"modelAnswer,omitempty"`
	Answer      string   `json:"answer"`
}

// SkillStarBreakdown tracks which STAR elements are present in a response.
type SkillStarBreakdown struct {
	Situation bool `json:"situation"`
	Task      bool `json:"task"`
	Action    bool `json:"action"`
	Result    bool `json:"result"`
}

// SkillAnswerEvaluation is returned by POST /api/tech-skills/skill-prep/evaluate.
type SkillAnswerEvaluation struct {
	Score          int                `json:"score"`
	Verdict        string             `json:"verdict"` // "Strong" | "Solid" | "Developing" | "Needs Depth"
	CoveredPoints  []string           `json:"coveredPoints"`
	MissedPoints   []string           `json:"missedPoints"`
	MatchedTerms   []string           `json:"matchedTerms"`
	StarPresent    SkillStarBreakdown `json:"starPresent"`
	Feedback       string             `json:"feedback"`
	ImprovedAnswer string             `json:"improvedAnswer"`
}

// BuildSkillPrep resolves skills from a candidate's resume (and/or explicit skill
// list) against the Tech Encyclopedia, attaches resume evidence, and generates
// 4-angle interview prep questions per matched skill.
func (h *Handler) BuildSkillPrep(ctx context.Context, req SkillPrepRequest) (*SkillPrepPlan, error) {
	if len(req.Skills) > maxSkillPrepSkills {
		return nil, ErrTooManyPrepSkills
	}
	snap, err := h.publicCatalog(ctx)
	if err != nil {
		return nil, err
	}
	return buildSkillPrepFromSnapshot(snap, req), nil
}

func buildSkillPrepFromSnapshot(snap *catalogSnapshot, req SkillPrepRequest) *SkillPrepPlan {
	var parsed flexibleResumeMapping
	if len(req.Resume) > 0 {
		_ = json.Unmarshal(req.Resume, &parsed)
	}

	targetRole := strings.TrimSpace(req.TargetRole)
	if targetRole == "" {
		targetRole = strings.TrimSpace(parsed.Headline)
	}
	if targetRole == "" && len(parsed.Experience) > 0 {
		targetRole = strings.TrimSpace(parsed.Experience[0].Role)
	}
	targetCompany := strings.TrimSpace(req.TargetCompany)

	type skillAccumulator struct {
		skill            *Skill
		matchedFrom      []string
		matchedSet       map[string]bool
		declaredInSkills bool
		inJobDescription bool
		resumeCategory   string
		evidence         []ResumeSkillEvidence
		evidenceSet      map[string]bool
		order            int
	}

	accumByID := make(map[string]*skillAccumulator)
	var unmatched []string
	unmatchedSet := make(map[string]bool)
	declaredRawCount := 0
	seenRawDeclared := make(map[string]bool)
	nextOrder := 0

	ensureAccum := func(sk *Skill) *skillAccumulator {
		acc, ok := accumByID[sk.ID]
		if !ok {
			acc = &skillAccumulator{
				skill:       cloneSkill(sk),
				matchedSet:  make(map[string]bool),
				evidenceSet: make(map[string]bool),
				order:       nextOrder,
			}
			nextOrder++
			accumByID[sk.ID] = acc
		}
		return acc
	}

	addMatchedToken := func(acc *skillAccumulator, raw string) {
		clean := strings.TrimSpace(raw)
		if clean == "" {
			return
		}
		low := strings.ToLower(clean)
		if !acc.matchedSet[low] {
			acc.matchedSet[low] = true
			acc.matchedFrom = append(acc.matchedFrom, clean)
		}
	}

	addEvidence := func(acc *skillAccumulator, ev ResumeSkillEvidence) {
		if len(acc.evidence) >= 5 {
			return
		}
		key := ev.Source + "|" + ev.Role + "|" + ev.Company + "|" + ev.ProjectName + "|" + ev.Snippet
		if acc.evidenceSet[key] {
			return
		}
		acc.evidenceSet[key] = true
		acc.evidence = append(acc.evidence, ev)
	}

	recordDeclaredSkill := func(rawName, category string, source ResumeSkillEvidence) {
		name := strings.TrimSpace(rawName)
		if name == "" {
			return
		}
		low := strings.ToLower(name)
		if !seenRawDeclared[low] {
			seenRawDeclared[low] = true
			declaredRawCount++
		}
		if sk := matchSkillNameOrPhrase(snap, name); sk != nil {
			acc := ensureAccum(sk)
			acc.declaredInSkills = true
			if acc.resumeCategory == "" && category != "" && !isGenericCategory(category) {
				acc.resumeCategory = category
			}
			addMatchedToken(acc, name)
			addEvidence(acc, source)
			return
		}
		if !unmatchedSet[low] && len(strings.Fields(name)) <= 4 {
			unmatchedSet[low] = true
			unmatched = append(unmatched, name)
		}
	}

	// 1. Explicit request skills (e.g. when filtering or querying specific skills).
	for _, s := range req.Skills {
		recordDeclaredSkill(s, "", ResumeSkillEvidence{
			Source:  "skills",
			Snippet: "Selected for interview prep",
		})
	}

	// 2. Declared resume skills & skill categories.
	for _, row := range parseFlexibleSkills(parsed.SkillsRaw) {
		recordDeclaredSkill(row.Name, row.Category, ResumeSkillEvidence{
			Source:  "skills",
			Snippet: formatSkillListingSnippet(row.Name, row.Category),
		})
		for _, tag := range row.Tags {
			recordDeclaredSkill(tag, row.Category, ResumeSkillEvidence{
				Source:  "skills",
				Snippet: formatSkillListingSnippet(tag, row.Category),
			})
		}
	}
	for _, cat := range parsed.SkillCategories {
		for _, s := range cat.Skills {
			recordDeclaredSkill(s, cat.Category, ResumeSkillEvidence{
				Source:  "skills",
				Snippet: formatSkillListingSnippet(s, cat.Category),
			})
		}
	}

	// 3. Project technologies & tags.
	for _, proj := range parsed.Projects {
		pName := strings.TrimSpace(proj.Name)
		for _, tech := range append(append([]string(nil), proj.Technologies...), proj.Tags...) {
			if sk := matchSkillNameOrPhrase(snap, tech); sk != nil {
				acc := ensureAccum(sk)
				acc.declaredInSkills = true
				addMatchedToken(acc, tech)
				snippet := strings.TrimSpace(proj.Description)
				if snippet == "" && len(proj.Bullets) > 0 {
					snippet = strings.TrimSpace(proj.Bullets[0].Text)
				}
				if snippet == "" {
					snippet = "Used in project " + pName
				}
				addEvidence(acc, ResumeSkillEvidence{
					Source:      "project",
					ProjectName: pName,
					Snippet:     truncateRunesClean(snippet, 180),
				})
			}
		}
	}

	declaredIDs := make(map[string]bool, len(accumByID))
	for id := range accumByID {
		declaredIDs[id] = true
	}

	// 4. Scan Experience bullets & highlights for both declared and inferred skills.
	for _, exp := range parsed.Experience {
		role := strings.TrimSpace(exp.Role)
		company := strings.TrimSpace(exp.Company)
		for _, b := range exp.Bullets {
			text := strings.TrimSpace(b.Text)
			if text == "" {
				continue
			}
			for _, tag := range b.Tags {
				if sk := matchSkillNameOrPhrase(snap, tag); sk != nil {
					acc := ensureAccum(sk)
					addMatchedToken(acc, tag)
					addEvidence(acc, ResumeSkillEvidence{
						Source:  "experience",
						Role:    role,
						Company: company,
						Snippet: truncateRunesClean(text, 180),
					})
				}
			}
			for _, hit := range scanTextForSkills(snap, text, declaredIDs) {
				acc := ensureAccum(hit.skill)
				addMatchedToken(acc, hit.matchedText)
				addEvidence(acc, ResumeSkillEvidence{
					Source:  "experience",
					Role:    role,
					Company: company,
					Snippet: truncateRunesClean(text, 180),
				})
			}
		}
		for _, hl := range exp.Highlights {
			text := strings.TrimSpace(hl)
			if text == "" {
				continue
			}
			for _, hit := range scanTextForSkills(snap, text, declaredIDs) {
				acc := ensureAccum(hit.skill)
				addMatchedToken(acc, hit.matchedText)
				addEvidence(acc, ResumeSkillEvidence{
					Source:  "experience",
					Role:    role,
					Company: company,
					Snippet: truncateRunesClean(text, 180),
				})
			}
		}
	}

	// 5. Scan Project descriptions & bullets.
	for _, proj := range parsed.Projects {
		pName := strings.TrimSpace(proj.Name)
		if desc := strings.TrimSpace(proj.Description); desc != "" {
			for _, hit := range scanTextForSkills(snap, desc, declaredIDs) {
				acc := ensureAccum(hit.skill)
				addMatchedToken(acc, hit.matchedText)
				addEvidence(acc, ResumeSkillEvidence{
					Source:      "project",
					ProjectName: pName,
					Snippet:     truncateRunesClean(desc, 180),
				})
			}
		}
		for _, b := range proj.Bullets {
			text := strings.TrimSpace(b.Text)
			if text == "" {
				continue
			}
			for _, hit := range scanTextForSkills(snap, text, declaredIDs) {
				acc := ensureAccum(hit.skill)
				addMatchedToken(acc, hit.matchedText)
				addEvidence(acc, ResumeSkillEvidence{
					Source:      "project",
					ProjectName: pName,
					Snippet:     truncateRunesClean(text, 180),
				})
			}
		}
	}

	// 6. Scan Summary.
	if summary := strings.TrimSpace(parsed.Summary); summary != "" {
		for _, hit := range scanTextForSkills(snap, summary, declaredIDs) {
			acc := ensureAccum(hit.skill)
			addMatchedToken(acc, hit.matchedText)
			addEvidence(acc, ResumeSkillEvidence{
				Source:  "summary",
				Snippet: truncateRunesClean(summary, 180),
			})
		}
	}

	// 7. Scan Job Description (if provided) to flag target-job skills & missing gaps.
	var missingJobSkills []string
	if jd := truncateRunesClean(strings.TrimSpace(req.JobDescription), maxSkillPrepJDRunes); jd != "" {
		seenMissing := make(map[string]bool)
		for _, hit := range scanTextForSkills(snap, jd, declaredIDs) {
			if acc, ok := accumByID[hit.skill.ID]; ok {
				acc.inJobDescription = true
			} else if !seenMissing[hit.skill.ID] {
				seenMissing[hit.skill.ID] = true
				missingJobSkills = append(missingJobSkills, hit.skill.Name)
			}
		}
	}

	// If explicit req.Skills was passed as a filter on a resume, keep only those skills
	// when both Resume and Skills were provided, or keep all if Skills was the only input.
	var filterIDs map[string]bool
	if len(req.Resume) > 0 && len(req.Skills) > 0 {
		filterIDs = make(map[string]bool, len(req.Skills))
		for _, raw := range req.Skills {
			if sk := matchSkillNameOrPhrase(snap, raw); sk != nil {
				filterIDs[sk.ID] = true
			}
		}
	}

	accList := make([]*skillAccumulator, 0, len(accumByID))
	for _, acc := range accumByID {
		if len(filterIDs) > 0 && !filterIDs[acc.skill.ID] {
			continue
		}
		accList = append(accList, acc)
	}

	// Sort: skills in job description first, then declared skills before inferred,
	// then skills with experience/project evidence, then original order.
	sort.SliceStable(accList, func(i, j int) bool {
		a, b := accList[i], accList[j]
		if a.inJobDescription != b.inJobDescription {
			return a.inJobDescription
		}
		if a.declaredInSkills != b.declaredInSkills {
			return a.declaredInSkills
		}
		aHasExp := hasRichEvidence(a.evidence)
		bHasExp := hasRichEvidence(b.evidence)
		if aHasExp != bHasExp {
			return aHasExp
		}
		return a.order < b.order
	})

	if len(accList) > maxSkillPrepSkills {
		accList = accList[:maxSkillPrepSkills]
	}

	items := make([]ResumeSkillPrepItem, 0, len(accList))
	for _, acc := range accList {
		if acc.matchedFrom == nil {
			acc.matchedFrom = []string{acc.skill.Name}
		}
		if acc.evidence == nil {
			acc.evidence = []ResumeSkillEvidence{}
		}
		questions := buildQuestionsForSkill(acc.skill, acc.evidence, targetRole, targetCompany, snap.skillName)
		items = append(items, ResumeSkillPrepItem{
			Skill:            *acc.skill,
			MatchedFrom:      acc.matchedFrom,
			DeclaredInSkills: acc.declaredInSkills,
			InJobDescription: acc.inJobDescription,
			ResumeCategory:   acc.resumeCategory,
			Evidence:         acc.evidence,
			Questions:        questions,
		})
	}

	if unmatched == nil {
		unmatched = []string{}
	}
	if missingJobSkills == nil {
		missingJobSkills = []string{}
	}
	totalResumeSkills := declaredRawCount
	if len(items)+len(unmatched) > totalResumeSkills {
		totalResumeSkills = len(items) + len(unmatched)
	}

	return &SkillPrepPlan{
		TargetRole:        targetRole,
		TargetCompany:     targetCompany,
		TotalResumeSkills: totalResumeSkills,
		MatchedCount:      len(items),
		UnmatchedSkills:   unmatched,
		MissingJobSkills:  missingJobSkills,
		Items:             items,
		Source:            "encyclopedia",
	}
}

func (h *Handler) handleSkillPrep(w http.ResponseWriter, r *http.Request) {
	var req SkillPrepRequest
	if !decodeJSONRequest(w, r, &req) {
		return
	}
	if len(req.Skills) > maxSkillPrepSkills {
		httputil.WriteErr(w, http.StatusBadRequest, "at most 60 skills are allowed")
		return
	}
	plan, err := h.BuildSkillPrep(r.Context(), req)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "skill prep unavailable")
		return
	}
	setCatalogNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, plan)
}

func (h *Handler) handleEvaluateSkillAnswer(w http.ResponseWriter, r *http.Request) {
	var req EvaluateSkillAnswerRequest
	if !decodeJSONRequest(w, r, &req) {
		return
	}
	if strings.TrimSpace(req.Answer) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "answer is required")
		return
	}
	if strings.TrimSpace(req.Question) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "question is required")
		return
	}
	eval, err := h.EvaluateSkillAnswer(r.Context(), req)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "skill answer evaluation unavailable")
		return
	}
	setCatalogNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, eval)
}
