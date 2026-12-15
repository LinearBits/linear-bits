package youtubestudio

import (
	"fmt"
	"strings"
	"time"
)

// maxStudioAIGuidanceChars bounds the free-text fields a prompt interpolates
// verbatim; on the platform key a pasted megabyte cost far past the ceiling.
const maxStudioAIGuidanceChars = 2000

func buildOpenAIPromptsForAction(action string, req YouTubeStudioAIGenerateRequest) (string, string) {
	req.Title = truncateForPrompt(req.Title, 300)
	req.Pattern = truncateForPrompt(req.Pattern, 300)
	req.Difficulty = truncateForPrompt(req.Difficulty, 100)
	req.KeyConcept = truncateForPrompt(req.KeyConcept, maxStudioAIGuidanceChars)
	req.CustomPrompt = truncateForPrompt(req.CustomPrompt, maxStudioAIGuidanceChars)
	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = "LinearBits Studio Episode"
	}
	pattern := strings.TrimSpace(req.Pattern)
	if pattern == "" {
		pattern = "Algorithms & Systems"
	}
	difficulty := strings.TrimSpace(req.Difficulty)
	if difficulty == "" {
		difficulty = "Medium"
	}

	systemPrompt := "You are the LinearBits Executive Producer and Principal Technical Author. You write high-retention YouTube engineering scripts and deep technical articles. Never use generic filler. Use concrete invariants, crisp short sentences for teleprompter reading (14-18 words per line), and explicit stage cues: [00:00] Chapter N: Title, [ON CAMERA], [SCREEN DEMO], KEY IDEA:, and WATCH OUT:."

	switch action {
	case "script_hook":
		return systemPrompt, fmt.Sprintf(
			"Generate 3 high-retention opening hooks (1: Contrarian Invariant Hook, 2: Interview Freeze Failure-Mode Hook, 3: Visual Memory Trace Hook) and 5 high-CTR YouTube titles for:\nTitle: %s\nPattern: %s (%s)\nConcept: %s\nCustom guidance: %s\n\nExisting Script:\n%s",
			title, pattern, difficulty, req.KeyConcept, req.CustomPrompt, truncateForPrompt(req.Transcript, 4500),
		)
	case "script_merge_flagship":
		return systemPrompt, fmt.Sprintf(
			"Synthesize the Problem Narration and Method Explanation into a unified, world-class Flagship YouTube Teleprompter Script for %s (%s · %s).\nInclude:\n- [00:00] Chapter 1: The Interview Trap & Concrete Trace\n- [03:00] Chapter 2: Why Brute Force Collapses\n- [07:00] Chapter 3: The Core Invariant & Step-by-Step State Trace\n- [13:00] Chapter 4: Line-by-Line Implementation & Edge Cases\nUse [ON CAMERA], [SCREEN DEMO], KEY IDEA:, and WATCH OUT: cues.\n\nProblem Narration:\n%s\n\nMethod Explanation:\n%s\n\nCurrent Transcript:\n%s\n\nCustom instructions: %s",
			title, pattern, difficulty,
			truncateForPrompt(req.ProblemTranscript, 3000),
			truncateForPrompt(req.MethodTranscript, 3000),
			truncateForPrompt(req.Transcript, 3000),
			req.CustomPrompt,
		)
	case "script_shorts":
		return systemPrompt, fmt.Sprintf(
			"Extract 3 viral 60-second vertical YouTube Shorts scripts from %s (%s). Format each Short with [00:00] Hook, [00:12] Visual Shift, and [00:45] Loop Payoff.\n\nSource Script:\n%s",
			title, pattern, truncateForPrompt(req.Transcript, 5000),
		)
	case "script_publish_pack":
		return systemPrompt, fmt.Sprintf(
			"Create a complete YouTube Publish Pack for %s (%s · %s): 5 high-CTR titles, SEO YouTube description with chapter timestamps, thumbnail visual brief, and pinned comment.\n\nScript:\n%s",
			title, pattern, difficulty, truncateForPrompt(req.Transcript, 5000),
		)
	case "script_to_article":
		return systemPrompt, fmt.Sprintf(
			"Transform this YouTube teleprompter script into a flagship LinearBits long-form technical article in Markdown for Articles Studio.\nTitle: %s\nPattern: %s (%s)\nInclude:\n1. A compelling opening paradox and invariant thesis\n2. Clear Markdown section headings (##)\n3. Concrete trace examples and code blocks\n4. A 'Common Trap' callout section\nCustom instructions: %s\n\nSource Script:\n%s",
			title, pattern, difficulty, req.CustomPrompt, truncateForPrompt(req.Transcript, 6000),
		)
	case "article_to_script":
		return systemPrompt, fmt.Sprintf(
			"Transform this LinearBits technical article into a camera-ready YouTube Teleprompter Script with [00:00] Chapter headers, [ON CAMERA] and [SCREEN DEMO] cues, KEY IDEA: callouts, and WATCH OUT: traps.\nTitle: %s\nCustom instructions: %s\n\nSource Article:\n%s",
			title, req.CustomPrompt, truncateForPrompt(req.ArticleMarkdown, 6000),
		)
	case "article_copilot":
		return systemPrompt, fmt.Sprintf(
			"Polish and elevate this LinearBits technical article for publication. Sharpen the prose, strengthen the core invariant explanation, and provide 3 editorial review notes.\nTitle: %s\nCustom instructions: %s\n\nArticle Draft:\n%s",
			title, req.CustomPrompt, truncateForPrompt(req.ArticleMarkdown, 6000),
		)
	case "extractor_expand":
		return systemPrompt, fmt.Sprintf(
			"Expand these raw transcript notes into a structured multi-chapter YouTube teleprompter script at %d WPM with [MM:SS] Chapter headers, [ON CAMERA] and [SCREEN DEMO] cues, KEY IDEA: callouts, and WATCH OUT: warnings.\nTitle: %s\nCustom instructions: %s\n\nRaw Notes:\n%s",
			maxInt(req.TargetWPM, 140), title, req.CustomPrompt, truncateForPrompt(req.Transcript, 6000),
		)
	default: // script_polish
		return systemPrompt, fmt.Sprintf(
			"Polish and tighten this YouTube teleprompter script for %s (%s · %s). Break dense paragraphs into punchy spoken lines, preserve all technical accuracy, and ensure clean [MM:SS] Chapter headers, [ON CAMERA], [SCREEN DEMO], KEY IDEA:, and WATCH OUT: cues.\nCustom instructions: %s\n\nScript:\n%s",
			title, pattern, difficulty, req.CustomPrompt, truncateForPrompt(req.Transcript, 6000),
		)
	}
}

func truncateForPrompt(s string, maxChars int) string {
	s = strings.TrimSpace(s)
	runes := []rune(s)
	if len(runes) <= maxChars {
		return s
	}
	return string(runes[:maxChars]) + "\n...[truncated]"
}

func maxInt(a, b int) int {
	if a > 0 {
		return a
	}
	return b
}

func applyOpenAICompletionToResponse(resp *YouTubeStudioAIGenerateResponse, action string, completion string) {
	cleaned := strings.TrimSpace(completion)
	switch action {
	case "script_to_article", "article_copilot":
		resp.ArticleBody = cleaned
		resp.Summary = fmt.Sprintf("OpenAI (%s) generated article draft for %s.", resp.Model, resp.Title)
	case "script_hook", "script_publish_pack":
		resp.YouTubeDesc = cleaned
		lines := strings.Split(cleaned, "\n")
		var hooks []string
		for _, l := range lines {
			trimmed := strings.TrimSpace(l)
			if len(trimmed) > 20 && len(hooks) < 4 {
				hooks = append(hooks, trimmed)
			}
		}
		if len(hooks) > 0 {
			resp.Hooks = hooks
		}
		resp.Transcript = cleaned
	default:
		resp.Transcript = cleaned
	}
}

func buildStudioAIFallback(action string, req YouTubeStudioAIGenerateRequest, model string) YouTubeStudioAIGenerateResponse {
	now := time.Now().UTC()
	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = "Algorithmic Invariant Walkthrough"
	}
	pattern := strings.TrimSpace(req.Pattern)
	if pattern == "" {
		pattern = "Arrays & Hashing"
	}
	difficulty := strings.TrimSpace(req.Difficulty)
	if difficulty == "" {
		difficulty = "Medium"
	}
	concept := strings.TrimSpace(req.KeyConcept)
	if concept == "" {
		concept = fmt.Sprintf("Maintain the %s invariant at every step so redundant scans disappear.", pattern)
	}

	baseTx := strings.TrimSpace(req.Transcript)
	if baseTx == "" && strings.TrimSpace(req.ArticleMarkdown) != "" {
		baseTx = strings.TrimSpace(req.ArticleMarkdown)
	}

	hooks := []string{
		fmt.Sprintf("[ON CAMERA] Most candidates fail %s in interviews not because they don't know %s, but because they mutate state before checking the invariant.", title, pattern),
		fmt.Sprintf("[ON CAMERA] Why does a nested scan collapse on %s when N hits 100,000—and how does one state lookup turn O(N²) into a single clean pass?", title),
		fmt.Sprintf("[SCREEN DEMO] Watch what happens at index 2 of %s when we trade a forward search for an instant invariant check.", title),
	}

	titles := []string{
		fmt.Sprintf("%s: The %s Invariant Interviewers Expect", title, pattern),
		fmt.Sprintf("Stop Memorizing %s — Trace This %s Rule Instead", title, pattern),
		fmt.Sprintf("How to Solve %s in One Pass (%s Visual Walkthrough)", title, difficulty),
		fmt.Sprintf("Why 80%% of Candidates Miss This Edge Case in %s", title),
		fmt.Sprintf("%s Full Breakdown: Brute Force vs Optimal %s", title, pattern),
	}

	shorts := []map[string]string{
		{
			"title":  fmt.Sprintf("%s in 55 Seconds: The Invariant", title),
			"script": fmt.Sprintf("[00:00] Chapter 1: The 55-Second Hook\n[ON CAMERA]\nIf you start %s with a nested loop, you already lost 10 minutes on the clock.\n[00:14] Chapter 2: The Single-Pass Shift\n[SCREEN DEMO]\nKEY IDEA: %s\n[00:42] Chapter 3: The Edge Case\nWATCH OUT: Always verify the invariant before mutating state so duplicate indices never collide.", title, concept),
		},
		{
			"title":  fmt.Sprintf("The #1 Bug in %s (%s)", title, pattern),
			"script": fmt.Sprintf("[00:00] Chapter 1: The Silent Bug\n[ON CAMERA]\nLook closely at line 6 of %s. One off-by-one order swap breaks every duplicate input.\n[00:18] Chapter 2: The Fix\n[SCREEN DEMO]\nQuery the invariant first, then commit the current element.", title),
		},
		{
			"title":  fmt.Sprintf("Visualizing %s Without Memorizing Code", title),
			"script": fmt.Sprintf("[00:00] Chapter 1: Visual Memory Anchor\n[ON CAMERA]\nYou don't forget %s because it's hard. You forget it because you memorized syntax instead of the spatial invariant.\n[00:20] Chapter 2: The Rule\nKEY IDEA: %s", title, concept),
		},
	}

	polishedTranscript := fmt.Sprintf(`[00:00] Chapter 1: The Interview Trap & Concrete Trace
[ON CAMERA]
Most candidates recognize %s immediately, yet still drop points in the first five minutes.
Why? Because they jump straight into syntax before naming the invariant that makes %s work.
KEY IDEA: %s

[02:15] Chapter 2: Why the Naive Scan Collapses
[SCREEN DEMO]
When we re-scan the remaining elements from scratch at every index, we repeat the exact same comparisons over and over.
WATCH OUT: Repeating work across overlapping states turns a linear pass into quadratic time.

[05:30] Chapter 3: The Optimal %s Walkthrough
[SCREEN DEMO]
Let's trace the state transition step by step on a concrete example.
%s

[10:45] Chapter 4: Complexity & Interview Wrap-Up
[ON CAMERA]
COMPLEXITY: Time is optimal and auxiliary space tracks only the active invariant state.
State that trade-off clearly to your interviewer before writing the closing brace.`,
		title,
		pattern,
		concept,
		pattern,
		nonEmptyOrDefault(baseTx, "At each index, check whether the complementary state is already recorded before inserting the current element."),
	)

	if action == "script_merge_flagship" && (req.ProblemTranscript != "" || req.MethodTranscript != "") {
		polishedTranscript = fmt.Sprintf(`[00:00] Chapter 1: Problem Framing & Concrete Trace
[ON CAMERA]
%s

[04:30] Chapter 2: The %s Method & Core Invariant
[SCREEN DEMO]
KEY IDEA: %s
%s

[11:00] Chapter 3: Edge Cases & Complexity Verification
[ON CAMERA]
WATCH OUT: Verify boundary inputs and duplicate states before returning.
COMPLEXITY: Optimal single-pass execution with explicit invariant verification.`,
			nonEmptyOrDefault(req.ProblemTranscript, fmt.Sprintf("Let's frame %s with a concrete input trace.", title)),
			pattern,
			concept,
			nonEmptyOrDefault(req.MethodTranscript, "Apply the core invariant at each step of the traversal."),
		)
	}

	articleBody := fmt.Sprintf(`# %s

> **Core Invariant:** %s

## 1. Why Recognition Fails Under Interview Pressure

When you encounter **%s** (%s · %s), your first instinct is often to reach for a familiar code template. Yet templates crumble the moment a constraint shifts. Instead of memorizing lines of code, anchor on the physical invariant that governs every state transition.

## 2. Tracing the State Transition

%s

`+"```java"+`
// Invariant-first template for %s
// 1. Check the invariant against existing state
// 2. Record or advance the current boundary
`+"```"+`

## 3. The Trap That Catches Experienced Engineers

> **Watch Out:** Never mutate the state structure before testing whether the current element satisfies the lookup condition, or an element can falsely match itself.

## 4. Complexity & Takeaway

By locking in the **%s** invariant first, the implementation reduces to three deliberate operations: query, verify, and update.`,
		title,
		concept,
		title,
		pattern,
		difficulty,
		nonEmptyOrDefault(baseTx, "Walk through the input one element at a time and ask what single question eliminates the inner loop."),
		title,
		pattern,
	)

	youtubeDesc := fmt.Sprintf(`%s — Full %s Visual Walkthrough (%s)

In this episode of LinearBits Studio, we break down %s from concrete problem trace to optimal %s implementation.

00:00 Chapter 1: The Interview Trap & Concrete Trace
02:15 Chapter 2: Why the Naive Scan Collapses
05:30 Chapter 3: The Optimal %s Walkthrough
10:45 Chapter 4: Complexity & Interview Wrap-Up

Key Invariant: %s`, title, pattern, difficulty, title, pattern, pattern, concept)

	return YouTubeStudioAIGenerateResponse{
		Action:        action,
		Source:        "studio-engine",
		Provider:      "openai",
		Model:         model,
		Title:         title,
		Subtitle:      fmt.Sprintf("How the %s invariant turns brute-force guesswork into a deterministic proof.", pattern),
		Transcript:    polishedTranscript,
		ArticleBody:   articleBody,
		Summary:       fmt.Sprintf("Synthesized %s for %s (%s).", action, title, pattern),
		KeyConcept:    concept,
		YouTubeDesc:   youtubeDesc,
		ThumbnailIdea: fmt.Sprintf("High-contrast split frame: red crossed-out nested loop on left, glowing %s state trace in center, 3-word bold text: 'ONE PASS ONLY'.", pattern),
		Hooks:         hooks,
		Titles:        titles,
		Shorts:        shorts,
		Tags:          []string{strings.ToLower(strings.ReplaceAll(pattern, " ", "-")), strings.ToLower(difficulty), "coding-interview", "linearbits"},
		ReviewNotes: []string{
			"Opening hook establishes the failure mode within the first 15 seconds.",
			"Core invariant is stated explicitly before code mechanics.",
			"Stage cues ([ON CAMERA], [SCREEN DEMO], KEY IDEA, WATCH OUT) are balanced for teleprompter pacing.",
		},
		GeneratedAt: now,
	}
}

func nonEmptyOrDefault(val, fallback string) string {
	if strings.TrimSpace(val) != "" {
		return strings.TrimSpace(val)
	}
	return fallback
}
