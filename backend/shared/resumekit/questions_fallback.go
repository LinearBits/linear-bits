package resumekit

import (
	"fmt"
	"strings"
)

func padTailoredFallbackQuestions(questions []InterviewQuestion, targetCount int, primaryRole, companyPhrase string) []InterviewQuestion {
	if targetCount <= len(questions) {
		return questions
	}
	seen := make(map[string]struct{}, len(questions))
	for _, q := range questions {
		seen[strings.ToLower(strings.TrimSpace(q.Question))] = struct{}{}
	}
	extras := append(defaultGenericQuestions(),
		InterviewQuestion{
			ID:           randomID("q-tradeoff"),
			Category:     "system_design",
			Question:     fmt.Sprintf("If you joined as a %s%s tomorrow and had to simplify one brittle system or workflow in your first 90 days, how would you choose what to tackle first and measure success?", primaryRole, companyPhrase),
			Rationale:    "Tests technical judgment, scoping, and measurable impact in an ambiguous environment.",
			TargetRole:   primaryRole,
			StarGuidance: "Compare user pain, operational risk, and delivery effort; anchor on one concrete metric you would track before and after.",
			SampleAnswer: fmt.Sprintf("In a prior %s role, I mapped incidents and developer wait time across services before proposing changes (Situation). I targeted the single flaky deployment path causing 40%% of rollbacks (Task), introduced automated smoke checks with staged rollout gates (Action), and cut failed deploys by 75%% in two months (Result).", primaryRole),
			Tags:         []string{"prioritization", "system-design", "impact"},
		},
		InterviewQuestion{
			ID:           randomID("q-collab"),
			Category:     "behavioral",
			Question:     "Tell me about a time you received critical technical feedback on a design or pull request that changed your approach.",
			Rationale:    "Assesses coachability, rigor, and collaborative engineering communication.",
			TargetRole:   primaryRole,
			StarGuidance: "Describe the initial proposal, the specific critique, how you evaluated trade-offs objectively, and what improved in the final outcome.",
			SampleAnswer: "During a design review for a batch-processing job, a peer flagged that my retry loop lacked idempotency keys (Situation). I paused implementation to re-check partial-failure paths (Task), added deterministic dedupe tokens and a replay test suite (Action), and prevented duplicate downstream writes during a broker failover the following month (Result).",
			Tags:         []string{"collaboration", "feedback", "quality"},
		},
	)
	for _, extra := range extras {
		if len(questions) >= targetCount {
			break
		}
		key := strings.ToLower(strings.TrimSpace(extra.Question))
		if _, dup := seen[key]; dup {
			continue
		}
		seen[key] = struct{}{}
		extra.TargetRole = primaryRole
		questions = append(questions, extra)
	}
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
