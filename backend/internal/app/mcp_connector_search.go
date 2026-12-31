//go:build !no_learn

package app

import (
	"context"
	"encoding/json"
	"slices"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

type connectorSearchItem struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	URL   string `json:"url"`
}

type connectorFetchDocument struct {
	ID       string         `json:"id"`
	Title    string         `json:"title"`
	Text     string         `json:"text"`
	URL      string         `json:"url"`
	Metadata map[string]any `json:"metadata,omitempty"`
}

// connectorSearchAndFetchTools exposes OpenAI ChatGPT Connectors / Deep Research
// compatible read-only `search` and `fetch` tools over the member's Learn surface.
func (h platformMCP) connectorSearchAndFetchTools(ctx context.Context, p *jobcontract.Profile) []mcp.Tool {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	var tools []mcp.Tool
	idProfile := profileFromContract(p)

	var learnKinds []string
	for _, src := range []searchSource{
		{featureflags.Learn, []string{"course", "lesson", "problem"}},
		{featureflags.Articles, []string{"article"}},
		{featureflags.Plans, []string{"plan"}},
	} {
		if on(src.flag) {
			learnKinds = append(learnKinds, src.kinds...)
		}
	}

	if h.search != nil && on(featureflags.GlobalSearch) && len(learnKinds) > 0 {
		query := mcp.Text("Search query across LinearBits learning materials.", 200)
		query.MinLength = 2
		tools = append(tools, mcp.Tool{
			Scope:       learnRead,
			Name:        "search",
			Title:       "Search LinearBits documents",
			Description: "Search LinearBits courses, lessons, coding problems, articles, and personal study plans. Returns document IDs compatible with fetch.",
			InputSchema: mcp.Input(mcp.Fields{"query": query}, "query"),
			Annotations: mcp.ReadOnly(),
			Run: func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				q := mcpStringArg(args, "query")
				if q == "" {
					return nil, mcp.UserError("Provide a search query.")
				}
				rows, err := h.search.SearchKinds(ctx, p.ID, q, 10, learnKinds)
				if err != nil {
					return nil, err
				}
				results := make([]connectorSearchItem, 0, len(rows))
				for _, hit := range rows {
					if !slices.Contains(learnKinds, hit.Kind) {
						continue
					}
					docID := hit.Kind + ":" + hit.ID
					results = append(results, connectorSearchItem{
						ID:    docID,
						Title: hit.Title,
						URL:   h.absURL(hit.URL),
					})
					if len(results) == 10 {
						break
					}
				}
				return map[string]any{"results": results}, nil
			},
		})
	}

	if (h.content != nil && on(featureflags.Learn)) || (h.prep != nil && on(featureflags.Plans)) {
		tools = append(tools, mcp.Tool{
			Scope:       learnRead,
			Name:        "fetch",
			Title:       "Fetch a LinearBits document",
			Description: "Retrieve full public details for a document ID returned by search (e.g. course:..., lesson:..., problem:..., article:..., plan:...).",
			InputSchema: mcp.Input(mcp.Fields{
				"id": mcp.Text("Document identifier returned by search.", 240),
			}, "id"),
			Annotations: mcp.ReadOnly(),
			Run: func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rawID := mcpStringArg(args, "id")
				if rawID == "" {
					return nil, mcp.UserError("Provide a document ID.")
				}
				kind, target, hasPrefix := strings.Cut(rawID, ":")
				if hasPrefix {
					kind = strings.ToLower(strings.TrimSpace(kind))
					target = strings.TrimSpace(target)
				} else {
					target = rawID
				}
				if target == "" {
					return nil, mcp.UserError("Provide a valid document ID.")
				}

				fetchCourse := func(id string) (*connectorFetchDocument, error) {
					if h.content == nil || !on(featureflags.Learn) {
						return nil, nil
					}
					cid := itemalias.CanonicalCourse(id)
					courses, err := h.content.ContentCatalog(ctx)
					if err != nil {
						return nil, err
					}
					for _, c := range courses {
						if c.ID != cid || c.Archived {
							continue
						}
						payload, _ := json.MarshalIndent(map[string]any{
							"summary":      c.Summary,
							"group":        c.Group,
							"family":       c.Family,
							"problemCount": c.ProblemCount,
							"topics":       courseOverviewTopics(c.Topics),
						}, "", "  ")
						return &connectorFetchDocument{
							ID:    "course:" + c.ID,
							Title: c.Title,
							Text:  string(payload),
							URL:   h.absURL(content.CourseMapPath(c.ID)),
							Metadata: map[string]any{
								"kind":         "course",
								"courseId":     c.ID,
								"problemCount": c.ProblemCount,
							},
						}, nil
					}
					return nil, nil
				}

				fetchLesson := func(id, docKind string) (*connectorFetchDocument, error) {
					if h.content == nil || !on(featureflags.Learn) {
						return nil, nil
					}
					if docKind == "article" && !on(featureflags.Articles) {
						return nil, nil
					}
					itemID := itemalias.Canonical(id)
					item, err := h.content.PublicContentItemByID(ctx, itemID)
					if err != nil || item == nil || !item.Published || item.Archived {
						return nil, err
					}
					if item.Kind == "article" && !on(featureflags.Articles) {
						return nil, nil
					}
					if docKind == "problem" && item.ProblemID != nil && strings.TrimSpace(*item.ProblemID) != "" {
						return nil, nil
					}
					if !mcpSignedInProfile(idProfile) || (h.contentGate != nil && h.contentGate.ItemLockedForProfile(ctx, idProfile, item)) {
						return nil, mcp.UserError("This lesson requires an active plan upgrade.")
					}
					bodyText := strings.TrimSpace(string(content.PublicLessonBody(item)))
					if bodyText == "" || bodyText == "null" || bodyText == "{}" {
						bodyText = item.Summary
					}
					outKind := docKind
					if outKind == "" {
						outKind = "lesson"
					}
					return &connectorFetchDocument{
						ID:    outKind + ":" + item.ID,
						Title: item.Title,
						Text:  bodyText,
						URL:   h.absURL(content.StudioItemPath(item.ID)),
						Metadata: map[string]any{
							"kind":       item.Kind,
							"itemId":     item.ID,
							"objectives": item.LearningObjectives,
							"skills":     item.SkillIDs,
						},
					}, nil
				}

				fetchProblem := func(id string) (*connectorFetchDocument, error) {
					if h.content == nil || !on(featureflags.Learn) {
						return nil, nil
					}
					pid := itemalias.Canonical(id)
					if resolver, ok := h.content.(interface {
						ResolveProblemContentID(context.Context, string) (string, error)
					}); ok {
						if resolved, rErr := resolver.ResolveProblemContentID(ctx, pid); rErr == nil && strings.TrimSpace(resolved) != "" {
							pid = strings.TrimSpace(resolved)
						}
					}
					prob, err := h.content.ContentProblemByIDWithSecrets(ctx, pid, false)
					if err != nil {
						return nil, err
					}
					if prob == nil {
						// Global search labels non-lesson catalog items as problems, even when they have no problem row.
						return fetchLesson(id, "problem")
					}
					if prob.Archived {
						return nil, nil
					}
					if !mcpSignedInProfile(idProfile) || (h.contentGate != nil && h.contentGate.ProblemLockedForProfile(ctx, idProfile, pid)) {
						return nil, mcp.UserError("This problem requires an active plan upgrade.")
					}
					var textParts []string
					if prob.Summary != "" {
						textParts = append(textParts, prob.Summary)
					}
					if prob.Narrative != "" {
						textParts = append(textParts, prob.Narrative)
					}
					if prob.Gist != "" {
						textParts = append(textParts, prob.Gist)
					}
					return &connectorFetchDocument{
						ID:    "problem:" + prob.ID,
						Title: prob.Title,
						Text:  strings.Join(textParts, "\n\n"),
						URL:   h.absURL(content.StudioItemPath(itemalias.Canonical(id))),
						Metadata: map[string]any{
							"kind":            "problem",
							"problemId":       prob.ID,
							"difficulty":      prob.Difficulty,
							"pattern":         prob.Pattern,
							"tags":            prob.Tags,
							"timeComplexity":  prob.TimeComplexity,
							"spaceComplexity": prob.SpaceComplexity,
						},
					}, nil
				}

				fetchPlan := func(id string) (*connectorFetchDocument, error) {
					if h.prep == nil || !on(featureflags.Plans) {
						return nil, nil
					}
					plan, err := h.prep.GetPrepPlan(ctx, id, p.ID)
					if err != nil || plan == nil {
						return nil, err
					}
					payload, _ := json.MarshalIndent(plan, "", "  ")
					return &connectorFetchDocument{
						ID:    "plan:" + plan.ID,
						Title: plan.Title,
						Text:  string(payload),
						URL:   h.absURL("/learn/plans"),
						Metadata: map[string]any{
							"kind":   "plan",
							"planId": plan.ID,
						},
					}, nil
				}

				switch kind {
				case "course":
					doc, err := fetchCourse(target)
					if err != nil {
						return nil, err
					}
					if doc != nil {
						return doc, nil
					}
					return nil, mcp.UserError("Course not found.")
				case "lesson", "article":
					doc, err := fetchLesson(target, kind)
					if err != nil {
						return nil, err
					}
					if doc != nil {
						return doc, nil
					}
					return nil, mcp.UserError("Lesson or article not found.")
				case "problem":
					doc, err := fetchProblem(target)
					if err != nil {
						return nil, err
					}
					if doc != nil {
						return doc, nil
					}
					return nil, mcp.UserError("Problem not found.")
				case "plan":
					doc, err := fetchPlan(target)
					if err != nil {
						return nil, err
					}
					if doc != nil {
						return doc, nil
					}
					return nil, mcp.UserError("Study plan not found.")
				default:
					if hasPrefix {
						return nil, mcp.UserError("Unsupported document kind. Use an ID from search.")
					}
					for _, tryFn := range []func() (*connectorFetchDocument, error){
						func() (*connectorFetchDocument, error) { return fetchCourse(target) },
						func() (*connectorFetchDocument, error) { return fetchLesson(target, "lesson") },
						func() (*connectorFetchDocument, error) { return fetchProblem(target) },
						func() (*connectorFetchDocument, error) { return fetchPlan(target) },
					} {
						doc, err := tryFn()
						if err != nil {
							return nil, err
						}
						if doc != nil {
							return doc, nil
						}
					}
					return nil, mcp.UserError("Document not found.")
				}
			},
		})
	}

	return tools
}
