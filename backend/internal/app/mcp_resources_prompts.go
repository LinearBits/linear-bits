package app

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

func (h platformMCP) resources(ctx context.Context, p *identitykit.Profile) []mcp.Resource {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	var out []mcp.Resource

	if h.learning != nil && on(featureflags.Learn) {
		out = append(out, mcp.Resource{
			URI:         "linearbits://learn/progress",
			Name:        "learning_progress",
			Title:       "Course enrollments & progress",
			Description: "Current course enrollments and completion percentages.",
			MIMEType:    "application/json",
			Scope:       learnRead,
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if p == nil {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.learning.ListEnrollments(rCtx, p.ID, 25)
				if err != nil {
					return nil, err
				}
				raw, _ := json.MarshalIndent(map[string]any{"courses": rows}, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
		})
		if h.credentials != nil && on(featureflags.Credentials) {
			out = append(out, mcp.Resource{
				URI:         "linearbits://learn/credentials",
				Name:        "earned_credentials",
				Title:       "Earned credentials",
				Description: "Issued, unrevoked LinearBits credentials.",
				MIMEType:    "application/json",
				Scope:       learnRead,
				Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
					if p == nil {
						return nil, mcp.UserError("Sign in required.")
					}
					rows, err := h.credentials.List(rCtx, p.ID)
					if err != nil {
						return nil, err
					}
					raw, _ := json.MarshalIndent(map[string]any{"credentials": rows}, "", "  ")
					return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
				},
			})
		}
	}

	if h.prep != nil && on(featureflags.Plans) {
		out = append(out, mcp.Resource{
			URI:         "linearbits://learn/plans",
			Name:        "study_plans",
			Title:       "Study plans",
			Description: "Personal study plans and completion counts.",
			MIMEType:    "application/json",
			Scope:       learnRead,
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if p == nil {
					return nil, mcp.UserError("Sign in required.")
				}
				plans, err := h.prep.ListPrepPlans(rCtx, p.ID)
				if err != nil {
					return nil, err
				}
				raw, _ := json.MarshalIndent(map[string]any{"plans": plans}, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
		})
	}

	if h.canvas != nil && on(featureflags.StudyCanvas) {
		out = append(out, mcp.Resource{
			URI:         "linearbits://workspace/canvases",
			Name:        "study_canvases",
			Title:       "Study canvases",
			Description: "Saved study canvases in your workspace.",
			MIMEType:    "application/json",
			Scope:       workspaceRead,
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if p == nil {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.canvas.ListCanvases(rCtx, p.ID, nil)
				if err != nil {
					return nil, err
				}
				raw, _ := json.MarshalIndent(map[string]any{"canvases": rows}, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
		})
	}

	if h.erp != nil && h.erp.Available(ctx) && (p == nil || p.EmailVerifiedAt != nil && strings.TrimSpace(p.Email) != "") {
		out = append(out, mcp.Resource{
			URI:         "linearbits://erp/workspaces",
			Name:        "erp_workspaces",
			Title:       "ERP workspaces",
			Description: "ERP workspaces accessible to your verified account.",
			MIMEType:    "application/json",
			Scope:       erpRead,
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if p == nil {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.erp.MemberWorkspaces(rCtx, p.ID, p.Email)
				if err != nil {
					return nil, err
				}
				raw, _ := json.MarshalIndent(map[string]any{"workspaces": rows}, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
		})
	}
	return out
}

func (h platformMCP) resourceTemplates(ctx context.Context, p *identitykit.Profile) []mcp.ResourceTemplate {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	var out []mcp.ResourceTemplate

	if h.content != nil && on(featureflags.Learn) {
		out = append(out, mcp.ResourceTemplate{
			URITemplate: "linearbits://learn/course/{id}",
			Name:        "course_overview",
			Title:       "Course syllabus",
			Description: "Topics and items for a LinearBits course.",
			MIMEType:    "application/json",
			Scope:       learnRead,
			Match:       func(uri string) bool { return strings.HasPrefix(uri, "linearbits://learn/course/") },
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				cid := itemalias.CanonicalCourse(strings.TrimPrefix(uri, "linearbits://learn/course/"))
				courses, err := h.content.ContentCatalog(rCtx)
				if err != nil {
					return nil, err
				}
				for _, c := range courses {
					if c.ID == cid && !c.Archived {
						topics := make([]map[string]any, 0, len(c.Topics))
						for _, t := range c.Topics {
							items := make([]map[string]any, 0, len(t.Items))
							for _, it := range t.Items {
								if it.Archived || !it.Published {
									continue
								}
								items = append(items, map[string]any{
									"id": it.ID, "title": it.Title, "kind": it.Kind, "difficulty": it.Difficulty,
								})
							}
							topics = append(topics, map[string]any{"id": t.ID, "title": t.Title, "items": items})
						}
						raw, _ := json.MarshalIndent(map[string]any{
							"id": c.ID, "title": c.Title, "summary": c.Summary, "group": c.Group,
							"family": c.Family, "problemCount": c.ProblemCount, "topics": topics,
						}, "", "  ")
						return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
					}
				}
				return nil, mcp.UserError("Course not found.")
			},
			Complete: func(rCtx context.Context, argName, val string) ([]string, error) {
				if argName != "id" {
					return []string{}, nil
				}
				courses, err := h.content.ContentCatalog(rCtx)
				if err != nil {
					return []string{}, nil
				}
				prefix := strings.ToLower(strings.TrimSpace(val))
				var ids []string
				for _, c := range courses {
					if !c.Archived && (prefix == "" || strings.Contains(strings.ToLower(c.ID), prefix)) {
						ids = append(ids, c.ID)
					}
				}
				return ids, nil
			},
		})
	}

	if h.prep != nil && on(featureflags.Plans) {
		out = append(out, mcp.ResourceTemplate{
			URITemplate: "linearbits://learn/plan/{id}",
			Name:        "study_plan",
			Title:       "Study plan details",
			Description: "Items and progress for a personal study plan.",
			MIMEType:    "application/json",
			Scope:       learnRead,
			Match:       func(uri string) bool { return strings.HasPrefix(uri, "linearbits://learn/plan/") },
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if p == nil {
					return nil, mcp.UserError("Sign in required.")
				}
				id := strings.TrimPrefix(uri, "linearbits://learn/plan/")
				plan, err := h.prep.GetPrepPlan(rCtx, id, p.ID)
				if err != nil {
					return nil, err
				}
				if plan == nil {
					return nil, mcp.UserError("Study plan not found.")
				}
				raw, _ := json.MarshalIndent(plan, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
		})
	}

	if h.canvas != nil && on(featureflags.StudyCanvas) {
		out = append(out, mcp.ResourceTemplate{
			URITemplate: "linearbits://workspace/canvas/{id}",
			Name:        "study_canvas",
			Title:       "Study canvas document",
			Description: "Title and document JSON of an owned study canvas.",
			MIMEType:    "application/json",
			Scope:       workspaceRead,
			Match:       func(uri string) bool { return strings.HasPrefix(uri, "linearbits://workspace/canvas/") },
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if p == nil {
					return nil, mcp.UserError("Sign in required.")
				}
				id := strings.TrimPrefix(uri, "linearbits://workspace/canvas/")
				c, err := h.canvas.GetCanvas(rCtx, id)
				if err != nil {
					return nil, err
				}
				if c == nil || c.OwnerProfileID == nil || *c.OwnerProfileID != p.ID {
					return nil, mcp.UserError("Canvas not found.")
				}
				raw, _ := json.MarshalIndent(c, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
		})
	}
	return out
}

func (h platformMCP) prompts(_ context.Context, _ *identitykit.Profile) []mcp.Prompt {
	return []mcp.Prompt{
		{
			Name:        "continue_learning",
			Title:       "Choose the next lesson",
			Description: "Find a short study session that builds on recent coursework.",
			Requires:    []string{"get_learning_progress", "search_learning"},
			Arguments: []mcp.PromptArgument{
				{Name: "courseId", Description: "Optional course ID to focus on.", Required: false},
			},
			Render: func(_ context.Context, args map[string]string) (string, error) {
				if cid := strings.TrimSpace(args["courseId"]); cid != "" {
					return "Use get_course_evidence for courseId \"" + cid + "\" and search_learning to find the best next lesson or problem. Give me one 25-minute study session with a link and a self-check question.", nil
				}
				return "Review my course progress and find a relevant lesson or problem. Give me one 25-minute study session with a link and a self-check question. Ask about my goals if there is no history.", nil
			},
			Complete: func(rCtx context.Context, argName, val string) ([]string, error) {
				if argName != "courseId" || h.content == nil {
					return []string{}, nil
				}
				courses, err := h.content.ContentCatalog(rCtx)
				if err != nil {
					return []string{}, nil
				}
				prefix := strings.ToLower(strings.TrimSpace(val))
				var out []string
				for _, c := range courses {
					if !c.Archived && (prefix == "" || strings.Contains(strings.ToLower(c.ID), prefix)) {
						out = append(out, c.ID)
					}
				}
				return out, nil
			},
		},
		{
			Name:        "debug_problem",
			Title:       "Debug my approach on a problem",
			Description: "Walk through invariants and edge cases for a LinearBits problem without giving away the full code.",
			Requires:    []string{"get_problem"},
			Arguments: []mcp.PromptArgument{
				{Name: "problemId", Description: "Problem ID to inspect.", Required: true},
				{Name: "symptom", Description: "Optional bug or failing case description.", Required: false},
			},
			Render: func(_ context.Context, args map[string]string) (string, error) {
				sym := strings.TrimSpace(args["symptom"])
				extra := ""
				if sym != "" {
					extra = " Focus on this symptom: " + sym + "."
				}
				return "Call get_problem for \"" + args["problemId"] + "\"." + extra + " Help me isolate the failing invariant and test two edge cases without writing a complete solution.", nil
			},
		},
		{
			Name:        "build_study_plan",
			Title:       "Build a focused study plan",
			Description: "Analyze skill mastery and catalog items to propose a structured study plan.",
			Requires:    []string{"get_learning_progress", "search_learning"},
			Arguments: []mcp.PromptArgument{
				{Name: "goal", Description: "Target topic, interview goal, or role.", Required: true},
				{Name: "days", Description: "Number of days (default 7).", Required: false},
			},
			Render: func(_ context.Context, args map[string]string) (string, error) {
				days := strings.TrimSpace(args["days"])
				if days == "" {
					days = "7"
				}
				return "Review my learning progress (and get_skill_mastery if available), then search_learning for \"" + args["goal"] + "\". Propose a " + days + "-day study plan with specific items and ask if I want to save it via create_study_plan.", nil
			},
		},
	}
}
