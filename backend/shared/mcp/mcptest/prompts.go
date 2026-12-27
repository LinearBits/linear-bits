// Package mcptest holds the checks every MCP prompt must pass, for the host
// and for each product that contributes prompts.
package mcptest

import (
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/mcp"
)

var (
	promptName = regexp.MustCompile(`^[a-z][a-z0-9_]{2,40}$`)
	// Prompt texts keep snake_case for tool names, so any such word must be one.
	toolName = regexp.MustCompile(`\b[a-z]+(?:_[a-z]+)+\b`)
	sentence = regexp.MustCompile(`[.?!:]\s+`)
)

// CheckPrompts renders every prompt without and with its optional arguments
// and holds the text to the tools it is served with.
func CheckPrompts(t *testing.T, tools []mcp.Tool, prompts []mcp.Prompt) {
	t.Helper()
	known := map[string]bool{}
	for _, tool := range tools {
		known[tool.Name] = true
	}
	seen := map[string]bool{}
	for _, pr := range prompts {
		if !promptName.MatchString(pr.Name) || seen[pr.Name] || pr.Title == "" || pr.Description == "" {
			t.Errorf("prompt %q needs a unique, valid name, a title and a description", pr.Name)
		}
		seen[pr.Name] = true
		if len(pr.Requires) == 0 {
			t.Errorf("%s requires no tool", pr.Name)
		}
		for _, name := range pr.Requires {
			if !known[name] {
				t.Errorf("%s requires unknown tool %s", pr.Name, name)
			}
		}

		required, all := map[string]string{}, map[string]string{}
		for _, a := range pr.Arguments {
			all[a.Name] = "sample " + a.Name
			if a.Required {
				required[a.Name] = all[a.Name]
			}
		}
		for _, args := range []map[string]string{required, all} {
			text, err := pr.Render(t.Context(), args)
			if err != nil {
				t.Errorf("%s: %v", pr.Name, err)
				continue
			}
			checkText(t, pr, text, args, known)
		}
	}
}

func checkText(t *testing.T, pr mcp.Prompt, text string, args map[string]string, known map[string]bool) {
	t.Helper()
	for _, bad := range []string{"{{", "}}", "  ", "\n\n", " .", `""`, "\u2014"} {
		if strings.Contains(text, bad) {
			t.Errorf("%s contains %q:\n%s", pr.Name, bad, text)
		}
	}
	for _, rule := range []string{"Do not invent facts.", "Ask me before you create, change or send anything."} {
		if !strings.Contains(text, rule) {
			t.Errorf("%s does not say %q", pr.Name, rule)
		}
	}
	for name, value := range args {
		if !strings.Contains(text, `"`+value+`"`) {
			t.Errorf("%s does not quote %s:\n%s", pr.Name, name, text)
		}
	}
	for _, part := range sentence.Split(text, -1) {
		for _, name := range toolName.FindAllString(part, -1) {
			switch {
			case !known[name]:
				t.Errorf("%s names unknown tool %s", pr.Name, name)
			case !slices.Contains(pr.Requires, name) && !strings.Contains(part, "available"):
				t.Errorf("%s relies on %s without requiring it: %s", pr.Name, name, part)
			}
		}
	}
}
