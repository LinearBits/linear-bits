package app

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

func matchingCourseIDs(
	ctx context.Context,
	src interface {
		ContentCatalog(context.Context) ([]content.ContentCourse, error)
	},
	val string,
) []string {
	if src == nil {
		return []string{}
	}
	courses, err := src.ContentCatalog(ctx)
	if err != nil {
		return []string{}
	}
	prefix := strings.ToLower(strings.TrimSpace(val))
	ids := make([]string, 0, len(courses))
	for _, c := range courses {
		if !c.Archived && (prefix == "" || strings.Contains(strings.ToLower(c.ID), prefix)) {
			ids = append(ids, c.ID)
		}
	}
	return ids
}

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
				if !mcpSignedInProfile(p) {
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
					if !mcpSignedInProfile(p) {
						return nil, mcp.UserError("Sign in required.")
					}
					rows, err := h.credentials.List(rCtx, p.ID)
					if err != nil {
						return nil, err
					}
					items := []earnedCredential{}
					for _, c := range rows {
						if c.Status != credential.StatusIssued || c.RevokedAt != nil || c.ProfileID != p.ID {
							continue
						}
						items = append(items, earnedCredential{c.SubjectKind, c.SubjectID, c.IssuedAt, c.VerifyPath})
					}
					raw, _ := json.MarshalIndent(map[string]any{"credentials": items}, "", "  ")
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
				if !mcpSignedInProfile(p) {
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
				if !mcpSignedInProfile(p) {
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

	if h.erp != nil && h.erp.Available(ctx) && (p == nil || (!p.IsAnonymous && p.EmailVerifiedAt != nil && strings.TrimSpace(p.Email) != "")) {
		out = append(out, mcp.Resource{
			URI:         "linearbits://erp/workspaces",
			Name:        "erp_workspaces",
			Title:       "ERP workspaces",
			Description: "ERP workspaces accessible to your verified account.",
			MIMEType:    "application/json",
			Scope:       erpRead,
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if !mcpSignedInProfile(p) {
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
						raw, _ := json.MarshalIndent(map[string]any{
							"id": c.ID, "title": c.Title, "summary": c.Summary, "group": c.Group,
							"family": c.Family, "problemCount": c.ProblemCount, "topics": courseOverviewTopics(c.Topics),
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
				return matchingCourseIDs(rCtx, h.content, val), nil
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
				if !mcpSignedInProfile(p) {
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
			Complete: func(rCtx context.Context, argName, val string) ([]string, error) {
				if argName != "id" || !mcpSignedInProfile(p) {
					return []string{}, nil
				}
				plans, err := h.prep.ListPrepPlans(rCtx, p.ID)
				if err != nil {
					//nolint:nilerr // autocomplete degrades to empty list on error
					return []string{}, nil
				}
				prefix := strings.ToLower(strings.TrimSpace(val))
				ids := make([]string, 0, len(plans))
				for _, pl := range plans {
					if prefix == "" || strings.Contains(strings.ToLower(pl.ID), prefix) {
						ids = append(ids, pl.ID)
					}
				}
				return ids, nil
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
				if !mcpSignedInProfile(p) {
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
				raw, _ := json.MarshalIndent(map[string]any{
					"id": c.ID, "title": c.Title, "doc": c.Doc, "updatedAt": c.UpdatedAt,
				}, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
			Complete: func(rCtx context.Context, argName, val string) ([]string, error) {
				if argName != "id" || !mcpSignedInProfile(p) {
					return []string{}, nil
				}
				rows, err := h.canvas.ListCanvases(rCtx, p.ID, nil)
				if err != nil {
					//nolint:nilerr // autocomplete degrades to empty list on error
					return []string{}, nil
				}
				prefix := strings.ToLower(strings.TrimSpace(val))
				ids := make([]string, 0, len(rows))
				for _, row := range rows {
					id, _ := row["id"].(string)
					if id != "" && (prefix == "" || strings.Contains(strings.ToLower(id), prefix)) {
						ids = append(ids, id)
					}
				}
				return ids, nil
			},
		})
	}
	return out
}
