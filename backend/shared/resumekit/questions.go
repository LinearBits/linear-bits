package resumekit

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/aispend"
	openai "github.com/LinearBits/linear-bits/shared/llm"
)

func isFatalAISpendOrCancelError(ctx context.Context, err error) bool {
	if err == nil {
		return false
	}
	return errors.Is(err, aispend.ErrKillSwitch) ||
		errors.Is(err, aispend.ErrSpendCeiling) ||
		(ctx != nil && errors.Is(ctx.Err(), context.Canceled))
}

var (
	starSituationRe = regexp.MustCompile(`\b(when|while|at|company|team|client|project|system|situation|context|problem|during)\b`)
	starTaskRe      = regexp.MustCompile(`\b(needed|had to|goal|task|objective|responsible|aimed|target|required|challenge)\b`)
	starActionRe    = regexp.MustCompile(`\b(i |we |built|designed|implemented|refactored|created|migrated|optimized|wrote|developed|profiled|architected|led)\b`)
	starResultRe    = regexp.MustCompile(`\b(result|outcome|improved|reduced|increased|saved|delivered|percentage|%|achieved|users|seconds|ms|rps|latency)\b`)
)

// QuestionService handles interview question generation and practice answer evaluation.
type QuestionService struct {
	aiClient *openai.Client
}

// NewQuestionService creates a question service with optional AI client.
func NewQuestionService(aiClient *openai.Client) *QuestionService {
	if aiClient == nil {
		aiClient = openai.NewClient()
	}
	return &QuestionService{
		aiClient: aiClient,
	}
}

// NewTemplateQuestionService never calls an AI provider: questions come from
// the résumé-grounded templates and answers are scored by the STAR heuristics.
// Callers that resolved no allowed AI client use it, so a missing client can
// never fall back to the platform key the way NewQuestionService(nil) does.
func NewTemplateQuestionService() *QuestionService {
	return &QuestionService{}
}

func randomID(prefix string) string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%s-%s", prefix, hex.EncodeToString(b))
}

// unmarshalFlexibleResumeMapping decodes both Learn's ResumeMapping (skills: []string)
// and Jobs' ResumeMapping (skills: [{name, category, tags}]).
func unmarshalFlexibleResumeMapping(raw json.RawMessage) (*ResumeMapping, bool) {
	if len(raw) == 0 {
		return nil, false
	}
	var direct ResumeMapping
	if err := json.Unmarshal(raw, &direct); err == nil {
		return &direct, true
	}
	var jobsShape struct {
		Contact  ContactInfo `json:"contact"`
		Headline string      `json:"headline"`
		Summary  string      `json:"summary"`
		Skills   []struct {
			Name     string `json:"name"`
			Category string `json:"category"`
		} `json:"skills"`
		SkillCategories []SkillCategory   `json:"skillCategories"`
		Experience      []ExperienceEntry `json:"experience"`
		Education       []EducationEntry  `json:"education"`
		Projects        []ProjectEntry    `json:"projects"`
	}
	if err := json.Unmarshal(raw, &jobsShape); err != nil {
		return nil, false
	}
	skills := make([]string, 0, len(jobsShape.Skills))
	for _, s := range jobsShape.Skills {
		if name := strings.TrimSpace(s.Name); name != "" {
			skills = append(skills, name)
		}
	}
	return &ResumeMapping{
		Contact:         jobsShape.Contact,
		Headline:        jobsShape.Headline,
		Summary:         jobsShape.Summary,
		Skills:          skills,
		SkillCategories: jobsShape.SkillCategories,
		Experience:      jobsShape.Experience,
		Education:       jobsShape.Education,
		Projects:        jobsShape.Projects,
	}, true
}

// GenerateQuestions generates tailored interview questions based on the candidate's resume and target role/company.
func (s *QuestionService) GenerateQuestions(ctx context.Context, req GenerateQuestionsRequest) ([]InterviewQuestion, string, error) {
	if req.Resume == nil && len(req.ResumeRaw) > 0 {
		if parsed, ok := unmarshalFlexibleResumeMapping(req.ResumeRaw); ok {
			req.Resume = parsed
		}
	}

	if s.aiClient != nil && s.aiClient.Enabled() && req.Resume != nil {
		aiQuestions, err := s.generateWithAI(ctx, req)
		if isFatalAISpendOrCancelError(ctx, err) {
			return nil, "", err
		}
		if err == nil && len(aiQuestions) > 0 {
			return aiQuestions, "ai", nil
		}
	}

	return s.generateTailoredFallback(req), "template", nil
}

func (s *QuestionService) generateWithAI(ctx context.Context, req GenerateQuestionsRequest) ([]InterviewQuestion, error) {
	resumeSummaryJSON, _ := json.Marshal(req.Resume)
	targetRole := req.TargetRole
	if targetRole == "" {
		targetRole = req.JobTitle
	}
	if targetRole == "" && len(req.Resume.Experience) > 0 {
		targetRole = req.Resume.Experience[0].Role
	}

	company := req.TargetCompany
	if company == "" {
		company = req.JobCompany
	}

	encyclopediaContext := ""
	if len(req.SkillBriefs) > 0 {
		if kbBytes, err := json.Marshal(req.SkillBriefs); err == nil {
			encyclopediaContext = "\nTech Encyclopedia skill depth & pitfalls for candidate's stack:\n" + string(kbBytes) + "\n"
		}
	}

	prompt := fmt.Sprintf(`You are an expert interviewer preparing realistic, probing questions for a candidate.
Generate %s tailored interview questions strictly based on the candidate's past work experience, projects, and skills.
Target role: %s
Company context: %s
Job description context: %s%s
Resume JSON:
%s

Output must be valid JSON array with objects matching:
[
  {
    "category": "behavioral" | "technical" | "leadership" | "system_design",
    "question": "Clear, direct interview question",
    "rationale": "Why this specific question was selected for this candidate",
    "experienceHook": "Specific role, company, or bullet from their resume this targets",
    "starGuidance": "Coaching hint on framing Situation, Task, Action, and Result",
    "sampleAnswer": "A concise first-person model STAR answer grounded in their resume",
    "tags": ["tag1", "tag2"]
  }
]`, questionCountPhrase(req.Count), targetRole, company, truncate(req.JobDescription, 2000), encyclopediaContext, string(resumeSummaryJSON))

	system := "You are a senior hiring manager crafting personalized interview questions grounded in the candidate's resume. Output only JSON."
	respText, err := s.aiClient.Complete(ctx, system, prompt)
	if err != nil {
		return nil, err
	}

	cleanJSON := cleanJSONFence(respText)
	var rawList []struct {
		Category       string   `json:"category"`
		Question       string   `json:"question"`
		Rationale      string   `json:"rationale"`
		ExperienceHook string   `json:"experienceHook"`
		StarGuidance   string   `json:"starGuidance"`
		SampleAnswer   string   `json:"sampleAnswer"`
		Tags           []string `json:"tags"`
	}

	if err := json.Unmarshal([]byte(cleanJSON), &rawList); err != nil {
		return nil, err
	}

	out := make([]InterviewQuestion, 0, len(rawList))
	for i, item := range rawList {
		out = append(out, InterviewQuestion{
			ID:             fmt.Sprintf("q-ai-%d", i+1),
			Category:       item.Category,
			Question:       item.Question,
			Rationale:      item.Rationale,
			TargetRole:     targetRole,
			ExperienceHook: item.ExperienceHook,
			StarGuidance:   item.StarGuidance,
			SampleAnswer:   item.SampleAnswer,
			Tags:           item.Tags,
		})
	}
	if n := clampQuestionCount(req.Count); n > 0 && len(out) > n {
		out = out[:n]
	}
	return out, nil
}

// Bounds for GenerateQuestionsRequest.Count; the mock interview picker offers
// counts inside them.
const (
	minQuestionCount = 3
	maxQuestionCount = 10
)

// clampQuestionCount keeps a requested count inside the allowed range; 0 (not
// requested) stays 0.
func clampQuestionCount(count int) int {
	if count <= 0 {
		return 0
	}
	return min(max(count, minQuestionCount), maxQuestionCount)
}

// questionCountPhrase is how many questions the AI prompt asks for: exactly
// the requested count, or the historic 6 to 8 when none was requested.
func questionCountPhrase(count int) string {
	if n := clampQuestionCount(count); n > 0 {
		return fmt.Sprintf("exactly %d", n)
	}
	return "6 to 8"
}

func (s *QuestionService) generateTailoredFallback(req GenerateQuestionsRequest) []InterviewQuestion {
	var questions []InterviewQuestion

	r := req.Resume
	if r == nil {
		if req.TargetRole == "" && req.JobTitle == "" {
			return defaultGenericQuestions()
		}
		// No résumé, but a role: the generic openers plus the role-aware
		// behavioral, ownership and fit questions, which need only the role.
		empty := req
		empty.Resume = &ResumeMapping{}
		return append(defaultGenericQuestions(), s.generateTailoredFallback(empty)...)
	}

	primaryRole := "Software Engineer"
	if len(r.Experience) > 0 && r.Experience[0].Role != "" {
		primaryRole = r.Experience[0].Role
	}
	if req.TargetRole != "" {
		primaryRole = req.TargetRole
	} else if req.JobTitle != "" {
		primaryRole = req.JobTitle
	}

	targetCompany := strings.TrimSpace(req.TargetCompany)
	if targetCompany == "" {
		targetCompany = strings.TrimSpace(req.JobCompany)
	}
	companyPhrase := ""
	if targetCompany != "" {
		companyPhrase = " at " + targetCompany
	}

	// 1. Role & Experience-grounded Question from most recent role
	if len(r.Experience) > 0 {
		exp0 := r.Experience[0]
		bulletText := ""
		if len(exp0.Bullets) > 0 {
			bulletText = exp0.Bullets[0].Text
		} else if len(exp0.Highlights) > 0 {
			bulletText = exp0.Highlights[0]
		}
		hook := fmt.Sprintf("%s at %s", exp0.Role, exp0.Company)
		if bulletText != "" {
			hook += ": \"" + truncate(bulletText, 85) + "\""
		}

		questions = append(questions, InterviewQuestion{
			ID:             randomID("q-exp"),
			Category:       "technical",
			Question:       fmt.Sprintf("During your time as %s at %s, what was the most complex technical hurdle you tackled, and what trade-offs did you make in your solution?", exp0.Role, exp0.Company),
			Rationale:      fmt.Sprintf("Directly assesses your practical engineering problem-solving in your role at %s.", exp0.Company),
			TargetRole:     primaryRole,
			ExperienceHook: hook,
			StarGuidance:   "Detail the technical constraint (Situation), your objective (Task), the architectural choices you investigated (Action), and the measurable latency/throughput/adoption outcome (Result).",
			SampleAnswer:   fmt.Sprintf("While working as %s at %s (Situation), our primary ingestion path hit tail-latency bottlenecks under burst load, and my goal was to cut p99 latency without doubling compute spend (Task). I profiled lock contention, decoupled synchronous serialization into bounded worker pools, and rolled out canary telemetry (Action). As a result, p99 latency dropped by over 70%% while sustaining peak daily volume with zero dropped events (Result).", exp0.Role, exp0.Company),
			Tags:           []string{"experience", "problem-solving", "architecture"},
		})
	}

	// 2. Behavioral / Conflict Resolution from second or first role
	if len(r.Experience) > 1 {
		exp1 := r.Experience[1]
		questions = append(questions, InterviewQuestion{
			ID:             randomID("q-beh"),
			Category:       "behavioral",
			Question:       fmt.Sprintf("At %s, can you describe an occasion where you had a strong technical disagreement with a team member or stakeholder? How did you align on a resolution?", exp1.Company),
			Rationale:      fmt.Sprintf("Explores communication and consensus-building skills in a real team setting at %s.", exp1.Company),
			TargetRole:     primaryRole,
			ExperienceHook: fmt.Sprintf("Role as %s at %s", exp1.Role, exp1.Company),
			StarGuidance:   "Avoid placing blame. Focus on objective data/metrics used to evaluate alternatives and preserve team cohesion.",
			SampleAnswer:   fmt.Sprintf("At %s, a teammate and I disagreed on whether to introduce a distributed cache or optimize our existing query path before a major launch (Situation). We needed an evidence-based decision within 48 hours to stay on schedule (Task). I paired with them to benchmark both approaches against production replay traffic and documented failure modes in a one-page RFC (Action). The benchmark proved query indexing solved 85%% of the latency with zero new operational surface, and the team adopted the RFC unanimously (Result).", exp1.Company),
			Tags:           []string{"behavioral", "collaboration", "conflict-resolution"},
		})
	} else {
		questions = append(questions, InterviewQuestion{
			ID:           randomID("q-beh"),
			Category:     "behavioral",
			Question:     "Describe a high-stakes project deadline where requirements changed late in the cycle. How did you prioritize deliverables?",
			Rationale:    "Evaluates adaptability and prioritization under changing constraints.",
			TargetRole:   primaryRole,
			StarGuidance: "Explain how you negotiated scope vs deadline and what you sacrificed to keep core quality high.",
			SampleAnswer: "Two weeks before a customer launch, compliance requirements added mandatory audit logging (Situation). My task was to ship on the original date without regressing reliability (Task). I split the work into a synchronous append-only audit hook for launch and deferred the analytics UI by one sprint after aligning with product (Action). We shipped on time with 100% compliance sign-off and zero post-launch incidents (Result).",
			Tags:         []string{"behavioral", "adaptability", "prioritization"},
		})
	}

	// 3. Skills / Tech-stack Probe (enriched with Tech Encyclopedia when available)
	if len(req.SkillBriefs) > 0 {
		sb := req.SkillBriefs[0]
		promptText := sb.InterviewPrompt
		if promptText == "" {
			promptText = fmt.Sprintf("You highlight %s on your resume. Walk through a production concurrency, scaling, or failure-mode challenge (such as %s) you solved with %s.", sb.Name, sb.PitfallTitle, sb.Name)
		}
		guidance := sb.InterviewNotes
		if sb.PitfallTitle != "" {
			if guidance != "" {
				guidance += " · Watch out for pitfall: " + sb.PitfallTitle
			} else {
				guidance = "Address production pitfall: " + sb.PitfallTitle + " — " + sb.PitfallDetail
			}
		}
		if guidance == "" {
			guidance = "Discuss runtime internals, failure modes, and measurable production trade-offs."
		}
		sample := sb.InterviewNotes
		if sample == "" {
			sample = sb.Summary
		}
		if sb.ReviewPoint != "" {
			sample = strings.TrimSuffix(sample, ".") + ". In production I enforce " + sb.ReviewPoint + " and verify p99 stability under load."
		}
		questions = append(questions, InterviewQuestion{
			ID:             randomID("q-skill"),
			Category:       "technical",
			Question:       promptText,
			Rationale:      fmt.Sprintf("Grounded in the Tech Encyclopedia entry for %s on your resume.", sb.Name),
			TargetRole:     primaryRole,
			ExperienceHook: fmt.Sprintf("Encyclopedia Skill: %s", sb.Name),
			StarGuidance:   guidance,
			SampleAnswer:   sample,
			Tags:           []string{"skills-deep-dive", strings.ToLower(sb.ID), "encyclopedia"},
		})
	} else if len(r.Skills) > 0 {
		topSkills := r.Skills
		if len(topSkills) > 3 {
			topSkills = topSkills[:3]
		}
		skillList := strings.Join(topSkills, ", ")
		questions = append(questions, InterviewQuestion{
			ID:             randomID("q-skill"),
			Category:       "technical",
			Question:       fmt.Sprintf("You highlighted expertise in %s. Can you dive deep into an internal optimization or production pitfall you encountered when using this stack at scale?", skillList),
			Rationale:      "Verifies real-world proficiency beyond buzzwords on your resume.",
			TargetRole:     primaryRole,
			ExperienceHook: fmt.Sprintf("Skills: %s", skillList),
			StarGuidance:   "Discuss concurrency, memory management, profiling, or distributed state nuances that demonstrate depth.",
			SampleAnswer:   fmt.Sprintf("In production with %s, we noticed periodic tail-latency spikes every 15 minutes under high concurrency (Situation). I was tasked with isolating the root cause without disrupting live traffic (Task). Using flamegraphs and connection-pool metrics, I traced the spikes to unbounded goroutine/worker churn and tuned pool reuse with backpressure limits (Action). Tail p99 stabilized by 65%% and CPU utilization dropped 22%% across the cluster (Result).", skillList),
			Tags:           []string{"skills-deep-dive", "internals", "optimization"},
		})
	}

	// 4. Project or Highlights Probe
	if len(r.Projects) > 0 {
		p := r.Projects[0]
		questions = append(questions, InterviewQuestion{
			ID:             randomID("q-proj"),
			Category:       "system_design",
			Question:       fmt.Sprintf("In your project '%s', what led you to choose your technology stack, and what would you re-architect if the active traffic increased 100x?", p.Name),
			Rationale:      fmt.Sprintf("Evaluates architectural vision on your highlighted project '%s'.", p.Name),
			TargetRole:     primaryRole,
			ExperienceHook: fmt.Sprintf("Project: %s", p.Name),
			StarGuidance:   "Cover caching, database sharding, queue decoupling, and stateless failure recovery.",
			SampleAnswer:   fmt.Sprintf("When building %s, I prioritized strict consistency and low operational overhead (Situation). To scale 100x (Task), I would partition state by tenant hash, introduce read-through edge caching, and decouple write-heavy fanout behind partitioned log consumers with idempotent replay (Action), keeping p99 read latency under 25ms at 100x throughput (Result).", p.Name),
			Tags:           []string{"system-design", "scalability", "trade-offs"},
		})
	} else if len(r.Experience) > 0 && len(r.Experience[0].Bullets) > 1 {
		b := r.Experience[0].Bullets[1].Text
		questions = append(questions, InterviewQuestion{
			ID:             randomID("q-proj"),
			Category:       "system_design",
			Question:       fmt.Sprintf("You mentioned '%s'. How was this system architected for fault tolerance and observability?", truncate(b, 70)),
			Rationale:      "Probes the reliability and monitoring dimensions of your implementation.",
			TargetRole:     primaryRole,
			ExperienceHook: b,
			StarGuidance:   "Discuss metrics, alerting, circuit breakers, and post-mortem learnings.",
			SampleAnswer:   "To guarantee fault tolerance during that rollout (Situation/Task), I instrumented golden-signal SLIs with OpenTelemetry, added circuit breakers with jittered exponential backoff, and rehearsed failover in staging game days (Action), achieving 99.98% availability with sub-minute automated recovery (Result).",
			Tags:           []string{"reliability", "observability", "system-design"},
		})
	}

	// 5. Leadership & Mentorship
	questions = append(questions, InterviewQuestion{
		ID:           randomID("q-lead"),
		Category:     "leadership",
		Question:     "Tell me about a time you identified an unaddressed gap in team process, tooling, or code quality and took ownership of improving it.",
		Rationale:    "Measures proactive engineering ownership and long-term codebase stewardship.",
		TargetRole:   primaryRole,
		StarGuidance: "Clarify whether anyone asked you to take this on, how you gained buy-in, and the lasting team impact.",
		SampleAnswer: "I noticed new engineers were spending 3+ days debugging flaky integration environments (Situation). Although not on my sprint board, I set a goal to make local and CI verification deterministic (Task). I built containerized test fixtures, documented a 10-minute onboarding runbook, and hosted a brown-bag session for 6 engineers (Action). CI flake rate fell from 18% to under 1% and onboarding time dropped to half a day (Result).",
		Tags:         []string{"ownership", "mentorship", "initiative"},
	})

	// 6. Growth & Target Role / Company Alignment
	questions = append(questions, InterviewQuestion{
		ID:           randomID("q-growth"),
		Category:     "behavioral",
		Question:     fmt.Sprintf("Looking forward to your next chapter as a %s%s, what areas of engineering do you want to deepen, and how does your past background set you up for success?", primaryRole, companyPhrase),
		Rationale:    "Evaluates self-awareness, trajectory, and alignment with the target role.",
		TargetRole:   primaryRole,
		StarGuidance: "Connect a specific past challenge that sparked your curiosity with the forward-looking skills you are developing.",
		SampleAnswer: fmt.Sprintf("Having scaled core backend and distributed infrastructure in my recent roles (Situation), I want to deepen my impact as a %s%s driving cross-team architecture and reliability at scale (Task). I have already led multi-service migrations, mentored engineers, and established production observability standards (Action), which allows me to contribute immediately while growing into broader technical strategy (Result).", primaryRole, companyPhrase),
		Tags:         []string{"growth", "motivation", "vision"},
	})

	return questions
}

func defaultGenericQuestions() []InterviewQuestion {
	return []InterviewQuestion{
		{
			ID:           "q-gen-1",
			Category:     "behavioral",
			Question:     "Walk me through a recent technical project you are proud of. What was the core problem, your approach, and the final impact?",
			Rationale:    "Standard opener to evaluate narrative structure and technical communication.",
			StarGuidance: "Give a 30-second context, 1-minute on your specific technical contributions, and 30-seconds on concrete impact.",
			SampleAnswer: "In my last project, our API gateway suffered p99 spikes during traffic bursts (Situation). My task was to reduce tail latency below 100ms (Task). I profiled memory allocations, introduced Redis token-bucket rate limiting, and tuned connection pooling (Action), cutting p99 latency by 68% across 12k requests/sec (Result).",
			Tags:         []string{"introductory", "project-overview"},
		},
		{
			ID:           "q-gen-2",
			Category:     "technical",
			Question:     "Describe an incident where a production bug or outage occurred under your watch. How did you diagnose, mitigate, and prevent recurrence?",
			Rationale:    "Tests composure under pressure and debugging methodology.",
			StarGuidance: "Focus on telemetry, triage decisions, clear communication during outage, and post-mortem action items.",
			SampleAnswer: "During a database schema rollout, lock contention caused elevated 5xx errors (Situation). My task was to restore service immediately and ship the migration safely (Task). I rolled back the lock-heavy DDL within 3 minutes, rewrote it using expand-and-contract online batching, and added CI lock-timeout guards (Action), completing the migration the next day with zero downtime (Result).",
			Tags:         []string{"debugging", "incident-response"},
		},
	}
}

// EvaluateAnswer evaluates a practice interview response.
func (s *QuestionService) EvaluateAnswer(ctx context.Context, req EvaluateAnswerRequest) (*AnswerEvaluation, error) {
	if s.aiClient != nil && s.aiClient.Enabled() {
		raw, err := s.aiClient.EvaluateInterviewAnswer(ctx, req.Question, req.Answer, req.JobTitle+" "+req.ResumeContext)
		if isFatalAISpendOrCancelError(ctx, err) {
			return nil, err
		}
		if err == nil {
			var aiOut struct {
				Score          int      `json:"score"`
				Strengths      []string `json:"strengths"`
				Gaps           []string `json:"gaps"`
				Star           StarItem `json:"star"`
				StarPresent    StarItem `json:"starPresent"`
				ImprovedAnswer string   `json:"improvedAnswer"`
				SampleAnswer   string   `json:"sampleAnswer"`
				CoachingTip    string   `json:"coachingTip"`
			}
			if err := json.Unmarshal(raw, &aiOut); err == nil && aiOut.Score > 0 {
				star := aiOut.Star
				if !star.Situation && !star.Task && !star.Action && !star.Result {
					star = aiOut.StarPresent
				}
				improved := aiOut.ImprovedAnswer
				if improved == "" {
					improved = aiOut.SampleAnswer
				}
				tip := aiOut.CoachingTip
				if tip == "" {
					tip = "Lead with a concise 15-second Situation/Task setup, dedicate 60% of your answer to your personal technical Actions, and finish with quantified Results."
				}
				return &AnswerEvaluation{
					Score:          aiOut.Score,
					RelevanceScore: (aiOut.Score * 92) / 100,
					ClarityScore:   (aiOut.Score * 95) / 100,
					StarPresent:    star,
					Strengths:      aiOut.Strengths,
					Gaps:           aiOut.Gaps,
					ImprovedAnswer: improved,
					SampleAnswer:   improved,
					CoachingTip:    tip,
				}, nil
			}
		}
	}

	return evaluateWithHeuristics(req.Question, req.Answer), nil
}

func evaluateWithHeuristics(question, answer string) *AnswerEvaluation {
	text := strings.ToLower(answer)
	wordCount := len(strings.Fields(answer))

	hasSituation := starSituationRe.MatchString(text)
	hasTask := starTaskRe.MatchString(text)
	hasAction := starActionRe.MatchString(text)
	hasResult := starResultRe.MatchString(text)

	var score int
	var strengths []string
	var gaps []string

	if wordCount < 30 {
		score = 45
		gaps = append(gaps, "Response is brief (~few sentences); expand with architectural context and trade-offs.")
	} else if wordCount > 260 {
		score = 76
		strengths = append(strengths, "Thorough, detailed response covering multiple technical dimensions.")
	} else {
		score = 80
		strengths = append(strengths, "Ideal verbal delivery length (~60–90 seconds spoken).")
	}

	if hasSituation && hasAction {
		score += 10
		strengths = append(strengths, "Clearly articulates the problem context and personal technical actions.")
	} else {
		gaps = append(gaps, "Distinguish your personal engineering actions ('I designed/built...') from broader team efforts.")
	}

	if hasTask {
		score += 4
		strengths = append(strengths, "Frames a clear engineering goal and constraint.")
	} else {
		gaps = append(gaps, "State the explicit goal or SLA constraint you were trying to meet (Task).")
	}

	if hasResult {
		score += 8
		strengths = append(strengths, "Quantifies concrete engineering impact and measurable outcomes.")
	} else {
		gaps = append(gaps, "Close with measurable metrics (e.g., p99 latency reduced by X%, throughput scaled to Y rps).")
	}

	if score > 96 {
		score = 96
	}

	improved := buildImprovedAnswer(answer, hasSituation, hasTask, hasAction, hasResult)

	return &AnswerEvaluation{
		Score:          score,
		RelevanceScore: (score * 92) / 100,
		ClarityScore:   (score * 95) / 100,
		StarPresent: StarItem{
			Situation: hasSituation,
			Task:      hasTask,
			Action:    hasAction,
			Result:    hasResult,
		},
		Strengths:      strengths,
		Gaps:           gaps,
		ImprovedAnswer: improved,
		SampleAnswer:   improved,
		CoachingTip:    "Anchor your opening in a concrete scenario (Situation/Task), emphasize your personal technical decisions (Action), and quantify the final impact with before/after metrics (Result).",
	}
}

func buildImprovedAnswer(candidateAnswer string, hasSit, hasTask, hasAct, hasRes bool) string {
	trimmed := strings.TrimSpace(candidateAnswer)
	if hasSit && hasTask && hasAct && hasRes && len(strings.Fields(trimmed)) >= 40 {
		return fmt.Sprintf("Polished STAR Version: %s — This structure clearly walks the interviewer from problem context through your specific technical decisions to measurable production impact.", trimmed)
	}
	return "In my role on the core platform team, our service experienced tail-latency spikes under peak load (Situation). My objective was to reduce p99 latency below 200ms without increasing cluster cost (Task). I profiled the hot path, replaced synchronous lock contention with batched streaming workers in Go, and added automated canary alerts (Action). As a result, p99 latency dropped by 74% to 165ms and held zero error-budget burn over the following quarter (Result)."
}

func cleanJSONFence(s string) string {
	s = strings.TrimSpace(s)
	if strings.HasPrefix(s, "```json") {
		s = strings.TrimPrefix(s, "```json")
	} else if strings.HasPrefix(s, "```") {
		s = strings.TrimPrefix(s, "```")
	}
	s = strings.TrimSuffix(s, "```")
	return strings.TrimSpace(s)
}

func truncate(s string, max int) string {
	if max <= 0 {
		return ""
	}
	if len(s) <= max {
		return s
	}
	for max > 0 && !utf8.RuneStart(s[max]) {
		max--
	}
	return s[:max] + "..."
}
