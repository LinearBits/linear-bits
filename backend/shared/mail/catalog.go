package mail

import (
	"fmt"
	"sort"
	"strings"
)

// The self-describing catalog of outbound transactional mail.
//
// It lives beside templates.go on purpose. The admin console needs to answer
// "what does the system send, to whom, saying what?", and every previous
// attempt at that answer was a hand-maintained list somewhere else that drifted
// the first time a template changed. Here a new template that is not described
// — or a description of a template that no longer exists — fails
// TestCatalogCoversEveryTemplate rather than quietly showing an operator a
// registry that is a version behind.
//
// Two levels are described, because the system has two:
//
//   - Template — a compiled html/template in `templates`.
//   - Message  — a concrete thing the product actually sends. Most messages ride
//     the generic `notification` template with a Title/Message composed at the
//     call site, so listing only templates would report "we send notifications"
//     when what we actually send is a welcome, a trial warning, a dunning
//     notice, a cancellation confirmation and a support reply.

// TemplateCategory groups templates and messages for the console.
type TemplateCategory string

const (
	CategorySecurity     TemplateCategory = "security"
	CategoryAccount      TemplateCategory = "account"
	CategoryBilling      TemplateCategory = "billing"
	CategorySupport      TemplateCategory = "support"
	CategoryNotification TemplateCategory = "notification"
	CategoryGrowth       TemplateCategory = "growth"
	CategoryJobs         TemplateCategory = "jobs"
	CategoryInternal     TemplateCategory = "internal"
)

// TemplateVariable is one field of a template's data struct.
type TemplateVariable struct {
	Name string `json:"name"`
	Type string `json:"type"`
	// Description says what the value is for, in operator language.
	Description string `json:"description"`
	// Required is false for a variable the template guards with {{if}}.
	Required bool `json:"required"`
}

// TemplateSpec describes one compiled template.
type TemplateSpec struct {
	ID          string           `json:"id"`
	Name        string           `json:"name"`
	Category    TemplateCategory `json:"category"`
	Description string           `json:"description"`
	// DataType is the Go struct callers pass, for anyone reading the source.
	DataType string `json:"dataType"`
	// SourcePath is repo-relative so the console can render a jump link.
	SourcePath string             `json:"sourcePath"`
	Variables  []TemplateVariable `json:"variables"`
	// sample is rendered for the preview. Never exported directly — the
	// rendered HTML is what the console shows.
	sample any
}

// MessageSpec describes one concrete email the product sends.
type MessageSpec struct {
	ID       string           `json:"id"`
	Name     string           `json:"name"`
	Category TemplateCategory `json:"category"`
	// TemplateID is the compiled template this message renders through.
	TemplateID string `json:"templateId"`
	// Audience is who receives it: "customer" or "internal".
	Audience string `json:"audience"`
	// Trigger is the event that causes the send, in plain language.
	Trigger string `json:"trigger"`
	// Subject is the literal subject, or the rule when it is composed.
	Subject string `json:"subject"`
	// SourcePath is repo-relative, pointing at the composing call site.
	SourcePath string `json:"sourcePath"`
	// Notes carries anything an operator needs to know before assuming this
	// message goes out — a feature gate, a best-effort swallow, a config key.
	Notes string `json:"notes"`
	// sample renders the preview through TemplateID.
	sample any
}

// PlainTextMessageTemplate marks a message whose body is assembled as plain
// text at the call site and wrapped by WrapPlainText rather than rendered
// through a compiled template.
const PlainTextMessageTemplate = "__plaintext__"

var templateSpecs = []TemplateSpec{
	{
		ID:          TemplatePasswordReset,
		Name:        "Password reset",
		Category:    CategorySecurity,
		Description: "The one-time reset link sent when someone asks to recover their account, with expiry and unexpected-request guidance.",
		DataType:    "mail.PasswordResetData",
		SourcePath:  "shared/mail/templates.go",
		Variables: []TemplateVariable{
			{Name: "ResetURL", Type: "string", Description: "One-time reset link. Required — the mail is useless without it.", Required: true},
			{Name: "UserName", Type: "string", Description: "Display name for the greeting; the greeting drops the name when empty."},
			{Name: "ExpiresIn", Type: "string", Description: "Human-readable lifetime, e.g. \"1 hour\". The expiry sentence is omitted when empty."},
		},
		sample: PasswordResetData{
			ResetURL:  "https://linearbits.com/reset-password?token=sample-token",
			UserName:  "Ada",
			ExpiresIn: "1 hour",
		},
	},
	{
		ID:          TemplateAccountActivation,
		Name:        "Account activation",
		Category:    CategoryAccount,
		Description: "Sent on password sign-up so a new account can prove it owns the address it registered. Carries a one-time activation link.",
		DataType:    "mail.AccountActivationData",
		SourcePath:  "shared/mail/templates.go",
		Variables: []TemplateVariable{
			{Name: "ActivateURL", Type: "string", Description: "One-time activation link. Required — the mail is useless without it.", Required: true},
			{Name: "UserName", Type: "string", Description: "Display name for the greeting; the greeting drops the name when empty."},
			{Name: "ExpiresIn", Type: "string", Description: "Human-readable lifetime, e.g. \"48 hours\". The expiry sentence is omitted when empty."},
		},
		sample: AccountActivationData{
			ActivateURL: "https://linearbits.com/activate?token=sample-token",
			UserName:    "Ada",
			ExpiresIn:   "48 hours",
		},
	},
	{
		ID:          TemplateCompInvitation,
		Name:        "Free subscription invitation",
		Category:    CategoryBilling,
		Description: "Sent when an owner gifts free access to an address with no account yet. Carries a one-time redemption link the recipient claims after signing in.",
		DataType:    "mail.CompInvitationData",
		SourcePath:  "shared/mail/templates.go",
		Variables: []TemplateVariable{
			{Name: "RedeemURL", Type: "string", Description: "One-time redemption link. Required.", Required: true},
			{Name: "Duration", Type: "string", Description: "Length of the gift in words, e.g. \"a free month\".", Required: true},
			{Name: "PlanName", Type: "string", Description: "Plan being gifted, e.g. \"Pro\".", Required: true},
			{Name: "Note", Type: "string", Description: "Optional personal message from the sender, quoted in a callout. Omitted when empty."},
			{Name: "ExpiresIn", Type: "string", Description: "How long the invitation stays claimable."},
		},
		sample: CompInvitationData{
			RedeemURL: "https://linearbits.com/redeem?token=sample-token",
			Duration:  "a free month",
			PlanName:  "Pro",
			Note:      "Enjoyed your write-up on graph traversal — here is a month on us.",
			ExpiresIn: "30 days",
		},
	},
	{
		ID:          TemplateCompGranted,
		Name:        "Free subscription applied",
		Category:    CategoryBilling,
		Description: "Sent when an owner gifts free access to someone who already has an account. Nothing to claim — the mail tells them it is already active and when it ends.",
		DataType:    "mail.CompGrantedData",
		SourcePath:  "shared/mail/templates.go",
		Variables: []TemplateVariable{
			{Name: "UserName", Type: "string", Description: "Display name for the greeting."},
			{Name: "Duration", Type: "string", Description: "Length of the gift in words, e.g. \"a free year\".", Required: true},
			{Name: "PlanName", Type: "string", Description: "Plan granted, e.g. \"Pro\".", Required: true},
			{Name: "Until", Type: "string", Description: "Formatted date the access runs through. The end-date sentence is omitted when empty."},
			{Name: "Note", Type: "string", Description: "Optional personal message, quoted in a callout."},
			{Name: "ActionURL", Type: "string", Description: "Where the CTA sends them — normally the learn app.", Required: true},
		},
		sample: CompGrantedData{
			UserName:  "Ada",
			Duration:  "a free year",
			PlanName:  "Pro",
			Until:     "27 August 2027",
			Note:      "Thanks for all the bug reports.",
			ActionURL: "https://linearbits.com/learn",
		},
	},
	{
		ID:          TemplateVerificationCode,
		Name:        "Verification code",
		Category:    CategorySecurity,
		Description: "A one-time numeric code, shown in a large tracking-wide block. Purpose doubles as the subject line.",
		DataType:    "mail.VerificationCodeData",
		SourcePath:  "shared/mail/templates.go",
		Variables: []TemplateVariable{
			{Name: "Code", Type: "string", Description: "The one-time code itself.", Required: true},
			{Name: "UserName", Type: "string", Description: "Display name for the greeting."},
			{Name: "ExpiresIn", Type: "string", Description: "Human-readable lifetime; the expiry clause is omitted when empty."},
			{Name: "Purpose", Type: "string", Description: "Overrides both the heading and the subject. Falls back to \"Your verification code\"."},
		},
		sample: VerificationCodeData{
			Code:      "418902",
			UserName:  "Ada",
			ExpiresIn: "10 minutes",
			Purpose:   "Confirm your email",
		},
	},
	{
		ID:          TemplateNotification,
		Name:        "Notification",
		Category:    CategoryNotification,
		Description: "The generic carrier. Most product mail is a Title/Message composed at the call site and rendered through this one template — see the messages that reference it.",
		DataType:    "mail.NotificationData",
		SourcePath:  "shared/mail/templates.go",
		Variables: []TemplateVariable{
			{Name: "Label", Type: "string", Description: "Short context label above the heading, such as Billing or Support. Falls back to Update."},
			{Name: "Preheader", Type: "string", Description: "Hidden inbox preview snippet shown beside the subject line. Falls back to Title."},
			{Name: "Title", Type: "string", Description: "Heading, and the subject line unless the caller overrides it.", Required: true},
			{Name: "Message", Type: "string", Description: "Body copy. A blank line starts a paragraph, a single newline is a line break, a block of \"- \" or \"1. \" lines becomes a list, and http(s) URLs become links. The value is escaped first — it may not carry markup.", Required: true},
			{Name: "ActionURL", Type: "string", Description: "Button target. The whole button is omitted when empty."},
			{Name: "ActionText", Type: "string", Description: "Button label. Falls back to \"View details\"."},
			{Name: "UnsubscribeURL", Type: "string", Description: "Adds an unsubscribe line and footer link, plus the RFC 8058 one-click List-Unsubscribe headers. Set only on streams the recipient can opt out of, and only with an HTTPS URL that accepts a POST."},
			{Name: "Hero", Type: "string", Description: "Banner art key (security, code, welcome, gift, billing, alert, jobs, digest, support, calendar, learn, progress, update, report), or \"none\". Empty picks one from Label and Tone. The banner also sets the header breadcrumb, the default signature, and whether the app dock shows (security, code, billing and alert mail leave it out)."},
			{Name: "Tone", Type: "string", Description: "success, warning or danger colors the label and the callout. Empty is the neutral brand teal."},
			{Name: "Stats", Type: "[]mail.Stat", Description: "Up to three Value/Label figures in a row, e.g. a streak or a plan. Omitted when empty."},
			{Name: "Problems", Type: "[]PracticeProblem", Description: "Suggested problems with difficulty, summary, interview focus, and direct links."},
			{Name: "Highlights", Type: "[]string", Description: "A checklist under the message. Omitted when empty."},
			{Name: "StepsHeading", Type: "string", Description: "Heading over Steps. Falls back to \"Next steps\"."},
			{Name: "Steps", Type: "[]mail.Step", Description: "Numbered Title/Body items, such as what happens next. Omitted when empty."},
			{Name: "CalloutTitle", Type: "string", Description: "Bold lead of a tinted callout box in the Tone's color. The box is omitted when both callout fields are empty."},
			{Name: "CalloutBody", Type: "string", Description: "Body of the callout box. URLs become links."},
			{Name: "SecondaryURL", Type: "string", Description: "Target of an outlined second button under the main one. Omitted when empty."},
			{Name: "SecondaryText", Type: "string", Description: "Label of the second button. Falls back to \"Learn more\"."},
			{Name: "Capabilities", Type: "[]string", Description: "Product showcase tiles with icons, by key (memory_rooms, visual_replay, code_sandbox, spaced_review, debug_traces, bigo_city, interview_canvas, problem_dojo). At most six; unknown keys are dropped. mail.DefaultCapabilities is the standard four."},
			{Name: "PreferencesURL", Type: "string", Description: "Adds a \"Manage email preferences\" footer link."},
			{Name: "Reason", Type: "string", Description: "Footer line saying why the recipient got this mail. Falls back to a neutral service-message line."},
			{Name: "Signature", Type: "string", Description: "Who signs the card: \"team\", \"none\", or a BigO City guide (buffer, leo, link, tya, gigabyte, bruno, dex, quest, ness) with their portrait and standing line. Empty uses the LinearBits team signature."},
		},
		sample: NotificationData{
			Label:   "Progress",
			Tone:    "success",
			Title:   "Your week on LinearBits",
			Message: "Hi Ada,\n\nYou kept your streak alive and closed out two patterns this week. Here is where things stand.",
			Stats: []Stat{
				{Value: "6 days", Label: "Streak"},
				{Value: "14", Label: "Problems solved"},
				{Value: "9", Label: "Reviews due"},
			},
			Highlights: []string{
				"Two Pointers is now in long-term review",
				"Sliding Window recall improved on every attempt",
			},
			StepsHeading: "Up next",
			Steps: []Step{
				{Title: "Clear today's reviews", Body: "Nine short recall prompts, about ten minutes."},
				{Title: "Start Binary Search", Body: "Practice sorted search and explain boundary conditions."},
			},
			ActionURL:     "https://linearbits.com/learn",
			ActionText:    "Continue learning",
			SecondaryURL:  "https://linearbits.com/learn/plans",
			SecondaryText: "See your plan",
			Capabilities:  []string{CapabilityReplay, CapabilityDebug},
			Reason:        "You received this because weekly progress email is on for your account.",
		},
	},
	{
		ID:          TemplateSavedSearchDigest,
		Name:        "Saved search digest",
		Category:    CategoryJobs,
		Description: "One batched mail per saved search, listing every new match with its score. Reports how many matches the daily cap withheld, and carries its own unsubscribe.",
		DataType:    "mail.SavedSearchDigestData",
		SourcePath:  "shared/mail/templates.go",
		Variables: []TemplateVariable{
			{Name: "UserName", Type: "string", Description: "Display name for the greeting."},
			{Name: "SearchName", Type: "string", Description: "The saved search's name. Appears in the heading and the subject.", Required: true},
			{Name: "Jobs", Type: "[]mail.SavedSearchDigestItem", Description: "One card per match: Title, Company, Location, Score, PostedAt, ActionURL.", Required: true},
			{Name: "Withheld", Type: "int", Description: "Matches the daily cap trimmed. The explanatory line appears only above zero."},
			{Name: "ActionURL", Type: "string", Description: "Deep link back into the board for this search."},
			{Name: "UnsubscribeURL", Type: "string", Description: "Flips this search's cadence to off. Omitted when empty."},
		},
		sample: SavedSearchDigestData{
			UserName:   "Ada",
			SearchName: "Backend · Remote EU",
			Jobs: []SavedSearchDigestItem{
				{Title: "Senior Backend Engineer", Company: "Northwind", Location: "Remote (EU)", Score: "88%", PostedAt: "2 hours ago", ActionURL: "https://linearbits.com/jobs/sample-1"},
				{Title: "Platform Engineer", Company: "Contoso", Location: "Berlin · Hybrid", Score: "74%", PostedAt: "yesterday", ActionURL: "https://linearbits.com/jobs/sample-2"},
			},
			Withheld:       3,
			ActionURL:      "https://linearbits.com/jobs",
			UnsubscribeURL: "https://linearbits.com/jobs/alerts/unsubscribe?search=sample",
		},
	},
}

// plainTextSample previews a message whose body is composed as plain text and
// wrapped by WrapPlainText rather than rendered through a compiled template.
type plainTextSample struct {
	Title string
	Body  string
	// Hero and Label mirror the SendParams the real sender sets.
	Hero  string
	Label string
}

// cloneVariables copies a spec's variable list.
//
// The struct copy in Templates() is shallow, so without this every caller
// shares the one package-level slice: an admin request that sorted or filtered
// its Variables in place would rewrite the catalog for every later request in
// the process. Nothing does that today, which is exactly why it would be found
// late.
func cloneVariables(in []TemplateVariable) []TemplateVariable {
	if in == nil {
		return nil
	}
	out := make([]TemplateVariable, len(in))
	copy(out, in)
	return out
}

// Templates returns every compiled template, sorted by id.
func Templates() []TemplateSpec {
	out := make([]TemplateSpec, len(templateSpecs))
	copy(out, templateSpecs)
	for i := range out {
		out[i].Variables = cloneVariables(out[i].Variables)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out
}

// Messages returns every concrete message the product sends, sorted by id.
func Messages() []MessageSpec {
	out := make([]MessageSpec, len(messageSpecs))
	copy(out, messageSpecs)
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out
}

// sampleOrigin is the origin sample data is written against. Rendered samples
// are rebased onto this deploy's app origin, so a test send from development
// links to development.
const sampleOrigin = "https://linearbits.com"

func rebaseSample(page string, err error) (string, error) {
	if err != nil {
		return "", err
	}
	site := currentSiteBaseURL()
	if site == sampleOrigin {
		return page, nil
	}
	return strings.NewReplacer(
		sampleOrigin+"/", site+"/",
		sampleOrigin+`"`, site+`"`,
		sampleOrigin+"<", site+"<",
		sampleOrigin+")", site+")",
	).Replace(page), nil
}

// RenderTemplateSample renders a template with its catalog sample data.
func RenderTemplateSample(id string) (string, error) {
	for _, spec := range templateSpecs {
		if spec.ID == id {
			return rebaseSample(NewRenderer().Render(spec.ID, spec.sample))
		}
	}
	return "", fmt.Errorf("mail: template %q not in catalog", id)
}

// RenderMessageSample renders a message's sample through the template it uses.
// Plain-text messages are wrapped in the branded shell exactly as they ship.
func RenderMessageSample(id string) (string, error) {
	for _, spec := range messageSpecs {
		if spec.ID != id {
			continue
		}
		if spec.TemplateID == PlainTextMessageTemplate {
			sample, ok := spec.sample.(plainTextSample)
			if !ok {
				return "", fmt.Errorf("mail: message %q has no plaintext sample", id)
			}
			if spec.ID == "review_digest" {
				sample.Body = strings.Replace(sample.Body, "\n— LinearBits", PracticeSuggestionsText(sampleOrigin)+"\n— LinearBits", 1)
			}
			return rebaseSample(WrapPlainTextWith(sample.Title, sample.Body, PlainTextOptions{Hero: sample.Hero, Label: sample.Label}), nil)
		}
		return rebaseSample(NewRenderer().Render(spec.TemplateID, spec.sample))
	}
	return "", fmt.Errorf("mail: message %q not in catalog", id)
}
