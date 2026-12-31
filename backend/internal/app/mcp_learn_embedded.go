//go:build !no_learn

package app

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/app/internalapi"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

type mcpContentGate interface {
	ItemLockedForProfile(ctx context.Context, p *identitykit.Profile, item *content.ContentItem) bool
	ProblemLockedForProfile(ctx context.Context, p *identitykit.Profile, problemID string) bool
	GateProblemForProfile(ctx context.Context, p *identitykit.Profile, prob *content.ContentProblem) *content.ContentProblem
}

type mcpLearnFields struct {
	learning interface {
		ListEnrollments(context.Context, string, int) ([]learning.EnrollmentDTO, error)
		CourseEvidence(context.Context, string, string) (learning.CourseEvidence, error)
	}
	learningExtra interface {
		SkillMastery(context.Context, string, int) ([]learning.SkillMasteryStat, error)
		ApplyBookmarkDelta(context.Context, string, []string, []string) ([]string, error)
	}
	content interface {
		ContentCatalog(context.Context) ([]content.ContentCourse, error)
		PublicContentItemByID(context.Context, string) (*content.ContentItem, error)
		ContentProblemByIDWithSecrets(context.Context, string, bool) (*content.ContentProblem, error)
	}
	contentGate mcpContentGate
	prep        interface {
		ListPrepPlans(context.Context, string) ([]prep.PrepPlanSummary, error)
		GetPrepPlan(context.Context, string, string) (*prep.PrepPlan, error)
		CreatePrepPlan(context.Context, string, string, string, *string, json.RawMessage, []string) (*prep.PrepPlan, error)
	}
	credentials interface {
		List(context.Context, string) ([]credential.Credential, error)
	}
}

type cachedMCPContent struct {
	*content.Repository
	cache *content.Handler
}

func (c cachedMCPContent) ContentCatalog(ctx context.Context) ([]content.ContentCourse, error) {
	return c.cache.CachedPublicCatalog(ctx)
}

func newMCPLearnFields(db *database.DB, learn *serviceLearnFields, _ *internalapi.Federation) mcpLearnFields {
	if learn == nil {
		return mcpLearnFields{}
	}
	var mcpContent interface {
		ContentCatalog(context.Context) ([]content.ContentCourse, error)
		PublicContentItemByID(context.Context, string) (*content.ContentItem, error)
		ContentProblemByIDWithSecrets(context.Context, string, bool) (*content.ContentProblem, error)
	} = learn.contentRepo
	if learn.content != nil && learn.contentRepo != nil {
	mcpContent = cachedMCPContent{Repository: learn.contentRepo, cache: learn.content}
	}
	return mcpLearnFields{
		learning:      learn.learningRepo,
		learningExtra: learn.learningRepo,
		content:       mcpContent,
		contentGate:   learn.content,
		prep:          prep.NewRepository(db),
		credentials:   learn.credRepo,
	}
}

type courseChecklist struct {
	CourseID  string                        `json:"courseId"`
	Complete  bool                          `json:"complete"`
	Required  int                           `json:"required"`
	Completed int                           `json:"completed"`
	Next      []learning.CourseEvidenceItem `json:"next"`
}

type earnedCredential struct {
	Kind       string    `json:"kind"`
	SubjectID  string    `json:"subjectId"`
	IssuedAt   time.Time `json:"issuedAt"`
	VerifyPath string    `json:"verifyPath"`
}

func (h platformMCP) learnTools(ctx context.Context, p *jobcontract.Profile) []mcp.Tool {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	var tools []mcp.Tool
	add := func(scope, name, title, description string, input mcp.Schema, run func(context.Context, map[string]any) (any, error)) {
		tools = append(tools, mcp.Tool{Scope: scope, Name: name, Title: title, Description: description,
			InputSchema: input, Annotations: mcp.ReadOnly(), Run: run})
	}
	limit := mcp.Integer(1, 25)
	query := mcp.Text("Search terms.", 200)
	query.MinLength = 2
	page := mcp.Input(mcp.Fields{"limit": limit})
	if h.learning != nil && on(featureflags.Learn) {
		add(learnRead, "get_learning_progress", "Review course progress",
			"List recent course enrollments, recorded progress from 0 to 1 and last items. Use get_course_evidence to check remaining requirements.",
			page, func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.learning.ListEnrollments(ctx, p.ID, mcpLimit(args))
				return struct {
					Courses []learning.EnrollmentDTO `json:"courses"`
				}{rows}, err
			})
		add(learnRead, "get_course_evidence", "Check course requirements",
			"Check server-verified course completion and the first remaining lessons, checkpoints and problems. Use an ID from get_learning_progress or search_learning.",
			mcp.Input(mcp.Fields{"courseId": mcp.Text("LinearBits course ID.", 200), "limit": limit}, "courseId"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				id := itemalias.CanonicalCourse(mcpStringArg(args, "courseId"))
				if id == "" {
					return nil, mcp.UserError("Provide a course ID.")
				}
				ev, err := h.learning.CourseEvidence(ctx, p.ID, id)
				if err != nil {
					return nil, err
				}
				if len(ev.Items) == 0 {
					return nil, mcp.UserError("No requirements found. Check the course ID.")
				}
				out := courseChecklist{CourseID: ev.CourseID, Complete: ev.Complete, Required: len(ev.Items), Next: []learning.CourseEvidenceItem{}}
				for _, item := range ev.Items {
					if item.Complete {
						out.Completed++
					} else if len(out.Next) < mcpLimit(args) {
						out.Next = append(out.Next, item)
					}
				}
				return out, nil
			})
		if h.credentials != nil && on(featureflags.Credentials) {
			add(learnRead, "list_credentials", "List earned credentials",
				"Find issued, unrevoked credentials and their verification links, newest first.", page,
				func(ctx context.Context, args map[string]any) (any, error) {
					if !mcpSignedInJob(p) {
						return nil, mcp.UserError("Sign in required.")
					}
					rows, err := h.credentials.List(ctx, p.ID)
					if err != nil {
						return nil, err
					}
					items := []earnedCredential{}
					for _, c := range rows {
						if c.Status != credential.StatusIssued || c.RevokedAt != nil || c.ProfileID != p.ID {
							continue
						}
						items = append(items, earnedCredential{c.SubjectKind, c.SubjectID, c.IssuedAt, c.VerifyPath})
						if len(items) == mcpLimit(args) {
							break
						}
					}
					return struct {
						Credentials []earnedCredential `json:"credentials"`
					}{items}, nil
				})
		}
	}

	if h.search != nil && on(featureflags.GlobalSearch) {
		var kinds []string
		for _, source := range []searchSource{
			{featureflags.Learn, []string{"course", "lesson", "problem"}},
			{featureflags.Articles, []string{"article"}},
			{featureflags.Plans, []string{"plan"}},
		} {
			if on(source.flag) {
				kinds = append(kinds, source.kinds...)
			}
		}
		if len(kinds) > 0 {
			schema := mcp.Input(mcp.Fields{"query": query, "kind": mcp.Choice(kinds...), "limit": limit}, "query")
			add(learnRead, "search_learning", "Search learning materials",
				"Find matching titles and IDs by kind. Available kinds include "+strings.Join(kinds, ", ")+".", schema,
				func(ctx context.Context, args map[string]any) (any, error) {
					if !mcpSignedInJob(p) {
						return nil, mcp.UserError("Sign in required.")
					}
					selected := kinds
					if kind := mcpStringArg(args, "kind"); kind != "" {
						selected = []string{kind}
					}
					q := mcpStringArg(args, "query")
					if q == "" {
						return nil, mcp.UserError("Provide a search query.")
					}
					rows, err := h.search.SearchKinds(ctx, p.ID, q, mcpLimit(args), selected)
					if err != nil {
						return nil, err
					}
					items := []mcpHit{}
					for _, hit := range rows {
						if !slices.Contains(selected, hit.Kind) {
							continue
						}
						item := mcpHit{Kind: hit.Kind, ID: hit.ID, Title: hit.Title, Path: localMCPPath(hit.URL)}
						items = append(items, item)
						if len(items) == mcpLimit(args) {
							break
						}
					}
					return mcpResults{items}, nil
				})
		}
	}

	tools = append(tools, h.extendedLearnTools(ctx, p)...)
	tools = append(tools, h.connectorSearchAndFetchTools(ctx, p)...)
	return tools
}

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

func (h platformMCP) learnResources(ctx context.Context, p *identitykit.Profile) []mcp.Resource {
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
	return out
}

func (h platformMCP) learnResourceTemplates(ctx context.Context, p *identitykit.Profile) []mcp.ResourceTemplate {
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
	return out
}
