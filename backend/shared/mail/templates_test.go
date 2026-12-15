package mail

import (
	stdhtml "html"
	"math"
	"strconv"
	"strings"
	"testing"
)

func TestRenderPasswordReset(t *testing.T) {
	r := NewRenderer()
	html, err := r.Render(TemplatePasswordReset, PasswordResetData{
		ResetURL:  "https://example.com/reset?token=abc",
		UserName:  "Ada",
		ExpiresIn: "1 hour",
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"Ada", "https://example.com/reset?token=abc", "1 hour", "Reset password", "Button not working?"} {
		if !strings.Contains(html, want) {
			t.Fatalf("rendered HTML missing %q", want)
		}
	}
}

func TestRenderVerificationCode(t *testing.T) {
	r := NewRenderer()
	html, err := r.Render(TemplateVerificationCode, VerificationCodeData{
		Code:     "123456",
		UserName: "Ada",
		Purpose:  "Confirm your email",
	})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(html, "123456") || !strings.Contains(html, "Confirm your email") {
		t.Fatalf("unexpected HTML: %s", html)
	}
}

func TestRenderSavedSearchDigest(t *testing.T) {
	r := NewRenderer()
	html, err := r.Render(TemplateSavedSearchDigest, SavedSearchDigestData{
		UserName:   "Ada",
		SearchName: "Staff remote",
		Jobs: []SavedSearchDigestItem{
			{
				Title:     "Staff Engineer",
				Company:   "Acme",
				Location:  "Remote",
				Score:     "88%",
				PostedAt:  "2d ago",
				ActionURL: "https://example.com/jobs/1",
			},
		},
		Withheld:       3,
		ActionURL:      "https://example.com/jobs?search=1",
		UnsubscribeURL: "https://example.com/jobs/unsubscribe?id=1",
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"Staff remote", "Staff Engineer", "88% match", "Open Linear Job",
		"Turn off email alerts", "3 more matches",
	} {
		if !strings.Contains(html, want) {
			t.Fatalf("rendered HTML missing %q", want)
		}
	}
}

func TestRenderNotificationActionText(t *testing.T) {
	r := NewRenderer()
	html, err := r.Render(TemplateNotification, NotificationData{
		Title:      "Interview booked",
		Message:    "Your mock interview is confirmed.",
		ActionURL:  "https://example.com/prep/1",
		ActionText: "Open prep",
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"Interview booked", "Open prep", colorTile2, "/assets/email/" + EmailArtVersion + "/hero-update.jpg"} {
		if !strings.Contains(html, want) {
			t.Fatalf("rendered HTML missing %q", want)
		}
	}
}

func TestSharedShellIncludesEmailClientChromeAndPreheader(t *testing.T) {
	html, err := NewRenderer().Render(TemplateNotification, NotificationData{
		Label:      "Scheduling",
		Title:      "Interview booked",
		Message:    "Your mock interview is confirmed.",
		ActionURL:  "https://example.com/prep/1",
		ActionText: "Open prep",
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"Interview booked.",
		`@media only screen and (max-width:620px)`,
		`<!--[if mso]>`,
		`name="format-detection"`,
		">Scheduling</span></p>",
		"Build technical skills, prepare for interviews",
		"Built and operated by <span",
		`name="color-scheme" content="light dark"`,
		"@media (prefers-color-scheme:dark)",
		`role="article"`,
		"v:roundrect",
		"Company &amp; services",
		"hello@linearbits.com",
		"Button not working? Copy and paste this link",
	} {
		if !strings.Contains(html, want) {
			t.Errorf("rendered shell missing %q", want)
		}
	}
	for _, marker := range []string{"{{PREHEADER}}", "{{BODY}}", "{{HERO}}", "{{FOOTER}}", "{{TITLE}}", "[[MARK]]", "[[POSTAL]]", "data-lb-"} {
		if strings.Contains(html, marker) {
			t.Fatalf("rendered shell contains an unresolved layout marker %q", marker)
		}
	}
}

func TestMSOChromeMarkersCannotBeExpandedFromCustomerCopy(t *testing.T) {
	html, err := NewRenderer().Render(TemplateNotification, NotificationData{
		Title:   msoHeadMarker,
		Message: msoOpenMarker + "\n" + msoCloseMarker,
	})
	if err != nil {
		t.Fatal(err)
	}
	for marker, chrome := range map[string]string{
		msoHeadMarker:  msoHead,
		msoOpenMarker:  msoOpen,
		msoCloseMarker: msoClose,
	} {
		if !strings.Contains(html, stdhtml.EscapeString(marker)) || strings.Contains(html, marker) {
			t.Errorf("customer marker %q was not safely escaped", marker)
		}
		if strings.Count(html, chrome) != 1 {
			t.Errorf("MSO chrome %q count = %d, want 1", marker, strings.Count(html, chrome))
		}
	}
}

func TestWrapPlainTextKeepsSentencePunctuationOutsideLinks(t *testing.T) {
	html := WrapPlainText(
		"Helpful links",
		"Read https://example.com/guide.\n\nReady to continue.\nManage: https://example.com/book/123).",
	)
	for _, want := range []string{
		`href="https://example.com/guide"`,
		`https://example.com/guide</a>.`,
		`href="https://example.com/book/123"`,
		`https://example.com/book/123</a>).`,
	} {
		if !strings.Contains(html, want) {
			t.Errorf("wrapped plaintext missing %q: %s", want, html)
		}
	}
}

// Every text color must clear WCAG AA (4.5:1) on every surface it sits on,
// in both palettes — the dark one is what Apple Mail and Outlook show half
// the readers.
func TestPaletteMeetsTextContrastInBothThemes(t *testing.T) {
	pairs := []struct {
		name, fg, bg string
	}{
		{"light heading on card", colorText, colorSurface},
		{"light body on card", colorMuted, colorSurface},
		{"light body on tinted box", colorMuted, colorSurfaceAlt},
		{"light faint on card", colorFaint, colorSurface},
		{"light faint on tinted box", colorFaint, colorSurfaceAlt},
		{"light faint on canvas", colorFaint, colorCanvas},
		{"light link on card", colorBrand, colorSurface},
		{"light link on canvas", colorBrand, colorCanvas},
		{"light button label", colorInk, colorTile2},
		{"light success text", colorOkText, colorOkBg},
		{"light warning text", colorWarnText, colorWarnBg},
		{"light danger text", colorBadText, colorBadBg},
		{"dark heading on card", darkText, darkSurface},
		{"dark body on card", darkMuted, darkSurface},
		{"dark body on tinted box", darkMuted, darkSurfaceAlt},
		{"dark faint on card", darkFaint, darkSurface},
		{"dark faint on tinted box", darkFaint, darkSurfaceAlt},
		{"dark faint on canvas", darkFaint, darkCanvas},
		{"dark link on card", darkBrand, darkSurface},
		{"dark button label", colorTile, colorTeal},
		{"dark success text", darkOkText, darkOkBg},
		{"dark warning text", darkWarnText, darkWarnBg},
		{"dark danger text", darkBadText, darkBadBg},
	}
	for _, p := range pairs {
		if ratio := contrastRatio(p.fg, p.bg); ratio < 4.5 {
			t.Errorf("%s: %s on %s = %.2f:1, want at least 4.5:1", p.name, p.fg, p.bg, ratio)
		}
	}
}

func contrastRatio(a, b string) float64 {
	left, right := relativeLuminance(a), relativeLuminance(b)
	if left < right {
		left, right = right, left
	}
	return (left + 0.05) / (right + 0.05)
}

func relativeLuminance(hex string) float64 {
	channels := [3]float64{}
	for i := range channels {
		value, err := strconv.ParseUint(hex[1+i*2:3+i*2], 16, 8)
		if err != nil {
			return 0
		}
		channel := float64(value) / 255
		if channel <= 0.04045 {
			channels[i] = channel / 12.92
		} else {
			channels[i] = math.Pow((channel+0.055)/1.055, 2.4)
		}
	}
	return 0.2126*channels[0] + 0.7152*channels[1] + 0.0722*channels[2]
}

func TestWrapPlainTextBuildsReadableHierarchyAndLinks(t *testing.T) {
	html := WrapPlainText(
		"Booking confirmed",
		"Your booking is confirmed for Monday at 3:00 PM.\nManage or reschedule: https://example.com/book/manage\n\n— Page context —\nApp: learn\nRoute: /learn/problem/two-sum",
	)
	for _, want := range []string{
		"Booking confirmed",
		"Your booking is confirmed for Monday at 3:00 PM.",
		"Manage or reschedule",
		`href="https://example.com/book/manage"`,
		"Page context",
		`class="lb-meta-key`,
		"/learn/problem/two-sum",
	} {
		if !strings.Contains(html, want) {
			t.Errorf("wrapped plaintext missing %q", want)
		}
	}
}

func TestWrapPlainTextEscapesBeforeAddingStructure(t *testing.T) {
	html := WrapPlainText(
		"<b>Internal</b>",
		"Name: <script>alert(1)</script>\nManage: https://example.com/path?a=1&b=<two>",
	)
	if strings.Contains(html, "<script>") || strings.Contains(html, "<b>Internal</b>") {
		t.Fatalf("wrapped plaintext rendered raw markup: %s", html)
	}
	for _, want := range []string{
		"&lt;b&gt;Internal&lt;/b&gt;",
		"&lt;script&gt;alert(1)&lt;/script&gt;",
		`href="https://example.com/path?a=1&amp;b=&lt;two&gt;"`,
	} {
		if !strings.Contains(html, want) {
			t.Errorf("wrapped plaintext missing escaped value %q", want)
		}
	}
}

func TestCTAURLRetainsTemplateURLFiltering(t *testing.T) {
	html, err := NewRenderer().Render(TemplatePasswordReset, PasswordResetData{
		ResetURL: "javascript:alert(1)",
	})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(html, `href="javascript:`) {
		t.Fatal("unsafe CTA URL rendered into an href")
	}
	if !strings.Contains(html, `href="#ZgotmplZ"`) {
		t.Fatal("expected html/template to filter an unsafe CTA URL")
	}
}

func TestNewDelivererPriority(t *testing.T) {
	resend := NewDeliverer(Config{ResendAPIKey: "re_test", From: "a@b.com", Host: "smtp.example.com"})
	if _, ok := resend.(*ResendSender); !ok {
		t.Fatalf("expected ResendSender when API key set, got %T", resend)
	}
	smtp := NewDeliverer(Config{Host: "smtp.example.com", From: "a@b.com"})
	if _, ok := smtp.(*SMTPSender); !ok {
		t.Fatalf("expected SMTPSender when only SMTP set, got %T", smtp)
	}
	noop := NewDeliverer(Config{})
	if noop.Available() {
		t.Fatal("expected noop deliverer to be unavailable")
	}
}

func TestHeaderInjectionRejected(t *testing.T) {
	s := NewResendSender("re_test", "from@example.com")
	err := s.Send(t.Context(), "evil@x.com\nBcc: victim@x.com", "hi", "<p>x</p>")
	if err == nil {
		t.Fatal("expected header injection to be rejected")
	}
}
