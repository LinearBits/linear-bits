package mail

import (
	"strings"
	"testing"
)

// The catalog is only worth anything if it cannot drift from the templates it
// describes. These tests are that guarantee: adding a template without
// describing it, or describing one that no longer compiles, fails here rather
// than showing an operator a registry that is a version behind.

func TestCatalogCoversEveryTemplate(t *testing.T) {
	described := map[string]bool{}
	for _, spec := range Templates() {
		described[spec.ID] = true
		if _, ok := templates[spec.ID]; !ok {
			t.Errorf("catalog describes template %q, which is not compiled in templates.go", spec.ID)
		}
	}
	for id := range templates {
		if !described[id] {
			t.Errorf("template %q is compiled but missing from the catalog — add a TemplateSpec for it", id)
		}
	}
}

func TestCatalogTemplateSpecsAreComplete(t *testing.T) {
	for _, spec := range Templates() {
		if strings.TrimSpace(spec.Name) == "" {
			t.Errorf("template %q has no name", spec.ID)
		}
		if strings.TrimSpace(spec.Description) == "" {
			t.Errorf("template %q has no description", spec.ID)
		}
		if strings.TrimSpace(spec.SourcePath) == "" {
			t.Errorf("template %q has no source path", spec.ID)
		}
		if len(spec.Variables) == 0 {
			t.Errorf("template %q documents no variables", spec.ID)
		}
		for _, v := range spec.Variables {
			if strings.TrimSpace(v.Name) == "" || strings.TrimSpace(v.Description) == "" {
				t.Errorf("template %q has an undocumented variable %+v", spec.ID, v)
			}
		}
	}
}

func TestCatalogMessagesReferenceRealTemplates(t *testing.T) {
	seen := map[string]bool{}
	for _, msg := range Messages() {
		if seen[msg.ID] {
			t.Errorf("duplicate message id %q", msg.ID)
		}
		seen[msg.ID] = true
		if msg.Audience != "customer" && msg.Audience != "internal" {
			t.Errorf("message %q has an unknown audience %q", msg.ID, msg.Audience)
		}
		if strings.TrimSpace(msg.Name) == "" || strings.TrimSpace(msg.TemplateID) == "" {
			t.Errorf("message %q must state both a name and a template", msg.ID)
		}
		if strings.TrimSpace(msg.Trigger) == "" || strings.TrimSpace(msg.Subject) == "" {
			t.Errorf("message %q must state both a trigger and a subject", msg.ID)
		}
		if strings.TrimSpace(msg.SourcePath) == "" {
			t.Errorf("message %q has no source path", msg.ID)
		}
		if strings.TrimSpace(msg.Notes) == "" {
			t.Errorf("message %q has no operator notes", msg.ID)
		}
		if msg.TemplateID == PlainTextMessageTemplate {
			if _, ok := msg.sample.(plainTextSample); !ok {
				t.Errorf("plaintext message %q needs a plainTextSample", msg.ID)
			}
			continue
		}
		if _, ok := templates[msg.TemplateID]; !ok {
			t.Errorf("message %q renders through template %q, which does not exist", msg.ID, msg.TemplateID)
		}
	}
}

// Every sample must actually execute. A sample whose type does not match the
// template's data struct renders as an error in the console, which is the exact
// failure this whole module exists to prevent.
func TestEveryTemplateSampleRenders(t *testing.T) {
	for _, spec := range Templates() {
		html, err := RenderTemplateSample(spec.ID)
		if err != nil {
			t.Errorf("template %q sample failed to render: %v", spec.ID, err)
			continue
		}
		if !strings.Contains(html, "<!DOCTYPE html>") {
			t.Errorf("template %q rendered without the branded shell", spec.ID)
		}
		if spec.ID == TemplateCandidateLetter {
			if strings.Contains(html, "Linear Bits LLC") {
				t.Error("candidate letter contains platform marketing")
			}
			continue
		}
		for _, want := range []string{"Linear Bits LLC", "Learning · Interviews · Careers", "Build technical skills, prepare for interviews", "https://linearbits.com/about"} {
			if !strings.Contains(html, want) {
				t.Errorf("template %q rendered without shared chrome value %q", spec.ID, want)
			}
		}
		if strings.Contains(html, "{{PREHEADER}}") || strings.Contains(html, "{{BODY}}") {
			t.Errorf("template %q left a layout marker unresolved", spec.ID)
		}
	}
}

func TestEveryMessageSampleRenders(t *testing.T) {
	for _, msg := range Messages() {
		html, err := RenderMessageSample(msg.ID)
		if err != nil {
			t.Errorf("message %q sample failed to render: %v", msg.ID, err)
			continue
		}
		if !strings.Contains(html, "<!DOCTYPE html>") {
			t.Errorf("message %q rendered without the branded shell", msg.ID)
		}
		if msg.TemplateID != TemplateCandidateLetter && !strings.Contains(html, "Linear Bits LLC") {
			t.Errorf("message %q rendered without the legal operator", msg.ID)
		}
	}
}

func TestDailyPlatformReportIsListedAndStylesSections(t *testing.T) {
	html, err := RenderMessageSample("admin_platform_daily_report")
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"LinearBits daily platform report", "Executive summary</p>", "Growth &amp; accounts</p>", "Platform health</p>"} {
		if !strings.Contains(html, want) {
			t.Errorf("daily report sample missing %q", want)
		}
	}
}

func TestWelcomeMessageUsesExactProductName(t *testing.T) {
	html, err := RenderMessageSample("welcome")
	if err != nil {
		t.Fatalf("render welcome message: %v", err)
	}
	for _, want := range []string{
		"Welcome to LinearBits",
		"Your LinearBits account has been created",
		"sign-in or verification step",
		"interviews",
		"replay algorithms visually",
		"write code in your browser",
		"practice routine",
		"Linear Job",
		"Start interview practice",
		"technical interview",
	} {
		if !strings.Contains(html, want) {
			t.Errorf("welcome message missing %q", want)
		}
	}
	if strings.Contains(html, "Linear Learn") || strings.Contains(html, "LinearBits Learn") {
		t.Errorf("welcome message uses a non-canonical product name: %s", html)
	}
}

func TestLifecycleSamplesStateOnlyKnownBillingFacts(t *testing.T) {
	for _, message := range Messages() {
		if message.ID == "billing_subscription_canceled" && message.Subject != "Your Pro subscription has ended" {
			t.Fatalf("cancellation catalog subject = %q", message.Subject)
		}
	}

	tests := []struct {
		id      string
		wants   []string
		rejects []string
	}{
		{
			id:      "billing_trial_will_end",
			wants:   []string{"scheduled to continue", "exact renewal price", "keep trial access", "Review billing details"},
			rejects: []string{"$17.00/month", "your card will be charged"},
		},
		{
			id:      "billing_payment_failed",
			wants:   []string{"Review the invoice", "current payment and access status", "account data has not been deleted", "Update payment method"},
			rejects: []string{"usually an expired card", "restores everything immediately"},
		},
		{
			id:      "billing_subscription_canceled",
			wants:   []string{"No new subscription renewals will be created", "invoice or balance already issued", "remain saved", "Review billing and access"},
			rejects: []string{"will not be billed again"},
		},
	}
	for _, tt := range tests {
		html, err := RenderMessageSample(tt.id)
		if err != nil {
			t.Fatalf("render %s: %v", tt.id, err)
		}
		for _, want := range tt.wants {
			if !strings.Contains(html, want) {
				t.Errorf("message %q missing %q", tt.id, want)
			}
		}
		for _, reject := range tt.rejects {
			if strings.Contains(html, reject) {
				t.Errorf("message %q contains misleading copy %q", tt.id, reject)
			}
		}
	}
}

func TestSupportSampleHasConversationContext(t *testing.T) {
	html, err := RenderMessageSample("support_reply")
	if err != nil {
		t.Fatalf("render support reply: %v", err)
	}
	for _, want := range []string{
		"An update from LinearBits Support",
		"Your original message",
		"Support reference: FB-2K4M",
		"Continue the conversation",
		"Thank you for helping us make LinearBits better",
	} {
		if !strings.Contains(html, want) {
			t.Errorf("support reply missing %q", want)
		}
	}
}

func TestPlainTextSamplesUseStructuredChrome(t *testing.T) {
	booking, err := RenderMessageSample("booking_confirmed")
	if err != nil {
		t.Fatalf("render booking: %v", err)
	}
	for _, want := range []string{"Manage your booking", `href="https://linearbits.com/book/manage/sample"`, ">Booking</span></p>", "Scheduling provided by LinearBits"} {
		if !strings.Contains(booking, want) {
			t.Errorf("booking preview missing %q", want)
		}
	}

	feedback, err := RenderMessageSample("feedback_report")
	if err != nil {
		t.Fatalf("render feedback report: %v", err)
	}
	for _, want := range []string{"Page context", "Reporter", `class="lb-meta-key`} {
		if !strings.Contains(feedback, want) {
			t.Errorf("feedback preview missing %q", want)
		}
	}

	review, err := RenderMessageSample("review_digest")
	if err != nil {
		t.Fatalf("render review digest: %v", err)
	}
	for _, want := range []string{"review queue is ready", "interviews", "testing edge cases", "time and space complexity", "Continue in LinearBits"} {
		if !strings.Contains(review, want) {
			t.Errorf("review preview missing %q", want)
		}
	}
}

func TestUnknownCatalogIdsAreRejected(t *testing.T) {
	if _, err := RenderTemplateSample("nope"); err == nil {
		t.Error("expected an error for an unknown template id")
	}
	if _, err := RenderMessageSample("nope"); err == nil {
		t.Error("expected an error for an unknown message id")
	}
	// A message id is not a template id and vice versa; the two namespaces
	// overlap on "password_reset", and neither lookup may fall through to the
	// other.
	if _, err := RenderTemplateSample("welcome"); err == nil {
		t.Error("a message id must not resolve as a template")
	}
	if _, err := RenderMessageSample(TemplateNotification); err == nil {
		t.Error("a bare template id must not resolve as a message")
	}
}

// The password-reset sample must not carry anything resembling a live token
// into a preview an operator may screenshot or paste into a ticket.
func TestSamplesCarryNoLiveCredentials(t *testing.T) {
	html, err := RenderMessageSample("password_reset")
	if err != nil {
		t.Fatalf("render: %v", err)
	}
	if !strings.Contains(html, "sample-token") {
		t.Error("password reset sample should use an obviously fake token")
	}
}

// Every caller of the notification template composes multi-paragraph copy with
// "\n\n". Those breaks used to be folded away by HTML whitespace collapsing, so
// the customer received one run-on block; nl2br is what fixes it and this is
// what stops it regressing.
func TestNotificationBodyKeepsParagraphBreaks(t *testing.T) {
	html, err := NewRenderer().Render(TemplateNotification, NotificationData{
		Title:   "Your trial ends soon",
		Message: "First paragraph.\n\nSecond paragraph.\nSame paragraph.",
	})
	if err != nil {
		t.Fatalf("render: %v", err)
	}
	if !strings.Contains(html, ">First paragraph.</p>") || !strings.Contains(html, ">Second paragraph.<br>Same paragraph.</p>") {
		t.Error("a blank line must start a new paragraph and a single newline must stay a line break")
	}
}

// nl2br marks its output as template.HTML, so it has to escape first — or a
// composed message could inject markup into a customer's inbox.
func TestNotificationBodyEscapesBeforeAddingBreaks(t *testing.T) {
	html, err := NewRenderer().Render(TemplateNotification, NotificationData{
		Title:   "<script>alert(1)</script>",
		Message: "hello <script>alert(2)</script>\n<b>not bold</b>",
	})
	if err != nil {
		t.Fatalf("render: %v", err)
	}
	if strings.Contains(html, "<script>") || strings.Contains(html, "<b>not bold</b>") {
		t.Fatalf("notification rendered raw markup: %s", html)
	}
	if !strings.Contains(html, "&lt;script&gt;alert(2)&lt;/script&gt;<br>&lt;b&gt;not bold&lt;/b&gt;") {
		t.Error("body should be escaped, then have its newline converted")
	}
}

// Templates() hands out a copy per call. Sharing the package's own Variables
// slice would let one request's in-place sort rewrite the catalog for every
// request after it in the process.
func TestTemplatesDoesNotShareMutableState(t *testing.T) {
	first := Templates()
	if len(first) == 0 || len(first[0].Variables) == 0 {
		t.Fatal("expected a template with variables")
	}
	original := first[0].Variables[0].Name
	first[0].Variables[0].Name = "MUTATED"

	second := Templates()
	if second[0].Variables[0].Name != original {
		t.Errorf("a caller mutated the shared catalog: got %q, want %q",
			second[0].Variables[0].Name, original)
	}
}
