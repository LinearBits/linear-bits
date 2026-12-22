package app

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

func courseOverviewTopics(raw []content.ContentTopic) []map[string]any {
	topics := make([]map[string]any, 0, len(raw))
	for _, t := range raw {
		if t.Archived {
			continue
		}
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
	return topics
}

func (h platformMCP) extendedLearnAndWorkspaceTools(ctx context.Context, p *jobcontract.Profile) []mcp.Tool {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	var tools []mcp.Tool
	add := func(scope, name, title, description string, hints mcp.Hints, input mcp.Schema, run func(context.Context, map[string]any) (any, error)) {
		tools = append(tools, mcp.Tool{
			Scope: scope, Name: name, Title: title, Description: description,
			InputSchema: input, Annotations: hints, Run: run,
		})
	}
	idProfile := profileFromContract(p)

	if h.content != nil && on(featureflags.Learn) {
		add(learnRead, "get_course_overview", "Inspect a course syllabus",
			"Read a course's summary, topics, and item list. Use search_learning or get_learning_progress for course IDs.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"courseId": mcp.Text("Course ID.", 200)}, "courseId"),
			func(ctx context.Context, args map[string]any) (any, error) {
				courseID := itemalias.CanonicalCourse(mcpStringArg(args, "courseId"))
				if courseID == "" {
					return nil, mcp.UserError("Provide a course ID.")
				}
				courses, err := h.content.ContentCatalog(ctx)
				if err != nil {
					return nil, err
				}
				for _, c := range courses {
					if c.ID != courseID || c.Archived {
						continue
					}
					return map[string]any{
						"id": c.ID, "title": c.Title, "summary": c.Summary, "group": c.Group,
						"family": c.Family, "problemCount": c.ProblemCount, "topics": courseOverviewTopics(c.Topics),
					}, nil
				}
				return nil, mcp.UserError("Course not found.")
			})

		add(learnRead, "get_lesson", "Read a lesson or article",
			"Read a published lesson or article's objectives and redacted public content.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"itemId": mcp.Text("Lesson or article ID.", 200)}, "itemId"),
			func(ctx context.Context, args map[string]any) (any, error) {
				itemID := itemalias.Canonical(mcpStringArg(args, "itemId"))
				if itemID == "" {
					return nil, mcp.UserError("Provide a lesson ID.")
				}
				item, err := h.content.PublicContentItemByID(ctx, itemID)
				if err != nil {
					return nil, err
				}
				if item == nil || !item.Published || item.Archived {
					return nil, mcp.UserError("Lesson not found.")
				}
				if item.Kind == "article" && !on(featureflags.Articles) {
					return nil, mcp.UserError("Articles are currently unavailable.")
				}
				if !mcpSignedInProfile(idProfile) || (h.contentGate != nil && h.contentGate.ItemLockedForProfile(ctx, idProfile, item)) {
					return nil, mcp.UserError("This lesson requires an active plan upgrade.")
				}
				return map[string]any{
					"id": item.ID, "title": item.Title, "kind": item.Kind, "summary": item.Summary,
					"objectives": item.LearningObjectives, "skills": item.SkillIDs,
					"body": content.PublicLessonBody(item),
				}, nil
			})

		resolveProblemID := func(ctx context.Context, raw string) string {
			pid := itemalias.Canonical(raw)
			if pid == "" {
				return ""
			}
			if resolver, ok := h.content.(interface {
				ResolveProblemContentID(context.Context, string) (string, error)
			}); ok {
				if resolved, rErr := resolver.ResolveProblemContentID(ctx, pid); rErr == nil && strings.TrimSpace(resolved) != "" {
					pid = strings.TrimSpace(resolved)
				}
			}
			return pid
		}
		gateSolutions := func(ctx context.Context, prob *content.ContentProblem) *content.ContentProblem {
			if h.contentGate == nil {
				return prob
			}
			return h.contentGate.GateProblemForProfile(ctx, idProfile, prob)
		}
		formatSolutions := func(solutions []content.ContentSolution, langFilter string) []map[string]any {
			wantLang := strings.ToLower(strings.TrimSpace(langFilter))
			out := make([]map[string]any, 0, len(solutions))
			for _, sol := range solutions {
				if wantLang != "" && !strings.EqualFold(strings.TrimSpace(sol.Language), wantLang) {
					continue
				}
				entry := map[string]any{
					"language":  sol.Language,
					"file":      sol.File,
					"code":      sol.Code,
					"isPrimary": sol.IsPrimary,
				}
				if sol.ApproachID != "" {
					entry["approachId"] = sol.ApproachID
				}
				if sol.ApproachLabel != "" {
					entry["approachLabel"] = sol.ApproachLabel
				}
				if sol.MethodSummary != "" {
					entry["methodSummary"] = sol.MethodSummary
				}
				if sol.MethodTimeComplexity != "" {
					entry["timeComplexity"] = sol.MethodTimeComplexity
				}
				if sol.MethodSpaceComplexity != "" {
					entry["spaceComplexity"] = sol.MethodSpaceComplexity
				}
				out = append(out, entry)
			}
			return out
		}

		add(learnRead, "get_problem", "Inspect a coding problem",
			"Read a coding problem's summary, difficulty, tags, complexity targets, public statement, and optional reference solutions (without hidden judge tests).",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{
				"problemId":        mcp.Text("Problem ID.", 200),
				"includeSolutions": mcp.Bool("Optional: include reference and alternate solution code (default true)."),
			}, "problemId"),
			func(ctx context.Context, args map[string]any) (any, error) {
				pid := resolveProblemID(ctx, mcpStringArg(args, "problemId"))
				if pid == "" {
					return nil, mcp.UserError("Provide a problem ID.")
				}
				includeSolutions := true
				if rawInclude, exists := args["includeSolutions"]; exists {
					if flag, ok := rawInclude.(bool); ok {
						includeSolutions = flag
					}
				}
				prob, err := h.content.ContentProblemByIDWithSecrets(ctx, pid, false)
				if err != nil {
					return nil, err
				}
				if prob == nil || prob.Archived {
					return nil, mcp.UserError("Problem not found.")
				}
				if !mcpSignedInProfile(idProfile) || (h.contentGate != nil && h.contentGate.ProblemLockedForProfile(ctx, idProfile, pid)) {
					return nil, mcp.UserError("This problem requires an active plan upgrade.")
				}
				if includeSolutions {
					prob, err = h.content.ContentProblemByIDWithSecrets(ctx, pid, true)
					if err != nil {
						return nil, err
					}
					if prob == nil || prob.Archived {
						return nil, mcp.UserError("Problem not found.")
					}
				}
				out := map[string]any{
					"id": prob.ID, "title": prob.Title, "difficulty": prob.Difficulty, "summary": prob.Summary,
					"narrative": prob.Narrative, "gist": prob.Gist, "sourceUrl": prob.SourceURL,
					"pattern": prob.Pattern, "tags": prob.Tags, "timeComplexity": prob.TimeComplexity,
					"spaceComplexity": prob.SpaceComplexity,
				}
				if includeSolutions {
					gated := gateSolutions(ctx, prob)
					out["solutions"] = formatSolutions(gated.Solutions, "")
					if len(gated.ProSolutionLanguages) > 0 {
						out["proSolutionLanguages"] = gated.ProSolutionLanguages
					}
				}
				return out, nil
			})

		add(learnRead, "get_problem_solutions", "Read problem reference solutions",
			"Read a coding problem's reference and alternate solutions in the languages your plan includes. Languages that need Pro are listed in proSolutionLanguages.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{
				"problemId": mcp.Text("Problem ID.", 200),
				"language":  mcp.OptionalText("Optional language filter (e.g. go, python, java, typescript).", 20),
			}, "problemId"),
			func(ctx context.Context, args map[string]any) (any, error) {
				pid := resolveProblemID(ctx, mcpStringArg(args, "problemId"))
				if pid == "" {
					return nil, mcp.UserError("Provide a problem ID.")
				}
				prob, err := h.content.ContentProblemByIDWithSecrets(ctx, pid, false)
				if err != nil {
					return nil, err
				}
				if prob == nil || prob.Archived {
					return nil, mcp.UserError("Problem not found.")
				}
				if !mcpSignedInProfile(idProfile) || (h.contentGate != nil && h.contentGate.ProblemLockedForProfile(ctx, idProfile, pid)) {
					return nil, mcp.UserError("This problem requires an active plan upgrade.")
				}
				prob, err = h.content.ContentProblemByIDWithSecrets(ctx, pid, true)
				if err != nil {
					return nil, err
				}
				if prob == nil || prob.Archived {
					return nil, mcp.UserError("Problem not found.")
				}
				gated := gateSolutions(ctx, prob)
				language := strings.ToLower(strings.TrimSpace(mcpStringArg(args, "language")))
				if language != "" && slices.Contains(gated.ProSolutionLanguages, language) {
					return nil, mcp.UserError("Solutions in this language come with Pro. Leave the language out to read the free ones.")
				}
				out := map[string]any{
					"problemId": prob.ID,
					"title":     prob.Title,
					"solutions": formatSolutions(gated.Solutions, language),
				}
				if len(gated.ProSolutionLanguages) > 0 {
					out["proSolutionLanguages"] = gated.ProSolutionLanguages
				}
				return out, nil
			})
	}

	if h.learningExtra != nil && on(featureflags.Learn) {
		add(learnRead, "get_skill_mastery", "Review skill mastery",
			"Inspect your recent topic and skill mastery percentages from recent attempts.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"limit": mcp.Integer(1, 25)}),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				stats, err := h.learningExtra.SkillMastery(ctx, p.ID, mcpLimit(args))
				if err != nil {
					return nil, err
				}
				return map[string]any{"skills": stats}, nil
			})
		add(learnWrite, "save_problem_bookmark", "Bookmark or unbookmark a problem",
			"Add or remove a problem ID in your saved bookmarks after confirmation.",
			mcp.Hints{Idempotent: true},
			mcp.Input(mcp.Fields{
				"itemId":     mcp.Text("Problem or lesson item ID.", 200),
				"bookmarked": mcp.Bool("True to bookmark, false to remove."),
			}, "itemId", "bookmarked"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				itemID := itemalias.Canonical(mcpStringArg(args, "itemId"))
				if itemID == "" {
					return nil, mcp.UserError("Provide an item ID.")
				}
				bookmarked, _ := args["bookmarked"].(bool)
				var addIDs, removeIDs []string
				if bookmarked {
					addIDs = []string{itemID}
				} else {
					removeIDs = []string{itemID}
				}
				list, err := h.learningExtra.ApplyBookmarkDelta(ctx, p.ID, addIDs, removeIDs)
				if err != nil {
					return nil, err
				}
				return map[string]any{"bookmarks": list, "count": len(list)}, nil
			})
	}

	if h.prep != nil && on(featureflags.Plans) {
		add(learnRead, "list_study_plans", "List study plans",
			"List your personal study plans with item counts and completion progress.",
			mcp.ReadOnly(), mcp.Input(nil),
			func(ctx context.Context, _ map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				plans, err := h.prep.ListPrepPlans(ctx, p.ID)
				if err != nil {
					return nil, err
				}
				return map[string]any{"plans": plans}, nil
			})
		add(learnRead, "get_study_plan", "Inspect a study plan",
			"Read one study plan's notes and ordered problem items.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"planId": mcp.Text("Study plan UUID from list_study_plans.", 36)}, "planId"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				planID := mcpStringArg(args, "planId")
				if planID == "" {
					return nil, mcp.UserError("Provide a study plan ID.")
				}
				plan, err := h.prep.GetPrepPlan(ctx, planID, p.ID)
				if err != nil {
					return nil, err
				}
				if plan == nil {
					return nil, mcp.UserError("Study plan not found.")
				}
				return plan, nil
			})
		add(learnWrite, "create_study_plan", "Create a study plan",
			"Create a custom study plan with a title and optional problem item IDs after confirmation.",
			mcp.Hints{},
			mcp.Input(mcp.Fields{
				"title":   mcp.Text("Plan title.", 120),
				"itemIds": mcp.Array("Optional problem item IDs.", mcp.Text("Item ID.", 120), 0, 50),
			}, "title"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				title := mcpStringArg(args, "title")
				if title == "" {
					return nil, mcp.UserError("Provide a plan title.")
				}
				var itemIDs []string
				if rawItems, ok := args["itemIds"].([]any); ok {
					for _, raw := range rawItems {
						if s, ok := raw.(string); ok {
							if canonical := itemalias.Canonical(strings.TrimSpace(s)); canonical != "" {
								itemIDs = append(itemIDs, canonical)
							}
						}
					}
				}
				plan, err := h.prep.CreatePrepPlan(ctx, p.ID, title, "manual", nil, json.RawMessage(`{"source":"mcp"}`), itemIDs)
				if err != nil {
					return nil, err
				}
				return plan, nil
			})
	}

	if h.canvas != nil && on(featureflags.StudyCanvas) {
		add(workspaceRead, "list_canvases", "List study canvases",
			"List your saved study canvases.",
			mcp.ReadOnly(), mcp.Input(nil),
			func(ctx context.Context, _ map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.canvas.ListCanvases(ctx, p.ID, nil)
				if err != nil {
					return nil, err
				}
				return map[string]any{"canvases": rows}, nil
			})
		add(workspaceRead, "get_canvas", "Inspect a study canvas",
			"Read one owned study canvas's title and structured content.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"canvasId": mcp.Text("Canvas UUID from list_canvases.", 36)}, "canvasId"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				cid := mcpStringArg(args, "canvasId")
				if cid == "" {
					return nil, mcp.UserError("Provide a canvas ID.")
				}
				c, err := h.canvas.GetCanvas(ctx, cid)
				if err != nil {
					return nil, err
				}
				if c == nil || c.OwnerProfileID == nil || *c.OwnerProfileID != p.ID {
					return nil, mcp.UserError("Canvas not found.")
				}
				return map[string]any{"id": c.ID, "title": c.Title, "doc": c.Doc, "updatedAt": c.UpdatedAt}, nil
			})
		add(workspaceWrite, "create_canvas", "Create a study canvas",
			"Create a new study canvas with a title and optional note text after confirmation.",
			mcp.Hints{},
			mcp.Input(mcp.Fields{
				"title": mcp.Text("Canvas title.", 120),
				"note":  mcp.OptionalText("Optional initial note.", 4000),
			}, "title"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				title := mcpStringArg(args, "title")
				if title == "" {
					return nil, mcp.UserError("Provide a canvas title.")
				}
				note := mcpStringArg(args, "note")
				notes := []map[string]any{}
				if note != "" {
					notes = append(notes, map[string]any{"text": note, "createdAt": time.Now().UTC().Format(time.RFC3339)})
				}
				doc, _ := json.Marshal(map[string]any{"notes": notes})
				id, updatedAt, err := h.canvas.CreateCanvas(ctx, p.ID, title, doc, nil)
				if err != nil {
					return nil, err
				}
				return map[string]any{"id": id, "title": title, "updatedAt": updatedAt}, nil
			})
		add(workspaceWrite, "append_canvas_note", "Append a note to a study canvas",
			"Append a text note to an existing owned study canvas after confirmation.",
			mcp.Hints{},
			mcp.Input(mcp.Fields{
				"canvasId": mcp.Text("Canvas UUID from list_canvases.", 36),
				"note":     mcp.Text("Note text to append.", 4000),
			}, "canvasId", "note"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				cid := mcpStringArg(args, "canvasId")
				note := mcpStringArg(args, "note")
				if cid == "" || note == "" {
					return nil, mcp.UserError("Provide both a canvas ID and a note.")
				}
				c, err := h.canvas.GetCanvas(ctx, cid)
				if err != nil {
					return nil, err
				}
				if c == nil || c.OwnerProfileID == nil || *c.OwnerProfileID != p.ID {
					return nil, mcp.UserError("Canvas not found.")
				}
				var docMap map[string]any
				if trimmed := strings.TrimSpace(string(c.Doc)); trimmed != "" && trimmed != "null" {
					if err := json.Unmarshal(c.Doc, &docMap); err != nil {
						return nil, mcp.UserError("Canvas document format does not support appending notes.")
					}
				}
				if docMap == nil {
					docMap = map[string]any{}
				}
				var notes []any
				if rawNotes, exists := docMap["notes"]; exists && rawNotes != nil {
					typed, ok := rawNotes.([]any)
					if !ok {
						return nil, mcp.UserError("Canvas document format does not support appending notes.")
					}
					notes = typed
				}
				const maxCanvasNotes = 500
				const maxCanvasDocBytes = 256 << 10
				if len(notes) >= maxCanvasNotes {
					return nil, mcp.UserError("This canvas has reached the maximum number of notes.")
				}
				notes = append(notes, map[string]any{
					"text":      note,
					"createdAt": time.Now().UTC().Format(time.RFC3339),
				})
				docMap["notes"] = notes
				nextDoc, err := json.Marshal(docMap)
				if err != nil {
					return nil, err
				}
				if len(nextDoc) > maxCanvasDocBytes {
					return nil, mcp.UserError("This canvas document has reached the maximum allowed size.")
				}
				updatedAt, ok, err := h.canvas.UpdateCanvas(ctx, cid, p.ID, nextDoc, nil, nil, &c.UpdatedAt)
				if err != nil {
					var stale *canvas.StaleCanvasError
					if errors.As(err, &stale) {
						return nil, mcp.UserError("This canvas was updated elsewhere; reload and try again.")
					}
					return nil, err
				}
				if !ok {
					return nil, mcp.UserError("Canvas could not be updated.")
				}
				return map[string]any{"id": cid, "updatedAt": updatedAt, "noteCount": len(notes)}, nil
			})
	}

	if h.calendly != nil && on(featureflags.Interview) {
		add(workspaceRead, "list_bookings", "List interview bookings",
			"List your scheduled coaching and interview bookings.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"limit": mcp.Integer(1, 25)}),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.calendly.ListBookings(ctx, p.ID)
				if err != nil {
					return nil, err
				}
				lim := mcpLimit(args)
				if len(rows) > lim {
					rows = rows[:lim]
				}
				bookings := make([]mcpBooking, 0, len(rows))
				for _, b := range rows {
					bookings = append(bookings, newMCPBooking(b))
				}
				return map[string]any{"bookings": bookings}, nil
			})
	}

	if h.openTimes != nil && on(featureflags.Interview) {
		add(workspaceRead, "get_availability", "Find my open booking times",
			"Use this when someone asks when you are free or wants times to offer for a meeting. Returns the open start times on one of your booking links, after your weekly hours, existing bookings and connected Google Calendar, plus the link to share. Does not book anything. With several booking links and no eventTypeId, it lists them to choose from.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{
				"eventTypeId": mcp.Text("Booking link ID from an earlier get_availability call. Not needed with a single link.", 36),
				"from":        mcp.Text("First date, YYYY-MM-DD. Defaults to today.", 10),
				"to":          mcp.Text("Last date, YYYY-MM-DD, at most 31 days including the first. Defaults to 7 days.", 10),
				"timezone":    mcp.Text("IANA time zone for dates and times, such as America/New_York. Defaults to the booking link's zone.", 64),
			}),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				open, err := h.openTimes.OpenTimes(ctx, p.ID, calendly.OpenTimesQuery{
					EventTypeID: mcpStringArg(args, "eventTypeId"),
					From:        mcpStringArg(args, "from"),
					To:          mcpStringArg(args, "to"),
					Timezone:    mcpStringArg(args, "timezone"),
				})
				switch {
				case errors.Is(err, calendly.ErrNoBookableEventType):
					return nil, mcp.UserError("You have no live booking link. Create or turn one on at " + h.absURL("/interviews/scheduling") + ".")
				case errors.Is(err, calendly.ErrEventTypeNotFound):
					return nil, mcp.UserError("That booking link is not live. Call get_availability without eventTypeId to list the live ones.")
				case errors.Is(err, calendly.ErrOpenTimesDate):
					return nil, mcp.UserError("Use YYYY-MM-DD dates.")
				case errors.Is(err, calendly.ErrOpenTimesRange):
					return nil, mcp.UserError("The last date must be on or after the first and at most 31 days in total.")
				case errors.Is(err, calendly.ErrOpenTimesTimezone):
					return nil, mcp.UserError("Use an IANA time zone, such as America/New_York.")
				case err != nil:
					return nil, err
				}
				if open.EventType == nil {
					links := make([]mcpBookingLink, 0, len(open.Choices))
					for _, et := range open.Choices {
						links = append(links, h.bookingLink(et))
					}
					return struct {
						ChooseFrom []mcpBookingLink `json:"chooseFrom"`
					}{links}, nil
				}
				return mcpOpenTimes{
					BookingLink: h.bookingLink(*open.EventType),
					Timezone:    open.Timezone,
					From:        open.From,
					To:          open.To,
					Days:        open.Days,
					NextFrom:    open.NextFrom,
				}, nil
			})
	}

	if h.feedback != nil && on(featureflags.Feedback) {
		add(workspaceRead, "list_tickets", "List feedback and support tickets",
			"List feedback or support tickets you submitted.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"limit": mcp.Integer(1, 25)}),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.feedback.ListForProfile(ctx, p.ID, mcpLimit(args))
				if err != nil {
					return nil, err
				}
				items := make([]map[string]any, 0, len(rows))
				for _, it := range rows {
					items = append(items, map[string]any{
						"id": it.ID, "reference": it.Reference, "subject": it.Subject,
						"kind": it.Kind, "status": it.Status, "createdAt": it.CreatedAt,
					})
				}
				return map[string]any{"tickets": items}, nil
			})
	}

	return tools
}

// mcpBooking lists what an assistant may see of a booking. It leaves out the
// manage token, which cancels or reschedules the booking without a sign-in.
type mcpBooking struct {
	ID                 string    `json:"id"`
	EventTypeID        string    `json:"eventTypeId"`
	OwnerProfileID     string    `json:"ownerProfileId"`
	BookerProfileID    string    `json:"bookerProfileId"`
	StartsAt           time.Time `json:"startsAt"`
	EndsAt             time.Time `json:"endsAt"`
	InviteeName        string    `json:"inviteeName"`
	InviteeEmail       string    `json:"inviteeEmail"`
	InviteePhone       string    `json:"inviteePhone"`
	InviteeNotes       string    `json:"inviteeNotes"`
	InviteeTimezone    string    `json:"inviteeTimezone"`
	Status             string    `json:"status"`
	JobID              string    `json:"jobId"`
	ApplicationID      string    `json:"applicationId"`
	InterviewSessionID string    `json:"interviewSessionId"`
	CreatedAt          time.Time `json:"createdAt"`
	UpdatedAt          time.Time `json:"updatedAt"`
}

func newMCPBooking(b calendly.Booking) mcpBooking {
	return mcpBooking{
		ID: b.ID, EventTypeID: b.EventTypeID, OwnerProfileID: b.OwnerProfileID, BookerProfileID: b.BookerProfileID,
		StartsAt: b.StartsAt, EndsAt: b.EndsAt,
		InviteeName: b.InviteeName, InviteeEmail: b.InviteeEmail, InviteePhone: b.InviteePhone,
		InviteeNotes: b.InviteeNotes, InviteeTimezone: b.InviteeTimezone,
		Status: b.Status, JobID: b.JobID, ApplicationID: b.ApplicationID, InterviewSessionID: b.InterviewSessionID,
		CreatedAt: b.CreatedAt, UpdatedAt: b.UpdatedAt,
	}
}

type mcpBookingLink struct {
	EventTypeID      string `json:"eventTypeId"`
	Title            string `json:"title"`
	DurationMinutes  int    `json:"durationMinutes"`
	MinNoticeMinutes int    `json:"minNoticeMinutes"`
	MaxAdvanceDays   int    `json:"maxAdvanceDays"`
	URL              string `json:"url"`
}

type mcpOpenTimes struct {
	BookingLink mcpBookingLink     `json:"bookingLink"`
	Timezone    string             `json:"timezone"`
	From        string             `json:"from"`
	To          string             `json:"to"`
	Days        []calendly.OpenDay `json:"days"`
	NextFrom    string             `json:"nextFrom,omitempty"`
}

func (h platformMCP) bookingLink(et calendly.EventType) mcpBookingLink {
	return mcpBookingLink{
		EventTypeID:      et.ID,
		Title:            et.Title,
		DurationMinutes:  et.DurationMinutes,
		MinNoticeMinutes: et.MinNoticeMin,
		MaxAdvanceDays:   et.MaxAdvanceDays,
		URL:              h.absURL("/book/" + et.PublicToken),
	}
}
