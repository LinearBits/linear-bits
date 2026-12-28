package engagement

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

//nolint:gosec // G101: URL placeholder token, not a credential.
const starterAppURLToken = "{{APP_URL}}"

var productUpdateStarterIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,79}$`)

type productUpdateStarter struct {
	ID           string    `json:"id"`
	Label        string    `json:"label"`
	Badge        string    `json:"badge"`
	Subject      string    `json:"subject"`
	Body         string    `json:"body"`
	BodyTemplate string    `json:"bodyTemplate"`
	SortOrder    int       `json:"sortOrder"`
	UpdatedAt    time.Time `json:"updatedAt,omitzero"`
}

// builtInProductUpdateStarters are announcements that fit any release. They need
// no row in the database: the list endpoint adds the ones whose id is not stored,
// so an owner who saves a changed copy sees only their own.
//
// The browser twin is RAW_PRODUCT_UPDATE_LIBRARY in productUpdateTemplates.ts,
// and a test there reads this list and compares the two.
var builtInProductUpdateStarters = []productUpdateStarter{
	{
		ID:        "release-roundup",
		Label:     "Release roundup",
		Badge:     "Update",
		Subject:   "What changed in LinearBits this {{period}}",
		SortOrder: 510,
		BodyTemplate: `Hi there,

Here is what changed in LinearBits this {{period}}:

- {{change_one}}
- {{change_two}}
{{#if change_three}}
- {{change_three}}
{{/if}}

See it for yourself:
{{APP_URL}}/learn?utm_source=email&utm_medium=email&utm_campaign=product_update

The LinearBits team`,
	},
	{
		ID:        "feature-launch",
		Label:     "Feature launch",
		Badge:     "New",
		Subject:   "New in LinearBits: {{feature}}",
		SortOrder: 520,
		BodyTemplate: `Hi there,

{{feature}} is now part of LinearBits.

What it does: {{what_it_does}}

Who it helps: {{who_it_helps}}

Try it here:
{{link}}

The LinearBits team`,
	},
	{
		ID:        "new-course",
		Label:     "New course",
		Badge:     "Course",
		Subject:   "New course: {{course}}",
		SortOrder: 530,
		BodyTemplate: `Hi there,

{{course}} is open. It is a course for {{who_it_helps}}.

By the end you will be able to:

- {{outcome_one}}
- {{outcome_two}}

It has {{lesson_count}} lessons, and you can stop and pick it up again at any point.

Start the first lesson:
{{link}}

The LinearBits team`,
	},
	{
		ID:        "live-session",
		Label:     "Live session invite",
		Badge:     "Event",
		Subject:   "Join us live: {{topic}}",
		SortOrder: 540,
		BodyTemplate: `Hi there,

We are running a live session on {{topic}}.

When: {{event_date}} at {{start_time}} ({{time_zone}})
How long: {{duration}}
Host: {{host}}

{{#if recording}}
Can't make it? We will send a recording to everyone who signs up.

{{/if}}
Save your place:
{{link}}

The LinearBits team`,
	},
	{
		ID:        "practice-challenge",
		Label:     "Practice challenge",
		Badge:     "Challenge",
		Subject:   "{{challenge}} starts on {{start_date}}",
		SortOrder: 550,
		BodyTemplate: `Hi there,

{{challenge}} starts on {{start_date}} and runs for {{duration}}.

How it works: {{how_it_works}}

You can join at any level. Doing a little each day matters more than doing it fast.

Join in:
{{link}}

The LinearBits team`,
	},
	{
		ID:        "feedback-request",
		Label:     "Feedback request",
		Badge:     "Research",
		Subject:   "How is {{feature}} working for you?",
		SortOrder: 560,
		BodyTemplate: `Hi there,

We are deciding what to do next with {{feature}}, and we would like to hear from people who use it.

There are {{question_count}} short questions. They take about {{duration}}.

Answer them here:
{{link}}

We read every answer. Thank you for your time.

The LinearBits team`,
	},
	{
		ID:        "beta-invite",
		Label:     "Beta invite",
		Badge:     "Beta",
		Subject:   "Help us test {{feature}}",
		SortOrder: 570,
		BodyTemplate: `Hi there,

We are testing {{feature}} and looking for people to try it before everyone else.

What it does: {{what_it_does}}

It is not finished, so you may find rough edges. Tell us what breaks and what gets in your way.

Sign up by {{reply_by}}:
{{link}}

The LinearBits team`,
	},
	{
		ID:        "maintenance-notice",
		Label:     "Planned maintenance",
		Badge:     "Service",
		Subject:   "Planned maintenance on {{maintenance_date}}",
		SortOrder: 580,
		BodyTemplate: `Hi there,

LinearBits will be down for planned maintenance on {{maintenance_date}}.

Starts: {{start_time}} ({{time_zone}})
Expected to last: {{duration}}

What this means for you: {{impact}}

Please finish and save open work before it starts. We are sorry for the interruption.

The LinearBits team`,
	},
	{
		ID:        "incident-follow-up",
		Label:     "Incident follow-up",
		Badge:     "Service",
		Subject:   "What went wrong on {{incident_date}}",
		SortOrder: 590,
		BodyTemplate: `Hi there,

On {{incident_date}}, {{what_happened}}

Why it happened: {{cause}}

What we did: {{fix}}

{{#if next_step}}
What we will do next: {{next_step}}

{{/if}}
We are sorry for the trouble. If something still looks wrong, tell us from the Feedback button in the app.

The LinearBits team`,
	},
	{
		ID:        "policy-change",
		Label:     "Policy or price change",
		Badge:     "Account",
		Subject:   "A change to {{policy}} from {{effective_date}}",
		SortOrder: 600,
		BodyTemplate: `Hi there,

We are changing {{policy}}. The change starts on {{effective_date}}.

What is different: {{what_changes}}

What you need to do: {{action_needed}}

Read the full details:
{{link}}

The LinearBits team`,
	},
	{
		ID:        "feature-retirement",
		Label:     "Retiring a feature",
		Badge:     "Account",
		Subject:   "{{feature}} is going away on {{end_date}}",
		SortOrder: 610,
		BodyTemplate: `Hi there,

We are removing {{feature}} on {{end_date}}.

Why: {{reason}}

{{#if replacement}}
What to use instead: {{replacement}}

{{/if}}
What happens to your work: {{data_plan}}

Until that day, everything works as it does now.

The LinearBits team`,
	},
	{
		ID:        "app-version",
		Label:     "App or extension release",
		Badge:     "Release",
		Subject:   "{{app}} {{version}} is ready",
		SortOrder: 620,
		BodyTemplate: `Hi there,

Version {{version}} of {{app}} is ready.

What is new:

- {{change_one}}
- {{change_two}}

Get the update:
{{link}}

The LinearBits team`,
	},
}

type productUpdateStarterInput struct {
	Label        string `json:"label"`
	Badge        string `json:"badge"`
	Subject      string `json:"subject"`
	BodyTemplate string `json:"bodyTemplate"`
	SortOrder    *int   `json:"sortOrder"`
}

type productUpdateStartersResponse struct {
	AppURL   string                 `json:"appUrl"`
	Starters []productUpdateStarter `json:"starters"`
	// Library holds the built-in starters that are not stored under the same id.
	Library []productUpdateStarter `json:"library"`
}

func (h *Handler) registerProductUpdateStarterRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/engagement/product-updates/starters", h.handleListProductUpdateStarters)
	mux.HandleFunc("PUT /api/admin/engagement/product-updates/starters/{id}", h.handleUpsertProductUpdateStarter)
	mux.HandleFunc("DELETE /api/admin/engagement/product-updates/starters/{id}", h.handleDeleteProductUpdateStarter)
}

func configuredStarterAppURL() string {
	return strings.TrimRight(strings.TrimSpace(config.LoadOrigins().AppURL), "/")
}

func resolveStarterBody(template, appURL string) string {
	if appURL == "" {
		return template
	}
	return strings.ReplaceAll(template, starterAppURLToken, appURL)
}

func productUpdateLibrary(stored []productUpdateStarter, appURL string) []productUpdateStarter {
	taken := make(map[string]bool, len(stored))
	for _, starter := range stored {
		taken[starter.ID] = true
	}
	library := make([]productUpdateStarter, 0, len(builtInProductUpdateStarters))
	for _, starter := range builtInProductUpdateStarters {
		if taken[starter.ID] {
			continue
		}
		starter.Body = resolveStarterBody(starter.BodyTemplate, appURL)
		library = append(library, starter)
	}
	return library
}

// validProductUpdateStarter trims the input and says what is wrong with it, or
// "" when it can be saved.
func validProductUpdateStarter(id string, in productUpdateStarterInput) (productUpdateStarterInput, string) {
	if !productUpdateStarterIDPattern.MatchString(id) {
		return in, "starter id must be lowercase letters, digits, - or _ (at most 80)"
	}
	in.Label = strings.TrimSpace(in.Label)
	in.Badge = strings.TrimSpace(in.Badge)
	in.Subject = strings.TrimSpace(in.Subject)
	in.BodyTemplate = strings.TrimSpace(in.BodyTemplate)
	if utf8.RuneCountInString(in.Label) == 0 || utf8.RuneCountInString(in.Label) > 80 {
		return in, "label must be 1 to 80 characters"
	}
	if utf8.RuneCountInString(in.Badge) == 0 || utf8.RuneCountInString(in.Badge) > 40 {
		return in, "badge must be 1 to 40 characters"
	}
	if utf8.RuneCountInString(in.Subject) == 0 || utf8.RuneCountInString(in.Subject) > 240 || strings.ContainsAny(in.Subject, "\r\n") {
		return in, "subject must be one line of 1 to 240 characters"
	}
	if utf8.RuneCountInString(in.BodyTemplate) < 10 || utf8.RuneCountInString(in.BodyTemplate) > 8000 {
		return in, "body must be 10 to 8000 characters"
	}
	if in.SortOrder != nil && (*in.SortOrder < 0 || *in.SortOrder > 10_000) {
		return in, "sort order must be 0 to 10000"
	}
	return in, ""
}

func (h *Handler) handleListProductUpdateStarters(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner); !ok {
		return
	}
	if !h.productUpdateStarters.available() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	appURL := configuredStarterAppURL()
	starters, err := h.productUpdateStarters.list(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	for i := range starters {
		starters[i].Body = resolveStarterBody(starters[i].BodyTemplate, appURL)
	}
	out := productUpdateStartersResponse{
		AppURL:   appURL,
		Starters: starters,
		Library:  productUpdateLibrary(starters, appURL),
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *Handler) handleUpsertProductUpdateStarter(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner)
	if !ok {
		return
	}
	if !sameOriginEngagement(r) {
		httputil.WriteErr(w, http.StatusForbidden, "same-origin request required")
		return
	}
	if !h.productUpdateStarters.available() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	var in productUpdateStarterInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter template")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter template")
		return
	}
	in, fault := validProductUpdateStarter(id, in)
	if fault != "" {
		httputil.WriteErr(w, http.StatusBadRequest, fault)
		return
	}
	sortOrder := 100
	if in.SortOrder != nil {
		sortOrder = *in.SortOrder
	}
	stored, err := h.productUpdateStarters.upsert(r.Context(), actor, audit.RequestMetaFromRequest(r), id, in, sortOrder)
	if err != nil {
		writeProductUpdateStarterError(w, err)
		return
	}
	stored.Body = resolveStarterBody(stored.BodyTemplate, configuredStarterAppURL())
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, stored)
}

func (h *Handler) handleDeleteProductUpdateStarter(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner)
	if !ok {
		return
	}
	if !sameOriginEngagement(r) {
		httputil.WriteErr(w, http.StatusForbidden, "same-origin request required")
		return
	}
	if !h.productUpdateStarters.available() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if !productUpdateStarterIDPattern.MatchString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter id")
		return
	}
	deleted, err := h.productUpdateStarters.delete(r.Context(), actor, audit.RequestMetaFromRequest(r), id)
	if err != nil {
		writeProductUpdateStarterError(w, err)
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "starter not found")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"deleted": true})
}

func writeProductUpdateStarterError(w http.ResponseWriter, err error) {
	if errors.Is(err, errProductUpdateStarterAudit) {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "starter audit failed")
		return
	}
	httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
}
