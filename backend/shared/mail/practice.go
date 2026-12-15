package mail

import (
	"fmt"
	"html"
	"html/template"
	"strings"
)

type PracticeProblem struct {
	Title          string
	Difficulty     string
	Summary        string
	InterviewFocus string
	URL            string
}

// Curated suggestions, not a claim about the recipient's progress or access.
func StarterPracticeProblems(base string) []PracticeProblem {
	origin, ok := safeOrigin(base)
	if !ok {
		return nil
	}
	return []PracticeProblem{
		{"Binary Search", "Easy", "Find a target in a sorted array by halving the search window.", "Explain the search invariant, boundary cases, and O(log n) time.", origin + WithCampaign("/learn/problems/binary-search", EmailDripCampaign)},
		{"Two Sum II - Input Array Is Sorted", "Medium", "Find a pair with the target sum using pointers at both ends of a sorted array.", "Explain why moving either pointer is safe and how O(n) time follows.", origin + WithCampaign("/learn/problems/two-sum-sorted", EmailDripCampaign)},
		{"Reverse Linked List", "Easy", "Reverse a list by changing each node's next pointer in one pass.", "Explain how you preserve the remaining list and handle empty or single-node inputs.", origin + WithCampaign("/learn/problems/reverse-linked-list", EmailDripCampaign)},
	}
}

func PracticeSuggestionsText(base string) string {
	problems := StarterPracticeProblems(base)
	if len(problems) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString("\n\nSuggested next problems\nChoose a topic to practice or revisit. Access depends on your plan.\n")
	for _, p := range problems {
		fmt.Fprintf(&b, "\n%s (%s)\n%s\nInterview focus: %s\nPractice problem: %s\n", p.Title, p.Difficulty, p.Summary, p.InterviewFocus, p.URL)
	}
	b.WriteString("\nYour interview checklist\n- Clarify the requirements before coding.\n- Explain your approach and its trade-offs.\n- Test edge cases and discuss complexity.\n\nCareer step\nConnect one skill you practiced to a target job description, then prepare a concrete example of how you used it.\n")
	return b.String()
}

func practiceTable(problems []PracticeProblem) template.HTML {
	if len(problems) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString(sectionLabel("Suggested next problems"))
	b.WriteString(`<p class="lb-p" style="color:` + colorMuted + `;font-size:14px;line-height:1.6">Choose a topic to practice or revisit. Access depends on your plan.</p><table width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 24px"><caption class="lb-f" style="text-align:left;font-size:13px;padding-bottom:10px">Practice plan · problem and interview focus</caption>`)
	for _, p := range problems {
		b.WriteString(`<tr><td class="lb-alt" style="padding:18px;border:1px solid ` + colorBorder + `;background-color:` + colorSurfaceAlt + `">`)
		b.WriteString(`<strong class="lb-h" style="font-size:16px;color:` + colorText + `">` + html.EscapeString(p.Title) + `</strong><p class="lb-a" style="color:` + colorBrand + `;font-size:12px;font-weight:700">` + html.EscapeString(p.Difficulty) + `</p>`)
		b.WriteString(`<p class="lb-p" style="` + pStyle + `">` + html.EscapeString(p.Summary) + `</p><p class="lb-p" style="font-size:14px;line-height:1.6;color:` + colorMuted + `"><strong>Interview focus:</strong> ` + html.EscapeString(p.InterviewFocus) + `</p>`)
		if safe := p.URL; isHTTPURL(safe) {
			b.WriteString(`<a class="lb-a" style="color:` + colorBrand + `;font-weight:700" href="` + html.EscapeString(safe) + `">Practice problem →</a>`)
		}
		b.WriteString(`</td></tr>`)
	}
	b.WriteString(`</table>`)
	return template.HTML(b.String())
}
