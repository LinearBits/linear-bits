package feedback

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

// Kinds, statuses, priorities and severities mirror the CHECK constraints in
// migrations 103 and 290. The Go copies exist so an invalid value is rejected with a
// 400 and a readable message instead of surfacing as a constraint violation.
var (
	// "refund" is a support request, not a product opinion: migration 290
	// adds it so a refund ask never waits behind ideas (notify.go routes it
	// at high priority).
	kinds      = []string{"bug", "idea", "improvement", "praise", "question", "refund", "other"}
	severities = []string{"", "low", "medium", "high", "critical"}
	statuses   = []string{"new", "triaged", "planned", "in_progress", "resolved", "declined", "duplicate"}
	priorities = []string{"low", "normal", "high", "urgent"}
	apps       = []string{"pad", "jobs", "games", "company", "admin"}
	// closedStatuses require resolved_at to be set (product_feedback_resolved_check).
	closedStatuses = map[string]bool{"resolved": true, "declined": true, "duplicate": true}
	// captureStatuses are the statuses an operator may file a report *at*.
	// The closed three are excluded on purpose: they carry a resolved_at that
	// only the update path derives, and a report that arrives already resolved
	// is a row nobody will ever look at again.
	captureStatuses = []string{"new", "triaged", "planned", "in_progress"}
)

// SubmitInput is the public request body for POST /api/feedback.
type SubmitInput struct {
	Kind         string          `json:"kind"`
	Severity     string          `json:"severity"`
	Rating       *int            `json:"rating"`
	Subject      string          `json:"subject"`
	Message      string          `json:"message"`
	ContactEmail string          `json:"contactEmail"`
	AllowContact bool            `json:"allowContact"`
	App          string          `json:"app"`
	Route        string          `json:"route"`
	Path         string          `json:"path"`
	PageTitle    string          `json:"pageTitle"`
	AppVersion   string          `json:"appVersion"`
	Context      json.RawMessage `json:"context"`
	// Screenshot is the optional viewport capture. normalize decodes it once and
	// then clears this pointer, so the multi-megabyte base64 string never travels
	// any further into the request than validation.
	Screenshot *ScreenshotInput `json:"screenshot"`

	// --- operator capture (see operatorSubmission) ---
	//
	// These five are the "Report a task" form's extra fields. They are read
	// straight off the request body and are therefore NOT trusted: normalize
	// ignores every one of them, and handleSubmit applies them only after the
	// submitter has passed canTriage. A user client that sends them is
	// not an error — the fields are simply dropped.
	Priority   string `json:"priority"`
	Status     string `json:"status"`
	AssignToMe bool   `json:"assignToMe"`
	AdminNote  string `json:"adminNote"`
	Internal   bool   `json:"internal"`

	// Target names the one thing this feedback is about (a problem, a lesson,
	// an article) when the reporter raised it from that thing's own control.
	// Optional; normalize drops a malformed one rather than rejecting the report.
	Target *TargetInput `json:"target"`
}

// TargetInput is what a piece of feedback is about. Type is a short slug
// ("problem", "lesson", "article"), ID the stable id within that type, Label
// the human name at the time of reporting.
type TargetInput struct {
	Type  string `json:"type"`
	ID    string `json:"id"`
	Label string `json:"label"`
}

// operatorSubmission is the validated triage state an operator attaches at
// capture time. Filing a task and then triaging it as a second step is the
// motion this removes: the person filing already knows it is urgent, already
// knows it is theirs, and is the only person who will ever know why.
type operatorSubmission struct {
	Priority   string
	Status     string
	AssigneeID *string
	AdminNote  string
	Internal   bool
}

// normalizeOperator validates the operator-only fields. Unlike the reporter
// path — where a bad value is clipped or dropped so a bug report is never lost
// to a validation quibble — an operator gets a 400: they are using a form we
// wrote for them, and a silently ignored priority is worse than a rejected one.
func normalizeOperator(in SubmitInput, actorID string) (operatorSubmission, error) {
	out := operatorSubmission{Internal: in.Internal}

	priority := strings.ToLower(strings.TrimSpace(in.Priority))
	if priority != "" {
		if !oneOf(priority, priorities) {
			return out, fmt.Errorf("priority must be one of %s", strings.Join(priorities, ", "))
		}
		out.Priority = priority
	}

	status := strings.ToLower(strings.TrimSpace(in.Status))
	if status != "" {
		if !oneOf(status, captureStatuses) {
			return out, fmt.Errorf("status must be one of %s", strings.Join(captureStatuses, ", "))
		}
		out.Status = status
	}

	if in.AssignToMe && actorID != "" {
		id := actorID
		out.AssigneeID = &id
	}
	out.AdminNote = stripControl(clip(in.AdminNote, maxAdminNoteLen))
	return out, nil
}

// ScreenshotInput is one attached capture as it arrives on the wire: base64 with
// no `data:` prefix (a stray one is tolerated and stripped), plus the encoding
// and pixel size the client produced. Mirrors FeedbackScreenshot in
// packages/shared/src/feedback/types.ts.
type ScreenshotInput struct {
	Data   string `json:"data"`
	Mime   string `json:"mime"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
}

// Item is one feedback submission. Reporter-facing responses use publicView to
// strip the operator-only fields (client IP, admin note, assignee, contact).
type Item struct {
	ID           string  `json:"id"`
	Reference    string  `json:"reference"`
	ProfileID    *string `json:"profileId,omitempty"`
	ProfileEmail string  `json:"profileEmail,omitempty"`
	ProfileName  string  `json:"profileName,omitempty"`
	Kind         string  `json:"kind"`
	Severity     string  `json:"severity,omitempty"`
	Rating       *int    `json:"rating,omitempty"`
	Subject      string  `json:"subject,omitempty"`
	Message      string  `json:"message"`
	ContactEmail string  `json:"contactEmail,omitempty"`
	AllowContact bool    `json:"allowContact"`
	Status       string  `json:"status"`
	// Priority is operator-only triage state; publicView leaves it unset, and
	// omitempty keeps it out of the reporter-facing payload entirely.
	Priority   string          `json:"priority,omitempty"`
	App        string          `json:"app"`
	Route      string          `json:"route,omitempty"`
	Path       string          `json:"path,omitempty"`
	PageTitle  string          `json:"pageTitle,omitempty"`
	AppVersion string          `json:"appVersion,omitempty"`
	Context    json.RawMessage `json:"context,omitempty"`
	UserAgent  string          `json:"userAgent,omitempty"`
	ClientIP   string          `json:"clientIp,omitempty"`
	AssigneeID *string         `json:"assigneeProfileId,omitempty"`
	AdminNote  string          `json:"adminNote,omitempty"`
	Resolution string          `json:"resolution,omitempty"`
	ResolvedAt *time.Time      `json:"resolvedAt,omitempty"`
	CreatedAt  time.Time       `json:"createdAt"`
	UpdatedAt  time.Time       `json:"updatedAt"`
	// Replies is the support thread (migration 158). Loaded on demand by
	// attachReplies; nil on list responses that do not need it.
	Replies []Reply `json:"replies,omitempty"`
	// ReplyCount / LastReplyRole are the denormalised thread state the admin
	// inbox filters and badges on (there is no sort over them; every list is
	// newest-first), so "waiting on us" needs no per-row subquery.
	ReplyCount    int    `json:"replyCount"`
	LastReplyRole string `json:"lastReplyRole,omitempty"`
	// ReporterPlan / ReporterStatus let the triage inbox badge a paying
	// reporter without an entitlement lookup per row. Operator-only: the
	// reporter already knows what they pay for.
	ReporterPlan   string `json:"reporterPlan,omitempty"`
	ReporterStatus string `json:"reporterStatus,omitempty"`
	// HasScreenshot says a capture is stored for this report; the bytes are
	// fetched separately from {id}/screenshot. Read off a left join, never the
	// bytea itself, so a 50-row inbox stays cheap.
	HasScreenshot bool `json:"hasScreenshot"`
	// IsInternal marks a report filed by an operator through the internal
	// task form rather than by a customer. Visible to the reporter too: an
	// operator's own "my reports" list should not hide which form they used.
	IsInternal bool `json:"isInternal"`

	// Migration 302. TargetType is empty when the report is about the page in
	// general rather than one item on it.
	TargetType  string   `json:"targetType,omitempty"`
	TargetID    string   `json:"targetId,omitempty"`
	TargetLabel string   `json:"targetLabel,omitempty"`
	Tags        []string `json:"tags"`
	// DuplicateOf is the id of the report this one was merged into;
	// DuplicateOfReference its quotable reference, so neither surface needs a
	// second fetch to render "Merged into FB-…".
	DuplicateOf          *string `json:"duplicateOf,omitempty"`
	DuplicateOfReference string  `json:"duplicateOfReference,omitempty"`
	// DuplicateCount is how many other reports were merged into this one.
	DuplicateCount int        `json:"duplicateCount"`
	CSAT           *int       `json:"csat,omitempty"`
	CSATComment    string     `json:"csatComment,omitempty"`
	CSATAt         *time.Time `json:"csatAt,omitempty"`
	// LastReplyAt is the last message on the thread from either side (whose,
	// LastReplyRole says). Overdue: waiting on staff past OverdueAfter.
	// Operator-only; publicView drops both.
	LastReplyAt *time.Time `json:"lastReplyAt,omitempty"`
	Overdue     bool       `json:"overdue,omitempty"`
	// PreviousStatus is the status a triage update replaced, so a status
	// mail goes out only on a real transition. Set by updates only.
	PreviousStatus string `json:"-"`
}

// publicView returns the subset a reporter may see about their own submission.
// Operator-only columns never leave the admin surface.
func (i Item) publicView() Item {
	return Item{
		ID:         i.ID,
		Reference:  i.Reference,
		Kind:       i.Kind,
		Severity:   i.Severity,
		Rating:     i.Rating,
		Subject:    i.Subject,
		Message:    i.Message,
		Status:     i.Status,
		App:        i.App,
		Route:      i.Route,
		Path:       i.Path,
		PageTitle:  i.PageTitle,
		Resolution: i.Resolution,
		ResolvedAt: i.ResolvedAt,
		CreatedAt:  i.CreatedAt,
		UpdatedAt:  i.UpdatedAt,
		// The thread is the reporter's own conversation, already redacted
		// reply-by-reply in attachReplies.
		Replies:       i.Replies,
		ReplyCount:    i.ReplyCount,
		LastReplyRole: i.LastReplyRole,
		// A reporter may know their own capture is attached — they took it, and
		// they can fetch it back from /api/feedback/{id}/screenshot.
		HasScreenshot: i.HasScreenshot,
		IsInternal:    i.IsInternal,
		TargetType:    i.TargetType,
		TargetID:      i.TargetID,
		TargetLabel:   i.TargetLabel,
		// Tags are operator vocabulary; the reporter's copy is always empty.
		Tags:                 []string{},
		DuplicateOfReference: i.DuplicateOfReference,
		CSAT:                 i.CSAT,
		CSATComment:          i.CSATComment,
		CSATAt:               i.CSATAt,
	}
}

// ListFilter drives the admin inbox query.
type ListFilter struct {
	Status   string
	Kind     string
	App      string
	Priority string
	Search   string
	// Unresolved collapses the open statuses into one filter for the default view.
	Unresolved bool
	// Closed is the other half: the terminal statuses (closedStatuses), the
	// inbox's Closed view. Like Unresolved it is a view, not a status filter.
	Closed bool
	// Awaiting narrows to threads whose last word came from the reporter — the
	// "waiting on us" queue the ops dashboard already counts.
	Awaiting bool
	// Internal splits the queue three ways: "" is everything, "true" is the
	// team's own task list, "false" is customer feedback only. A tri-state
	// string rather than a *bool so it parses straight from a query parameter
	// and an unknown value degrades to "no filter" like every other one here.
	Internal string
	// Assignee narrows to one operator's reports; "" is everyone's. The handler
	// resolves the client's "me" to the caller's own id before it lands here.
	Assignee string
	// Tag narrows to reports carrying one operator tag.
	Tag string
	// TargetType / TargetID narrow to feedback about one thing ("problem",
	// "two-sum"); TargetID alone is ignored.
	TargetType string
	TargetID   string
	// Since / Until bound created_at (inclusive / exclusive), RFC 3339 dates.
	Since *time.Time
	Until *time.Time
	// Overdue narrows to open reports past the support SLA (OverdueAfter).
	Overdue bool
	// Sort is newest (default), oldest, priority or activity; see listOrders.
	Sort   string
	Offset int
	Limit  int
}

// Patch is the admin triage mutation. Nil fields are left untouched, which lets
// the workbench send one field at a time without read-modify-write races.
type Patch struct {
	Status   *string `json:"status"`
	Priority *string `json:"priority"`
	// Kind and Severity are re-classification. A reporter picks the closest
	// chip to what they felt, which is often not the one triage would pick —
	// "the page is blank" filed as a Question is still a Bug — and before this
	// the only way to correct it was to leave a note about it.
	Kind       *string `json:"kind"`
	Severity   *string `json:"severity"`
	AssigneeID *string `json:"assigneeProfileId"`
	AdminNote  *string `json:"adminNote"`
	Resolution *string `json:"resolution"`
	// Internal moves a row between the two queues — a customer report that is
	// really our own chore, or a task filed on the wrong form.
	Internal *bool `json:"isInternal"`
	// Tags replaces the whole tag set; normalizeTags lowercases, slugs and
	// dedupes it. An empty slice clears every tag.
	Tags *[]string `json:"tags"`
	// NotifyReporter emails the reporter when this patch moves the ticket to
	// a status they care about (planned, in progress, or closed). Not stored.
	NotifyReporter bool `json:"notifyReporter"`
	// ExpectedUpdatedAt is the updatedAt of the copy the operator edited. A
	// single-report update refuses (409) when the row has moved on since, so a
	// second operator's tags or note are not silently overwritten. Omitted,
	// the update is accepted as before.
	ExpectedUpdatedAt *time.Time `json:"expectedUpdatedAt,omitempty"`
}

// Assignee is one operator who can own a report. Deliberately the three fields
// a picker needs and nothing else: this list is readable by every feedback
// operator, which is a wider audience than the owner-only access grid.
type Assignee struct {
	ID    string `json:"id"`
	Name  string `json:"name,omitempty"`
	Email string `json:"email,omitempty"`
	Role  string `json:"role,omitempty"`
}

// Stats powers the admin dashboard header.
type Stats struct {
	Total      int            `json:"total"`
	Open       int            `json:"open"`
	Last7Days  int            `json:"last7Days"`
	ByStatus   map[string]int `json:"byStatus"`
	ByKind     map[string]int `json:"byKind"`
	ByApp      map[string]int `json:"byApp"`
	ByPriority map[string]int `json:"byPriority"`
	// Internal is how many of Total came from the team's own task form. The
	// inbox uses it to label the split rather than to size a chart, so one
	// scalar is enough where ByStatus needs a map.
	Internal int `json:"internal"`
	// Daily is a 14-point newest-last submission count series for the sparkline.
	Daily []DailyCount `json:"daily"`
	// CSAT summarises reporter ratings over the last 90 days.
	CSAT CSATSummary `json:"csat"`
	// TopTargets ranks the content with the most open feedback, so triage can
	// see "Two Sum has 9 open reports" without searching for it.
	TopTargets []TargetCount `json:"topTargets"`
	// TopTags ranks operator tags on open reports.
	TopTags []TagCount `json:"topTags"`
}

// CSATSummary is the reporter-satisfaction rollup. Average is nil when nobody
// has rated anything yet, so the console renders "—" rather than 0.
type CSATSummary struct {
	Count    int      `json:"count"`
	Average  *float64 `json:"average"`
	Positive int      `json:"positive"` // ratings of 4 or 5
}

// TargetCount is one row of the most-reported-content ranking.
type TargetCount struct {
	Type  string `json:"type"`
	ID    string `json:"id"`
	Label string `json:"label"`
	Open  int    `json:"open"`
	Total int    `json:"total"`
}

// TagCount is one operator tag and how many open reports carry it.
type TagCount struct {
	Tag   string `json:"tag"`
	Count int    `json:"count"`
}

// DailyCount is one day of the submission trend.
type DailyCount struct {
	Day   string `json:"day"`
	Count int    `json:"count"`
}
