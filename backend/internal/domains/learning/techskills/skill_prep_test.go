package techskills

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

func TestSkillPrepMatchesResumeSkillsAndBuildsFourQuestionKinds(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	payload := `{
		"targetRole": "Staff Backend Engineer",
		"targetCompany": "Acme Cloud",
		"jobDescription": "We need a Staff Backend Engineer experienced in Go, PostgreSQL, Kubernetes, and Kafka.",
		"resume": {
			"summary": "Distributed systems engineer building high-throughput services.",
			"skills": [
				{"name": "Golang", "category": "Languages"},
				{"name": "PostgreSQL", "category": "Databases"},
				{"name": "CustomInternalTool", "category": "Internal"}
			],
			"experience": [
				{
					"company": "Datacore",
					"role": "Senior Systems Engineer",
					"bullets": [
						{"text": "Built low-latency ingestion in Go and PostgreSQL handling 40k rps with zero data loss."}
					]
				}
			],
			"projects": [
				{
					"name": "ClusterMesh",
					"description": "Multi-region service mesh deployed on Kubernetes.",
					"technologies": ["Kubernetes"]
				}
			]
		}
	}`

	resp, err := httpPost(t, srv.URL+"/api/tech-skills/skill-prep", "application/json", strings.NewReader(payload))
	if err != nil {
		t.Fatalf("POST skill-prep: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}

	var plan SkillPrepPlan
	if err := json.NewDecoder(resp.Body).Decode(&plan); err != nil {
		t.Fatalf("decode: %v", err)
	}

	if plan.TargetRole != "Staff Backend Engineer" || plan.TargetCompany != "Acme Cloud" {
		t.Fatalf("unexpected target metadata: %+v", plan)
	}
	if plan.MatchedCount < 3 {
		t.Fatalf("expected at least 3 matched skills (go, postgresql, kubernetes), got %d", plan.MatchedCount)
	}
	if len(plan.UnmatchedSkills) != 1 || plan.UnmatchedSkills[0] != "CustomInternalTool" {
		t.Fatalf("expected CustomInternalTool in unmatchedSkills, got %+v", plan.UnmatchedSkills)
	}

	byID := make(map[string]ResumeSkillPrepItem, len(plan.Items))
	for _, item := range plan.Items {
		byID[item.Skill.ID] = item
	}

	goItem, ok := byID["go"]
	if !ok {
		t.Fatalf("expected 'go' in matched items, got keys: %+v", plan.Items)
	}
	if !goItem.DeclaredInSkills || !goItem.InJobDescription {
		t.Errorf("expected go to be declaredInSkills and inJobDescription: %+v", goItem)
	}
	if goItem.ResumeCategory != "Languages" {
		t.Errorf("expected ResumeCategory='Languages', got %q", goItem.ResumeCategory)
	}

	hasExpEvidence := false
	for _, ev := range goItem.Evidence {
		if ev.Source == "experience" && ev.Company == "Datacore" && strings.Contains(ev.Snippet, "40k rps") {
			hasExpEvidence = true
		}
	}
	if !hasExpEvidence {
		t.Errorf("expected experience evidence from Datacore for go, got %+v", goItem.Evidence)
	}

	kinds := make(map[string]SkillInterviewQuestion)
	for _, q := range goItem.Questions {
		kinds[q.Kind] = q
		if q.Question == "" || len(q.KeyPoints) == 0 || q.ModelAnswer == "" {
			t.Errorf("incomplete question %+v", q)
		}
	}
	for _, wantKind := range []string{"concept", "pitfall", "tradeoff", "resume_experience"} {
		if _, exists := kinds[wantKind]; !exists {
			t.Errorf("missing question kind %q for go; got kinds: %+v", wantKind, kinds)
		}
	}
	if !strings.Contains(kinds["resume_experience"].Question, "Datacore") {
		t.Errorf("expected resume_experience question to reference Datacore, got %q", kinds["resume_experience"].Question)
	}
}

func TestEvaluateSkillAnswerScoresRubricAndStar(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	reqBody := `{
		"skillId": "go",
		"kind": "resume_experience",
		"question": "Walk through how you used Go at Datacore to handle 40k rps.",
		"keyPoints": [
			"Bounded concurrency with goroutines and channels",
			"Context cancellation to prevent goroutine leaks",
			"Measured p99 latency reduction in production"
		],
		"modelAnswer": "At Datacore I used bounded worker pools and context cancellation.",
		"answer": "While at Datacore on our ingestion service (Situation), we needed to sustain 40k rps without goroutine leaks or tail latency spikes (Task). I implemented bounded concurrency with worker pools, wired context cancellation across every downstream call, and profiled heap allocations with pprof (Action). As a result, p99 latency dropped by 65% and goroutine leaks were eliminated in production (Result)."
	}`

	resp, err := httpPost(t, srv.URL+"/api/tech-skills/skill-prep/evaluate", "application/json", strings.NewReader(reqBody))
	if err != nil {
		t.Fatalf("POST evaluate: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}

	var eval SkillAnswerEvaluation
	if err := json.NewDecoder(resp.Body).Decode(&eval); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if eval.Score < 75 || (eval.Verdict != "Strong" && eval.Verdict != "Solid") {
		t.Fatalf("expected Strong/Solid score >= 75 for comprehensive answer, got score=%d verdict=%q", eval.Score, eval.Verdict)
	}
	if len(eval.CoveredPoints) != 3 || len(eval.MissedPoints) != 0 {
		t.Errorf("expected all 3 keyPoints covered, got covered=%v missed=%v", eval.CoveredPoints, eval.MissedPoints)
	}
	if !eval.StarPresent.Situation || !eval.StarPresent.Task || !eval.StarPresent.Action || !eval.StarPresent.Result {
		t.Errorf("expected full STAR detection, got %+v", eval.StarPresent)
	}
}

func TestSkillPrepEndpointsRespectTechFlag(t *testing.T) {
	h := NewHandler(nil, nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Tech: false})
	mux := http.NewServeMux()
	h.Register(mux)

	for _, path := range []string{"/api/tech-skills/skill-prep", "/api/tech-skills/skill-prep/evaluate"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, strings.NewReader(`{}`)))
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("%s with tech flag off: status=%d, want 503", path, rec.Code)
		}
	}
}

func TestSkillPrepTradeoffNamesAlternativesByDisplayName(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	resp, err := httpPost(t, srv.URL+"/api/tech-skills/skill-prep", "application/json", strings.NewReader(`{"skills":["PostgreSQL"]}`))
	if err != nil {
		t.Fatalf("POST skill-prep: %v", err)
	}
	defer resp.Body.Close()
	var plan SkillPrepPlan
	if err := json.NewDecoder(resp.Body).Decode(&plan); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(plan.Items) != 1 {
		t.Fatalf("items = %d, want 1", len(plan.Items))
	}
	item := plan.Items[0]
	if item.Skill.ResumeSignals == nil || len(item.Skill.ResumeSignals.StrongBulletPatterns) == 0 {
		t.Fatalf("expected PostgreSQL resumeSignals to be populated, got %+v", item.Skill.ResumeSignals)
	}
	var foundCuratedTradeoff bool
	for _, q := range item.Questions {
		if q.Kind != "tradeoff" {
			continue
		}
		if q.Source != "curated" || q.ConciseAnswer == "" || q.DeepAnswer == "" || len(q.RedFlags) == 0 {
			t.Fatalf("expected curated tradeoff question with rich fields, got %+v", q)
		}
		foundCuratedTradeoff = true
	}
	if !foundCuratedTradeoff {
		t.Fatal("no tradeoff question for PostgreSQL")
	}

	// Verify fallback synthesis still names only 'alternative' relations by display name.
	fallbackSkill := item.Skill
	fallbackSkill.InterviewQuestions = nil
	fallbackQs := buildQuestionsForSkill(&fallbackSkill, nil, "", "", func(id string) string {
		if id == "mysql" {
			return "MySQL"
		}
		return id
	})
	for _, q := range fallbackQs {
		if q.Kind != "tradeoff" {
			continue
		}
		if !strings.Contains(q.Question, "choose MySQL instead") {
			t.Fatalf("fallback tradeoff question should name only the alternative MySQL, got %q", q.Question)
		}
		return
	}
	t.Fatal("no fallback tradeoff question for PostgreSQL")
}

func TestEvaluateSkillAnswerCapsCallerKeyPoints(t *testing.T) {
	points := make([]string, 40)
	for i := range points {
		points[i] = strings.Repeat("goroutine ", 200)
	}
	h := NewHandler(nil, nil)
	eval, err := h.EvaluateSkillAnswer(t.Context(), EvaluateSkillAnswerRequest{
		SkillID:   "go",
		Question:  "How do goroutines work?",
		KeyPoints: points,
		Answer:    "Goroutines are scheduled by the Go runtime onto OS threads.",
	})
	if err != nil {
		t.Fatalf("evaluate: %v", err)
	}
	if got := len(eval.CoveredPoints) + len(eval.MissedPoints); got != maxSkillPrepKeyPoints {
		t.Fatalf("graded %d points, want %d", got, maxSkillPrepKeyPoints)
	}
}

func BenchmarkScanTextForSkills(b *testing.B) {
	h := NewHandler(nil, nil)
	snap, err := h.publicCatalog(b.Context())
	if err != nil {
		b.Fatalf("publicCatalog: %v", err)
	}
	text := strings.Repeat(
		"Built distributed backends in Go, Python, PostgreSQL, Redis, Docker, and Kubernetes on AWS with Kafka and gRPC. ",
		10,
	)
	declared := map[string]bool{"go": true, "postgresql": true, "kubernetes": true}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		hits := scanTextForSkills(snap, text, declared)
		if len(hits) == 0 {
			b.Fatal("expected skill hits")
		}
	}
}

func TestLowerFirstKeepsMultiByteLeadIntact(t *testing.T) {
	for in, want := range map[string]string{
		"Use a heap":           "use a heap",
		"SQL joins":            "SQL joins",
		"\u201cAt least\u201d": "\u201cAt least\u201d",
		"\u00c9tat":            "\u00e9tat",
	} {
		if got := lowerFirst(in); got != want {
			t.Errorf("lowerFirst(%q) = %q, want %q", in, got, want)
		}
	}
}
