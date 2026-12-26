package learning

import (
	"net/url"
	"regexp"
	"strings"
)

func sanitizeCitations(in []LearningAICitation) []LearningAICitation {
	out := make([]LearningAICitation, 0, min(len(in), 8))
	for _, citation := range in {
		id := strings.TrimSpace(citation.ID)
		title := strings.TrimSpace(citation.Title)
		if id == "" || title == "" {
			continue
		}
		title = clipUTF8(title, 300)
		citationURL := strings.TrimSpace(citation.URL)
		if citationURL != "" {
			parsed, err := url.Parse(citationURL)
			if err != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") || parsed.Host == "" {
				citationURL = ""
			}
		}
		text := strings.TrimSpace(citation.Text)
		text = clipUTF8(text, 6000)
		out = append(out, LearningAICitation{
			ID: id, Title: title, URL: citationURL, Text: text,
			CompactText: clipUTF8(strings.TrimSpace(citation.CompactText), 2400),
		})
		if len(out) == 8 {
			break
		}
	}
	return out
}

func learningAIFallback(mode, reason string, _ []LearningAICitation) string {
	switch reason {
	case "not_opted_in":
		return "AI help is off. Use the lesson, tests, and scheduled review to continue."
	case "not_grounded":
		return "Grounded course context is unavailable. Review the current lesson before trying again."
	case "quota_exceeded":
		return "The AI help limit is reached for today. Deterministic hints and review remain available."
	case "solution_leakage":
		return "That response exposed too much of the solution, so it was withheld. Trace one small example and name the invariant before requesting the next hint."
	default:
		if mode == "socratic_hint" {
			return "Restate the invariant, trace one small example, and identify the next state change."
		}
		return "Use the lesson evidence and canonical tests to continue."
	}
}

var learningAISolutionPatterns = []*regexp.Regexp{
	regexp.MustCompile(`(?i)\b(?:complete|full)\s+solution\b`),
	regexp.MustCompile(`(?i)\bfinal\s+answer\b`),
	regexp.MustCompile(`(?i)\bhere(?:'s| is)\s+the\s+solution\b`),
	regexp.MustCompile(`(?i)\bcopy\s+(?:and|&)\s+paste\b`),
	regexp.MustCompile(`(?m)^\s*(?:async\s+def|def|func|function|class)\s+[A-Za-z_][A-Za-z0-9_]*\s*[\(\{:]`),
	regexp.MustCompile(`(?m)^\s*(?:export\s+)?(?:const|let|var)\s+[A-Za-z_$][A-Za-z0-9_$]*\s*(?::[^=\n]+)?=\s*(?:async\s*)?(?:\([^)\n]*\)|[A-Za-z_$][A-Za-z0-9_$]*)\s*(?::[^=\n]+)?=>\s*\{`),
	regexp.MustCompile(`(?m)^\s*(?:(?:public|private|protected|static|final|synchronized|abstract|native|virtual|override|inline|constexpr)\s+)*(?:[A-Za-z_][A-Za-z0-9_<>\[\],.?]*(?:\s*[*&])?\s+)+[A-Za-z_][A-Za-z0-9_]*\s*\([^;{}\n]*\)\s*(?:throws\s+[^{\n]+)?\{`),
}

// learningAISolutionCodePatterns are the code-shaped solution patterns, without
// the phrases ("full solution", "final answer") a review uses about the
// learner's own code.
var learningAISolutionCodePatterns = learningAISolutionPatterns[4:]

var learningAICodeLinePatterns = []*regexp.Regexp{
	regexp.MustCompile(`^(?:const|let|var)\s+[A-Za-z_$][A-Za-z0-9_$]*(?:\s*:\s*[^=]+)?\s*=`),
	regexp.MustCompile(`^[A-Za-z_$][A-Za-z0-9_$]*(?:\[[^\]]+\]|\.[A-Za-z_$][A-Za-z0-9_$]*)*\s*(?:=|\+=|-=|\*=|/=|\+\+|--)\s*`),
	regexp.MustCompile(`^(?:if|for|while|switch|catch)\s*\(.*\)\s*\{?\s*$`),
	regexp.MustCompile(`^(?:if|elif|for|while)\s+.+:\s*$`),
	regexp.MustCompile(`^(?:return|throw|yield)\b.*;?\s*$`),
	regexp.MustCompile(`^(?:else|try|finally)\s*(?:\{|:)?\s*$`),
	regexp.MustCompile(`^(?:(?:final|static)\s+)?[A-Za-z_][A-Za-z0-9_<>\[\],.?]*\s+[A-Za-z_][A-Za-z0-9_]*\s*=\s*.+;?\s*$`),
	regexp.MustCompile(`^[{}]+;?\s*$`),
	regexp.MustCompile(`^.+;\s*$`),
}

func learningAIHasDenseCode(text string) bool {
	nonEmpty := 0
	codeLines := 0
	structuralLines := 0
	for _, rawLine := range strings.Split(text, "\n") {
		line := strings.TrimSpace(rawLine)
		if line == "" {
			continue
		}
		nonEmpty++
		codeLike := false
		for _, pattern := range learningAICodeLinePatterns {
			if pattern.MatchString(line) {
				codeLike = true
				break
			}
		}
		if codeLike {
			codeLines++
		}
		if strings.ContainsAny(line, "{}") ||
			strings.HasSuffix(line, ";") ||
			strings.HasSuffix(line, ":") ||
			learningAICodeLinePatterns[1].MatchString(line) {
			structuralLines++
		}
	}
	return nonEmpty >= 4 &&
		codeLines >= 3 &&
		structuralLines >= 2 &&
		codeLines*5 >= nonEmpty*3
}

var explicitCodeRequestPattern = regexp.MustCompile(`(?i)\b(?:show|give|write|provide|reveal|share|output|print|send|walk\s+me\s+through)\b.{0,40}\b(?:code|solution|implementation|answer|snippet|patch|fix)\b|\b(?:full\s+solution|complete\s+solution|final\s+answer|working\s+code|reference\s+solution)\b`)

// promptExplicitlyRequestsCode reports whether a learner explicitly asked for
// code or a full solution in their message (honoring explicit chat requests).
func promptExplicitlyRequestsCode(prompt string) bool {
	return explicitCodeRequestPattern.MatchString(strings.TrimSpace(prompt))
}

func learningAILeaksSolution(req LearningAIRequest, text string) bool {
	if teacherLearningAIModes[req.Mode] || req.AllowCodeAndSolutions || promptExplicitlyRequestsCode(req.Prompt) {
		return false
	}
	if strings.Contains(text, "```") {
		return true
	}
	patterns := learningAISolutionPatterns
	if req.Mode == learningAISolutionReviewMode {
		// A review talks about the learner's own solution ("your full solution
		// runs in O(n)"); only code-shaped lines can leak one.
		patterns = learningAISolutionCodePatterns
	}
	for _, pattern := range patterns {
		if pattern.MatchString(text) {
			return true
		}
	}
	if learningAIHasDenseCode(text) {
		return true
	}
	if req.Mode == "socratic_hint" {
		return len(text) > 1500
	}
	return len(text) > 4000
}
