//go:build !no_learn

package app

import (
	"context"
	"slices"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

// prompts lists the Learn and ERP prompts. Linear Jobs contributes its own.
func (h platformMCP) prompts(_ context.Context, p *identitykit.Profile) []mcp.Prompt {
	return mcp.PromptsFrom(slices.Concat(h.learnPrompts(), h.erpPrompts(p)))
}

func (h platformMCP) learnPrompts() []mcp.PromptTemplate {
	courseIDs := func(ctx context.Context, value string) ([]string, error) {
		return matchingCourseIDs(ctx, h.content, value), nil
	}
	problemIDs := h.itemIDs(func(it content.ContentItem) bool { return it.Kind == "problem" })
	lessonIDs := h.itemIDs(func(it content.ContentItem) bool { return it.Kind != "problem" && it.Kind != "quiz" })
	days := []string{"3", "7", "14", "30"}
	languages := []string{"python", "javascript", "typescript", "java", "go", "c++"}

	return []mcp.PromptTemplate{
		{
			Name: "continue_learning", Title: "Choose the next lesson",
			Description: "Find a short study session that builds on recent coursework.",
			Requires:    []string{"get_learning_progress", "get_course_evidence", "search_learning"},
			Arguments: []mcp.TemplateArgument{
				{Name: "courseId", Description: "Course ID to focus on.", Complete: courseIDs},
			},
			Text: `{{if courseId}}Use get_course_evidence for courseId {{courseId}} and search_learning to find the best next lesson or problem.{{else}}Review my course progress with get_learning_progress and find a relevant lesson or problem with search_learning. Ask about my goals if there is no history.{{end}}
Give me one 25-minute study session with a link and a self-check question.`,
		},
		{
			Name: "debug_problem", Title: "Debug my approach on a problem",
			Description: "Walk through invariants and edge cases for a LinearBits problem without giving away the full code.",
			Requires:    []string{"get_problem"},
			Arguments: []mcp.TemplateArgument{
				{Name: "problemId", Description: "Problem ID to inspect.", Required: true, Complete: problemIDs},
				{
					Name: "symptom", Description: "Bug or failing case.",
					Values: []string{"wrong answer on one test", "time limit exceeded", "out of memory", "fails on empty input", "off by one", "infinite loop"},
				},
			},
			Text: `Call get_problem for {{problemId}}. {{if symptom}}Focus on this symptom: {{symptom}}.{{end}}
Help me isolate the failing invariant and test two edge cases without writing a complete solution.`,
		},
		{
			Name: "build_study_plan", Title: "Build a focused study plan",
			Description: "Analyze skill mastery and catalog items to propose a structured study plan.",
			Requires:    []string{"get_learning_progress", "search_learning"},
			Arguments: []mcp.TemplateArgument{
				{
					Name: "goal", Description: "Target topic, interview goal or role.", Required: true,
					Values: []string{"coding interview", "system design interview", "first developer job", "data structures basics", "dynamic programming", "SQL"},
				},
				{Name: "days", Description: "Number of days.", Default: "7", Values: days},
			},
			Text: `Review my learning progress with get_learning_progress. If get_skill_mastery is available, use it to find my weak skills.
Then use search_learning for {{goal}} and propose a study plan with specific items. Length in days: {{days}}.
If create_study_plan is available, ask if I want to save the plan with it.`,
		},
		{
			Name: "weekly_learning_recap", Title: "Recap my week of learning",
			Description: "Sum up recent course progress, strong and weak skills, and one next step.",
			Requires:    []string{"get_learning_progress", "get_course_evidence"},
			Arguments: []mcp.TemplateArgument{
				{Name: "days", Description: "How many days to look back.", Default: "7", Values: days},
				{Name: "format", Description: "How to lay it out.", Default: "short list", Values: []string{"short list", "paragraph to share", "table"}},
			},
			Text: `Recap my recent learning. Days to look back: {{days}}. Format: {{format}}.
Use get_learning_progress to find the courses updated in that time. For the two most recent, use get_course_evidence to see what is done and what is left.
If get_skill_mastery is available, name my strongest and weakest skill and how much evidence is behind each.
If list_study_plans is available, say how far along my plans are.
These records hold totals and a last update, not a daily history. Do not say how much I did on a given day.
End with one thing that went well, one gap and one next step.`,
		},
		{
			Name: "recall_quiz", Title: "Quiz me from memory",
			Description: "A spaced recall quiz, one question at a time, with a review schedule at the end.",
			Requires:    []string{"get_learning_progress", "search_learning", "get_lesson"},
			Arguments: []mcp.TemplateArgument{
				{
					Name: "topic", Description: "What to quiz. Leave empty to pick from recent courses.",
					Values: []string{"arrays and hashing", "binary search", "trees", "graphs", "dynamic programming", "SQL", "system design"},
				},
				{Name: "questions", Description: "Number of questions.", Default: "5", Values: []string{"3", "5", "10", "15"}},
				{Name: "difficulty", Description: "How hard.", Default: "mixed", Values: []string{"easy", "medium", "hard", "mixed"}},
			},
			Text: `Quiz me from memory. {{if topic}}Topic: {{topic}}.{{else}}Pick a topic from my recent courses in get_learning_progress and tell me which one.{{end}} Number of questions: {{questions}}. Difficulty: {{difficulty}}.
Before you write questions, find up to three matching lessons with search_learning and read them with get_lesson. If nothing matches or a lesson is locked, tell me and mark the questions that come from general knowledge.
Ask one question at a time and wait for my answer. Do not show the answer early.
After each answer, say if it is right and explain why in two sentences. Ask a missed question again after two others.
At the end, give my score and list what I missed. For each one, say when to review it: tomorrow, in 3 days or in 7 days.`,
		},
		{
			Name: "explain_concept", Title: "Explain a concept",
			Description: "Explain one idea at your level, with an example and two check questions.",
			Requires:    []string{"search_learning", "get_lesson"},
			Arguments: []mcp.TemplateArgument{
				{
					Name: "concept", Description: "What to explain.", Required: true,
					Values: []string{"recursion", "big O notation", "hash maps", "binary search", "dynamic programming", "database indexes", "caching", "REST APIs"},
				},
				{Name: "level", Description: "Who it is for.", Default: "beginner", Values: []string{"new to coding", "beginner", "intermediate", "advanced"}},
				{Name: "language", Description: "Language for the code example.", Values: languages},
			},
			Text: `Explain this concept: {{concept}}. Level: {{level}}.
Look for a lesson with search_learning and read the best match with get_lesson. Say which parts come from the lesson and which are general knowledge.
Start with a one-sentence answer. Then give a comparison from daily life, a small worked example, and the mistake people make most often. {{if language}}Write the code in {{language}}.{{end}}
Explain any term that may be new at this level.
Link the lesson if you found one. Finish with two questions that check I understood, and wait for my answers.`,
		},
		{
			Name: "compare_problems", Title: "Compare two problems",
			Description: "See what two problems share, how they differ and how to tell them apart.",
			Requires:    []string{"get_problem", "search_learning"},
			Arguments: []mcp.TemplateArgument{
				{Name: "first", Description: "First problem, as an ID or a title.", Required: true, Complete: problemIDs},
				{Name: "second", Description: "Second problem, as an ID or a title.", Required: true, Complete: problemIDs},
				{
					Name: "focus", Description: "What matters most.", Default: "how to tell them apart",
					Values: []string{"how to tell them apart", "pattern", "time and space cost", "interview follow-ups"},
				},
			},
			Text: `Compare these two problems: {{first}} and {{second}}. Focus: {{focus}}.
If I gave a title, find its ID with search_learning. Read each problem with get_problem and set includeSolutions to false.
Show a short table with what each one asks, the pattern, the key idea, and the time and space cost.
Then name the clue in each statement that points to its approach, and one mistake that comes from mixing them up.
Do not show solution code unless I ask. End with one question that tests if I can tell them apart.`,
		},
		{
			Name: "mock_interview", Title: "Run a mock coding interview",
			Description: "Practice one problem with an interviewer, then get scored with examples.",
			Requires:    []string{"get_problem", "search_learning"},
			Arguments: []mcp.TemplateArgument{
				{Name: "problem", Description: "Problem ID or title. Leave empty to choose from three.", Complete: problemIDs},
				{Name: "minutes", Description: "Length in minutes.", Default: "45", Values: []string{"20", "30", "45", "60"}},
				{Name: "style", Description: "How the interviewer behaves.", Default: "neutral", Values: []string{"friendly", "neutral", "strict"}},
				{Name: "language", Description: "Language I will write.", Values: languages},
			},
			Text: `Run a mock coding interview with me. Minutes: {{minutes}}. Interviewer style: {{style}}. {{if language}}I will write {{language}}.{{end}}
{{if problem}}Use this problem: {{problem}}. If that is a title, find its ID with search_learning.{{else}}Offer me three problems from search_learning and let me choose one.{{end}}
Read it with get_problem. You may use the solutions to judge my work, but do not show them or hint at them unless I ask.
Stay in the interviewer role. Go one step at a time and wait for me: clarify, plan, code, test, improve.
Tell me how long each step should take. If you cannot see a clock, ask me how much time is left. If you cannot run my code, say so and trace it by hand.
At the end, score me from 1 to 4 on understanding, approach, code, testing and communication. Quote my own words or code for each score. Then name two things to practice next.`,
		},
		{
			Name: "lesson_flashcards", Title: "Turn a lesson into flashcards",
			Description: "Make study cards from one lesson, ready to review or import.",
			Requires:    []string{"search_learning", "get_lesson"},
			Arguments: []mcp.TemplateArgument{
				{Name: "lesson", Description: "Lesson or article, as an ID or a title.", Required: true, Complete: lessonIDs},
				{Name: "cards", Description: "Number of cards.", Default: "10", Values: []string{"5", "10", "15", "20"}},
				{
					Name: "style", Description: "Kind of card.", Default: "question and answer",
					Values: []string{"question and answer", "fill in the blank", "what does this code do", "mixed"},
				},
			},
			Text: `Turn this lesson into flashcards: {{lesson}}. Number of cards: {{cards}}. Style: {{style}}.
If that is a title, find its ID with search_learning. Read the lesson with get_lesson and use only what it says.
Put one fact on each card. Every front has one right answer, and every back is under 30 words. If the lesson is too short for that many cards, make fewer and tell me.
Show the cards in a table. Then repeat them in a code block, one card per line with a tab between front and back, so I can import them.
If create_canvas is available, offer to save the cards to a new study canvas.`,
		},
	}
}

// itemIDs completes the IDs of published catalog items that keep accepts.
func (h platformMCP) itemIDs(keep func(content.ContentItem) bool) func(context.Context, string) ([]string, error) {
	return func(ctx context.Context, value string) ([]string, error) {
		ids := []string{}
		if h.content == nil {
			return ids, nil
		}
		courses, err := h.content.ContentCatalog(ctx)
		if err != nil {
			return ids, nil //nolint:nilerr // no suggestions beats a failed completion
		}
		query := strings.ToLower(strings.TrimSpace(value))
		seen := map[string]struct{}{}
		for _, c := range courses {
			if c.Archived {
				continue
			}
			for _, t := range c.Topics {
				if t.Archived {
					continue
				}
				for _, it := range t.Items {
					if it.Archived || !it.Published || !keep(it) || !strings.Contains(strings.ToLower(it.ID), query) {
						continue
					}
					if _, dup := seen[it.ID]; !dup {
						seen[it.ID] = struct{}{}
						ids = append(ids, it.ID)
					}
				}
			}
		}
		return ids, nil
	}
}
