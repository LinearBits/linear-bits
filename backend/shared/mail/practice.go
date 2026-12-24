package mail

import (
	"fmt"
	"html"
	"html/template"
	"strings"
)

// PracticeProblem is one curated interview-practice recommendation card.
type PracticeProblem struct {
	Title          string
	Difficulty     string
	Complexity     string
	Summary        string
	InterviewFocus string
	URL            string
}

// StarterPracticeProblems returns the canonical starter trio aligned with
// backend/db/seeds/content_seed.sql. These are suggestions to practice or
// revisit, never a claim about the recipient's progress or plan access.
func StarterPracticeProblems(base string) []PracticeProblem {
	origin, ok := safeOrigin(base)
	if !ok {
		return nil
	}
	return []PracticeProblem{
		{
			Title:          "Binary Search",
			Difficulty:     "Easy",
			Complexity:     "O(log n)",
			Summary:        "Find a target in a sorted array by halving the search window.",
			InterviewFocus: "Explain the search invariant, boundary cases, and O(log n) time.",
			URL:            origin + WithCampaign("/learn/memory/rooms#p/binary-search", EmailDripCampaign),
		},
		{
			Title:          "Two Sum II - Input Array Is Sorted",
			Difficulty:     "Medium",
			Complexity:     "O(n) · O(1)",
			Summary:        "Find a pair with the target sum using pointers at both ends of a sorted array.",
			InterviewFocus: "Explain why moving either pointer is safe and how O(n) time follows.",
			URL:            origin + WithCampaign("/learn/memory/rooms#p/two-sum-sorted", EmailDripCampaign),
		},
		{
			Title:          "Reverse Linked List",
			Difficulty:     "Easy",
			Complexity:     "O(n) · O(1)",
			Summary:        "Reverse a list by changing each node's next pointer in one pass.",
			InterviewFocus: "Explain how you preserve the remaining list and handle empty or single-node inputs.",
			URL:            origin + WithCampaign("/learn/memory/rooms#p/reverse-linked-list", EmailDripCampaign),
		},
	}
}

// WindowAndGreedyPracticeProblems returns a fresh intermediate set (sliding
// window, intervals, prefix trees) aligned with content_seed.sql.
func WindowAndGreedyPracticeProblems(base string) []PracticeProblem {
	origin, ok := safeOrigin(base)
	if !ok {
		return nil
	}
	return []PracticeProblem{
		{
			Title:          "Longest Substring Without Repeating Characters",
			Difficulty:     "Medium",
			Complexity:     "O(n)",
			Summary:        "Grow a sliding window across unique characters and jump the left edge past repeats.",
			InterviewFocus: "Explain why the left pointer never moves backward and how linear time holds.",
			URL:            origin + WithCampaign("/learn/studio?item=longest-substring&focus=problem", EmailDripCampaign),
		},
		{
			Title:          "Interval Scheduling (Activity Selection)",
			Difficulty:     "Medium",
			Complexity:     "O(n log n)",
			Summary:        "Sort intervals by finish time and greedily keep every non-overlapping slot.",
			InterviewFocus: "Prove the greedy stays-ahead choice and contrast sorting by start vs finish time.",
			URL:            origin + WithCampaign("/learn/memory/rooms#p/interval-scheduling", EmailDripCampaign),
		},
		{
			Title:          "Implement Trie (Prefix Tree)",
			Difficulty:     "Medium",
			Complexity:     "O(L)",
			Summary:        "Build a prefix tree for fast whole-word and prefix lookup character by character.",
			InterviewFocus: "Compare memory trade-offs between hash-map children and fixed-size arrays.",
			URL:            origin + WithCampaign("/learn/memory/rooms#p/trie-methods-core", EmailDripCampaign),
		},
	}
}

// TreeAndBacktrackingPracticeProblems returns a curated tree/heap/backtracking
// trio aligned with content_seed.sql.
func TreeAndBacktrackingPracticeProblems(base string) []PracticeProblem {
	origin, ok := safeOrigin(base)
	if !ok {
		return nil
	}
	return []PracticeProblem{
		{
			Title:          "Tree Traversals",
			Difficulty:     "Easy",
			Complexity:     "O(n)",
			Summary:        "Build preorder, inorder, postorder, and level-order visit sequences step by step.",
			InterviewFocus: "Explain when BFS beats DFS and how stack depth scales on skewed trees.",
			URL:            origin + WithCampaign("/learn/memory/rooms#p/tree-traversals", EmailDripCampaign),
		},
		{
			Title:          "Heap Operations",
			Difficulty:     "Medium",
			Complexity:     "O(log n)",
			Summary:        "Trace binary min-heap insert (sift-up) and extract-min (sift-down) on an array tree.",
			InterviewFocus: "Walk through index arithmetic and why building a heap bottom-up is O(n).",
			URL:            origin + WithCampaign("/learn/memory/rooms#p/heap-operations", EmailDripCampaign),
		},
		{
			Title:          "N-Queens",
			Difficulty:     "Hard",
			Complexity:     "O(n!)",
			Summary:        "Place queens row by row, pruning invalid diagonals and backtracking on dead ends.",
			InterviewFocus: "Show how diagonal index sets cut conflict checks from O(n) to O(1).",
			URL:            origin + WithCampaign("/learn/studio?item=n-queens&focus=problem", EmailDripCampaign),
		},
	}
}

// CycleAndSortPracticeProblems returns a fast warm-up & sorting trio aligned
// with content_seed.sql.
func CycleAndSortPracticeProblems(base string) []PracticeProblem {
	origin, ok := safeOrigin(base)
	if !ok {
		return nil
	}
	return []PracticeProblem{
		{
			Title:          "Linked List Cycle",
			Difficulty:     "Easy",
			Complexity:     "O(n) · O(1)",
			Summary:        "Detect loops with Floyd's slow and fast pointers using constant extra memory.",
			InterviewFocus: "Explain why the fast pointer cannot skip past the slow pointer inside a cycle.",
			URL:            origin + WithCampaign("/learn/studio?item=linked-list-cycle&focus=problem", EmailDripCampaign),
		},
		{
			Title:          "Merge Sort",
			Difficulty:     "Medium",
			Complexity:     "O(n log n)",
			Summary:        "Split runs and merge sorted halves stably while watching comparisons frame by frame.",
			InterviewFocus: "Explain why Merge Sort guarantees O(n log n) worst-case time and stability.",
			URL:            origin + WithCampaign("/learn/studio?item=merge-sort&focus=problem", EmailDripCampaign),
		},
		{
			Title:          "Quick Sort",
			Difficulty:     "Medium",
			Complexity:     "O(n log n) avg",
			Summary:        "Partition around a pivot in place and recurse on each side of the boundary.",
			InterviewFocus: "Discuss pivot choice, worst-case inputs, and in-place vs auxiliary memory.",
			URL:            origin + WithCampaign("/learn/studio?item=quick-sort&focus=problem", EmailDripCampaign),
		},
	}
}

// PracticeSuggestionsText formats starter suggestions cleanly for plain-text
// wrapped emails such as review reminders and weekly snapshots.
func PracticeSuggestionsText(base string) string {
	problems := StarterPracticeProblems(base)
	if len(problems) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString("\n\nSuggested next problems\nChoose a topic to practice or revisit. Access depends on your plan.\n")
	for _, p := range problems {
		var meta strings.Builder
		meta.WriteString(p.Difficulty)
		if p.Complexity != "" {
			meta.WriteString(" · ")
			meta.WriteString(p.Complexity)
		}
		fmt.Fprintf(&b, "\n**%s** (%s)\n%s\nInterview focus: %s\nPractice problem: %s\n", p.Title, meta.String(), p.Summary, p.InterviewFocus, p.URL)
	}
	b.WriteString("\nYour interview checklist\n- Clarify the requirements before coding.\n- Explain your approach and its trade-offs.\n- Test edge cases and discuss complexity.\n\nCareer step\nConnect one skill you practiced to a target job description, then prepare a concrete example of how you used it.\n")
	return b.String()
}

// practiceTable renders curated problem recommendations as spaced, rounded
// cards with difficulty badges, complexity chips, and clear action links.
func practiceTable(problems []PracticeProblem) template.HTML {
	if len(problems) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString(sectionLabel("Suggested next problems"))
	b.WriteString(`<p class="lb-f" style="margin:0 0 14px;color:` + colorFaint + `;font-size:13px;line-height:1.55">Pick one to practice or revisit with visual replay. Access depends on your plan.</p>`)
	for _, p := range problems {
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 12px"><tr>`)
		b.WriteString(`<td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;padding:18px 20px">`)
		// Badges row: difficulty + optional complexity pill
		if strings.TrimSpace(p.Difficulty) != "" || strings.TrimSpace(p.Complexity) != "" {
			b.WriteString(`<p style="margin:0 0 8px;line-height:1.4">`)
			if d := strings.TrimSpace(p.Difficulty); d != "" {
				b.WriteString(pill(html.EscapeString(d), difficultyTone(d)))
			}
			if c := strings.TrimSpace(p.Complexity); c != "" {
				if strings.TrimSpace(p.Difficulty) != "" {
					b.WriteString(`&nbsp;&nbsp;`)
				}
				b.WriteString(`<span class="lb-chip lb-a" style="display:inline-block;background-color:` + colorChipBg + `;border:1px solid ` + colorChipLine + `;border-radius:999px;padding:4px 10px;color:` + colorBrand + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;line-height:1.3">` + html.EscapeString(c) + `</span>`)
			}
			b.WriteString(`</p>`)
		}
		b.WriteString(`<p class="lb-h" style="margin:0 0 6px;color:` + colorText + `;font-size:17px;font-weight:800;letter-spacing:-0.015em;line-height:1.3">` + html.EscapeString(p.Title) + `</p>`)
		if s := strings.TrimSpace(p.Summary); s != "" {
			b.WriteString(`<p class="lb-p" style="margin:0 0 10px;color:` + colorMuted + `;font-size:14px;line-height:1.6">` + html.EscapeString(s) + `</p>`)
		}
		if focus := strings.TrimSpace(p.InterviewFocus); focus != "" {
			b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 12px"><tr><td class="lb-card" bgcolor="` + colorSurface + `" style="background-color:` + colorSurface + `;border:1px solid ` + colorBorder + `;border-left:3px solid ` + colorTeal + `;border-radius:10px;padding:10px 12px"><p class="lb-p" style="margin:0;color:` + colorMuted + `;font-size:13px;line-height:1.5"><strong class="lb-h" style="color:` + colorText + `;font-weight:700">Interview focus:</strong> ` + html.EscapeString(focus) + `</p></td></tr></table>`)
		}
		if safe := strings.TrimSpace(p.URL); isHTTPURL(safe) {
			b.WriteString(`<p style="margin:0"><a class="lb-a" href="` + html.EscapeString(safe) + `" target="_blank" rel="noopener" style="color:` + colorBrand + `;font-size:14px;font-weight:800;text-decoration:none">Practice problem &rarr;</a></p>`)
		}
		b.WriteString(`</td></tr></table>`)
	}
	return template.HTML(b.String())
}
