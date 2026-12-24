package mail

import (
	"context"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// The inbox gate: rules every sample in the catalog must pass, because a
// client rejects or mangles mail that breaks them and nobody sees it happen.

// Gmail clips a message whose HTML passes 102 KB behind "[Message clipped]",
// hiding the footer and its unsubscribe link. Stay well under.
const gmailClipBudget = 90 * 1024

type renderedSample struct {
	kind, id, html string
}

func allSamples(t *testing.T) []renderedSample {
	t.Helper()
	var out []renderedSample
	for _, spec := range Templates() {
		page, err := RenderTemplateSample(spec.ID)
		if err != nil {
			t.Fatalf("template %s: %v", spec.ID, err)
		}
		out = append(out, renderedSample{"template", spec.ID, page})
	}
	for _, spec := range Messages() {
		page, err := RenderMessageSample(spec.ID)
		if err != nil {
			t.Fatalf("message %s: %v", spec.ID, err)
		}
		out = append(out, renderedSample{"message", spec.ID, page})
	}
	return out
}

var (
	imgTag      = regexp.MustCompile(`(?i)<img\b[^>]*>`)
	hrefAttr    = regexp.MustCompile(`(?i)\bhref="([^"]*)"`)
	srcAttr     = regexp.MustCompile(`(?i)\bsrc="([^"]*)"`)
	preheaderRe = regexp.MustCompile(`<div style="display:none[^"]*">([^<&]+)`)
)

func TestEverySampleFitsTheInbox(t *testing.T) {
	for _, s := range allSamples(t) {
		name := s.kind + " " + s.id
		if n := len(s.html); n > gmailClipBudget {
			t.Errorf("%s is %d bytes; Gmail clips past 102 KB (budget %d)", name, n, gmailClipBudget)
		}
		if strings.Contains(s.html, "<svg") {
			t.Errorf("%s inlines <svg>, which Gmail and Outlook strip", name)
		}
		for _, marker := range []string{"data-lb-", "{{", "}}", "[[MARK]]", "[[POSTAL]]", "ZgotmplZ"} {
			if strings.Contains(s.html, marker) {
				t.Errorf("%s leaks %q into the sent HTML", name, marker)
			}
		}
		if m := preheaderRe.FindStringSubmatch(s.html); !isCandidateSample(s.id) && (m == nil || strings.TrimSpace(m[1]) == "") {
			t.Errorf("%s has no preheader text", name)
		}
		for _, img := range imgTag.FindAllString(s.html, -1) {
			if !strings.Contains(img, `alt="`) {
				t.Errorf("%s has an image without alt text: %s", name, img)
			}
			if !strings.Contains(img, `width="`) || !strings.Contains(img, `height="`) {
				t.Errorf("%s has an image without fixed dimensions (Outlook renders it at native size): %s", name, img)
			}
			src := srcAttr.FindStringSubmatch(img)
			if src == nil || !strings.HasPrefix(src[1], "https://") {
				t.Errorf("%s loads an image from a non-HTTPS source: %s", name, img)
			}
		}
		for _, m := range hrefAttr.FindAllStringSubmatch(s.html, -1) {
			href := m[1]
			if !strings.HasPrefix(href, "https://") && !strings.HasPrefix(href, "mailto:") {
				t.Errorf("%s links to %q; mail links must be absolute https or mailto", name, href)
			}
		}
		text := TextFromHTML(s.html)
		if len(strings.TrimSpace(text)) < 80 {
			t.Errorf("%s produced a near-empty plain-text part: %q", name, text)
		}
		if strings.ContainsAny(text, "<>") && strings.Contains(text, "</") {
			t.Errorf("%s plain-text part still carries markup: %q", name, text)
		}
	}
}

// Mail people can opt out of must say how, in the body and the footer.
func TestOptOutStreamsCarryAnUnsubscribeLink(t *testing.T) {
	for _, spec := range Messages() {
		if !strings.Contains(spec.SourcePath, "learndrip") {
			continue
		}
		page, err := RenderMessageSample(spec.ID)
		if err != nil {
			t.Fatal(err)
		}
		if strings.Count(page, ">Unsubscribe</a>") < 2 {
			t.Errorf("drip message %s must offer Unsubscribe in the body and the footer", spec.ID)
		}
	}
}

// The art is served from web/public; a key with no file is a broken
// image in every inbox.
func TestEmailArtFilesExist(t *testing.T) {
	dir := filepath.Join("..", "..", "..", "web", "public", "assets", "email", EmailArtVersion)
	// Each raster ships beside its SVG source.
	want := []string{"mark.png", "band-city.png", "avatar-team.png"}
	for _, key := range HeroKeys() {
		want = append(want, "hero-"+key+".jpg")
		if heroAlt[key] == "" {
			t.Errorf("hero %q has no alt text", key)
		}
	}
	for _, key := range SceneKeys() {
		want = append(want, "scene-"+key+".jpg")
		if sceneAlt[key] == "" {
			t.Errorf("scene %q has no alt text", key)
		}
	}
	for _, key := range CapabilityKeys() {
		want = append(want, capabilities[key].Icon+".png")
	}
	for _, key := range GuideKeys() {
		want = append(want, "avatar-"+key+".png")
	}
	for _, l := range dockLinks {
		want = append(want, "nav-"+l.icon+".png")
	}
	for _, file := range want {
		svg := strings.TrimSuffix(strings.TrimSuffix(file, ".png"), ".jpg") + ".svg"
		for _, name := range []string{file, svg} {
			if _, err := os.Stat(filepath.Join(dir, name)); err != nil {
				t.Errorf("email art %s is missing; run npm --prefix web run build:email-art", name)
			}
		}
	}
	if len(heroAlt) != len(HeroKeys()) || len(sceneAlt) != len(SceneKeys()) || len(capabilities) != len(CapabilityKeys()) || len(guides) != len(GuideKeys()) {
		t.Error("HeroKeys/SceneKeys/CapabilityKeys/GuideKeys must list every hero, scene, capability and guide")
	}
}

func TestPlainTextPartReadsLikeTheEmail(t *testing.T) {
	out, err := NewRenderer().RenderParts(TemplateCompInvitation, CompInvitationData{
		RedeemURL: "https://linearbits.com/redeem?token=t&x=1",
		Duration:  "a free month",
		PlanName:  "Pro",
		Note:      "Enjoy <it>",
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"You have a free month of Pro, on us",
		"Claim your access (https://linearbits.com/redeem?token=t&x=1)",
		"Plan: Pro",
		"Length: a free month",
		"- Interview canvas",
		"Enjoy <it>",
		"hello@linearbits.com",
	} {
		if !strings.Contains(out.Text, want) {
			t.Errorf("text part missing %q:\n%s", want, out.Text)
		}
	}
	for _, reject := range []string{"Button not working", "&amp;", "&lt;", "<table", "lb-text"} {
		if strings.Contains(out.Text, reject) {
			t.Errorf("text part contains %q:\n%s", reject, out.Text)
		}
	}

	steps, _ := NewRenderer().RenderParts(TemplateAccountActivation, AccountActivationData{ActivateURL: "https://linearbits.com/a"})
	if !strings.Contains(steps.Text, "1. Confirm this address") {
		t.Errorf("numbered steps should read as a list in text:\n%s", steps.Text)
	}
}

func TestTextFromHTMLFindsBodyAfterNonASCIITitle(t *testing.T) {
	for _, title := range []string{"Interview with İpek İnce", "ȺȺȺȺ"} {
		page := "<html><head><title>" + title + "</title></head><body><p>Hello there</p></body></html>"
		if got := strings.TrimSpace(TextFromHTML(page)); got != "Hello there" {
			t.Errorf("title %q: text part = %q, want %q", title, got, "Hello there")
		}
	}
}

func TestRichTextBuildsListsAndLinksAfterEscaping(t *testing.T) {
	html, err := NewRenderer().Render(TemplateNotification, NotificationData{
		Title:   "Lists",
		Message: "Before.\n\n- one <b>\n- two https://linearbits.com/x.\n\n1. first\n2) second",
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"one &lt;b&gt;</td>",
		`href="https://linearbits.com/x"`,
		"https://linearbits.com/x</a>.",
		"first</td>",
		"second</td>",
		">1.</span>",
		">2.</span>",
	} {
		if !strings.Contains(html, want) {
			t.Errorf("rich text missing %q", want)
		}
	}
	if strings.Contains(html, "<b>") {
		t.Error("list items must be escaped")
	}
}

func TestOutlookButtonKeepsURLFiltering(t *testing.T) {
	html, err := NewRenderer().Render(TemplatePasswordReset, PasswordResetData{ResetURL: "javascript:alert(1)"})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(html, `href="javascript:`) || !strings.Contains(html, `<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="#ZgotmplZ"`) {
		t.Fatal("an unsafe URL reached the Outlook VML button unfiltered")
	}
	ok, err := NewRenderer().Render(TemplatePasswordReset, PasswordResetData{ResetURL: "https://linearbits.com/r?a=1&b=2"})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(ok, `<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="https://linearbits.com/r?a=1&amp;b=2"`) {
		t.Error("the VML button should carry the escaped reset URL")
	}
	if !strings.Contains(ok, ">Reset password</center>") {
		t.Error("the VML button should carry its label")
	}
}

func TestNotificationRichBlocks(t *testing.T) {
	html, err := NewRenderer().Render(TemplateNotification, NotificationData{
		Label:          "Billing",
		Tone:           "warning",
		Title:          "Payment needs attention",
		Message:        "Body.",
		Stats:          []Stat{{Value: "$17", Label: "Due"}, {Value: "", Label: "Skipped"}},
		Highlights:     []string{"Access stays on <for now>"},
		Steps:          []Step{{Title: "Update card", Body: "On the billing page."}},
		CalloutTitle:   "Heads up",
		CalloutBody:    "Retry on Sept 4.",
		SecondaryURL:   "https://linearbits.com/help",
		Capabilities:   []string{"nope", CapabilitySandbox, CapabilitySandbox},
		PreferencesURL: "https://linearbits.com/settings/email",
		Reason:         "Because <reasons>.",
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"hero-alert.jpg", colorWarnText, ">$17</p>", ">Due</p>",
		"Access stays on &lt;for now&gt;", ">Next steps</p>", "Update card",
		"Heads up", ">Learn more</a>", "Code in the browser", "cap-sandbox.png",
		">Manage email preferences</a>", "Because &lt;reasons&gt;.",
	} {
		if !strings.Contains(html, want) {
			t.Errorf("rich notification missing %q", want)
		}
	}
	if strings.Contains(html, "Skipped") {
		t.Error("a stat with no value must be dropped")
	}
	if strings.Count(html, "cap-sandbox.png") != 1 {
		t.Error("capabilities must be de-duplicated")
	}
}

func TestNotificationHeroChoice(t *testing.T) {
	cases := []struct{ hero, label, tone, want string }{
		{"", "Billing", "", HeroBilling},
		{"", "Billing", "warning", HeroAlert},
		{"", "Support", "", HeroSupport},
		{"", "Learn", "", HeroLearn},
		{"", "Something", "", HeroUpdate},
		{HeroGift, "Billing", "", HeroGift},
		{HeroNone, "Billing", "", ""},
		{"not-a-hero", "Billing", "", ""},
	}
	for _, c := range cases {
		if got := notificationHero(c.hero, c.label, c.tone); got != c.want {
			t.Errorf("notificationHero(%q,%q,%q) = %q, want %q", c.hero, c.label, c.tone, got, c.want)
		}
	}
}

func TestCapabilityGridIsBounded(t *testing.T) {
	if got := resolveCapabilities(append(CapabilityKeys(), "x")); len(got) != 6 {
		t.Fatalf("capability grid = %d tiles, want at most 6", len(got))
	}
	if got := resolveCapabilities(nil); len(got) != 0 {
		t.Fatal("no keys must mean no grid")
	}
}

func TestAssetBaseURLAcceptsOnlySafeOrigins(t *testing.T) {
	t.Cleanup(func() { assetBaseURL.Store(defaultAssetBaseURL) })
	for _, bad := range []string{"", "http://example.com", "/relative", "https://x.com\" onerror=\"", "javascript:alert(1)", "https://user@x.com", "http://localhost.evil.com"} {
		if SetAssetBaseURL(bad) {
			t.Errorf("SetAssetBaseURL(%q) accepted an unsafe origin", bad)
		}
	}
	if heroURL(HeroCode) != defaultAssetBaseURL+"/assets/email/"+EmailArtVersion+"/hero-code.jpg" {
		t.Errorf("rejected origins must leave the default in place, got %s", heroURL(HeroCode))
	}
	if !SetAssetBaseURL("https://linearbits.com/learn/?x=1") || heroURL(HeroCode) != "https://linearbits.com/assets/email/"+EmailArtVersion+"/hero-code.jpg" {
		t.Errorf("an app URL with a path must reduce to its origin, got %s", heroURL(HeroCode))
	}
	for _, good := range []string{"https://dev.linearbits.com/", "http://localhost:5173", "http://127.0.0.1:8765"} {
		if !SetAssetBaseURL(good) {
			t.Errorf("SetAssetBaseURL(%q) rejected a valid origin", good)
		}
	}
	page, err := NewRenderer().Render(TemplatePasswordReset, PasswordResetData{ResetURL: "https://linearbits.com/r"})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(page, `src="http://127.0.0.1:8765/assets/email/`+EmailArtVersion+`/hero-security.jpg"`) {
		t.Error("templates must resolve art against the configured origin at render time")
	}
}

func TestEnvironmentConfiguresPublicMailFooter(t *testing.T) {
	previousSite := currentSiteBaseURL()
	previousAsset := currentAssetBaseURL()
	previousPostal := currentPostalAddress()
	t.Cleanup(func() {
		SetSiteBaseURL(previousSite)
		SetAssetBaseURL(previousAsset)
		SetPostalAddress(previousPostal)
	})
	t.Setenv("APP_URL", "https://learn.example.test")
	t.Setenv("RESEND_API_KEY", "")
	t.Setenv("SMTP_HOST", "")
	t.Setenv("MAIL_OPERATOR_NAME", "Practice & Recall <Learning>")
	t.Setenv("MAIL_SUPPORT_EMAIL", "help+learn@example.test")
	service := NewFromEnv()

	body, err := service.renderer.RenderParts(TemplatePasswordReset, PasswordResetData{})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"Practice &amp; Recall &lt;Learning&gt;", "mailto:help+learn@example.test", "https://learn.example.test/help"} {
		if !strings.Contains(body.HTML, want) {
			t.Errorf("configured HTML footer is missing %q", want)
		}
	}
	if text := plainTextPart("Account update", "Content", service.renderer.footer); !strings.Contains(text, "help+learn@example.test") {
		t.Errorf("plain text footer misses the configured support email: %s", text)
	}

	t.Setenv("MAIL_OPERATOR_NAME", "")
	t.Setenv("MAIL_SUPPORT_EMAIL", "invalid address")
	body, err = NewFromEnv().renderer.RenderParts(TemplatePasswordReset, PasswordResetData{})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body.HTML, "hello@linearbits.com") || strings.Contains(body.HTML, "Linear Bits LLC") || strings.Contains(body.HTML, "mailto:") {
		t.Fatal("unconfigured fork prints a support email or operator credit")
	}
}

func TestPostalAddressPrintsInEveryFooter(t *testing.T) {
	t.Cleanup(func() { SetPostalAddress("") })
	SetPostalAddress("Linear Bits LLC,\n 1 Main St <Suite 2>")
	page, err := NewRenderer().Render(TemplateNotification, NotificationData{Title: "x", Message: "y"})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(page, "Linear Bits LLC, 1 Main St &lt;Suite 2&gt;") {
		t.Error("the postal address must print once, escaped and on one line")
	}
	if !strings.Contains(WrapPlainText("t", "b"), "1 Main St &lt;Suite 2&gt;") {
		t.Error("plaintext mail must carry the postal address too")
	}
}

// capturingDeliverer records what the service hands a rich transport.
type capturingDeliverer struct{ got []Message }

func (*capturingDeliverer) Available() bool { return true }
func (*capturingDeliverer) Send(context.Context, string, string, string) error {
	panic("a rich transport must receive SendMessage")
}
func (c *capturingDeliverer) SendMessage(_ context.Context, m Message) error {
	c.got = append(c.got, m)
	return nil
}

func TestSendsCarryTextPartAndOneClickUnsubscribe(t *testing.T) {
	sender := &capturingDeliverer{}
	svc := NewService(sender, Config{})
	ctx := context.Background()

	if err := svc.SendNotification(ctx, "a@example.com", NotificationData{
		Title: "Day seven", Message: "Hello.", UnsubscribeURL: "https://linearbits.com/api/learning-drip/unsubscribe?token=t",
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendNotification(ctx, "a@example.com", NotificationData{
		Title: "Dev link", Message: "Hello.", UnsubscribeURL: "http://localhost:8080/api/learning-drip/unsubscribe?token=t",
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendPasswordReset(ctx, "a@example.com", PasswordResetData{ResetURL: "https://linearbits.com/r"}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendPlain(ctx, "ops@example.com", "Alert", "Something happened."); err != nil {
		t.Fatal(err)
	}
	if len(sender.got) != 4 {
		t.Fatalf("sent %d messages, want 4", len(sender.got))
	}
	if got := sender.got[0].ListUnsubscribeURL; got != "https://linearbits.com/api/learning-drip/unsubscribe?token=t" {
		t.Errorf("opt-out notification List-Unsubscribe = %q", got)
	}
	if sender.got[1].ListUnsubscribeURL != "" {
		t.Error("a non-HTTPS unsubscribe link must not ride the header")
	}
	if sender.got[2].ListUnsubscribeURL != "" {
		t.Error("transactional mail must not carry List-Unsubscribe")
	}
	for i, m := range sender.got {
		if strings.TrimSpace(m.Text) == "" || strings.Contains(m.Text, "<table") {
			t.Errorf("message %d has no clean text part: %q", i, m.Text)
		}
	}
	if !strings.HasPrefix(sender.got[3].Text, "Alert\n\nSomething happened.") {
		t.Errorf("SendPlain should send its own plaintext as the text part, got %q", sender.got[3].Text)
	}
}

func TestSMTPMessageIsWellFormedMIME(t *testing.T) {
	long := strings.Repeat("x", 3000)
	msg, err := buildSMTPMessage("LinearBits <hello@linearbits.com>", "to@example.com", "Résumé — ready", "<p>"+long+"</p>", "Text "+long, "", "")
	if err != nil {
		t.Fatal(err)
	}
	head, body, _ := strings.Cut(msg, "\r\n\r\n")
	for _, want := range []string{
		"Subject: =?utf-8?q?R=C3=A9sum=C3=A9_=E2=80=94_ready?=",
		"Date: ",
		"Message-ID: <",
		"@linearbits.com>",
		"Content-Type: multipart/alternative; boundary=",
	} {
		if !strings.Contains(head, want) {
			t.Errorf("SMTP header block missing %q:\n%s", want, head)
		}
	}
	if !strings.Contains(body, "Content-Type: text/plain; charset=UTF-8") || !strings.Contains(body, "Content-Type: text/html; charset=UTF-8") {
		t.Error("SMTP body must carry both alternatives")
	}
	if strings.Index(body, "text/plain") > strings.Index(body, "text/html") {
		t.Error("text/plain must come first: clients show the last alternative they support")
	}
	for _, line := range strings.Split(msg, "\r\n") {
		if len(line) > 998 {
			t.Fatalf("SMTP line of %d octets breaks RFC 5322's 998 limit", len(line))
		}
	}
}

// Mail from a development deploy must never send its reader to production:
// every link the shell prints, and every sample link, follows the app origin.
func TestLinksFollowTheDeployOrigin(t *testing.T) {
	const dev = "https://learn-dev.linearbits.com"
	t.Cleanup(func() {
		siteBaseURL.Store(defaultAssetBaseURL)
		assetBaseURL.Store(defaultAssetBaseURL)
	})
	if !SetSiteBaseURL(dev+"/learn") || !SetAssetBaseURL(dev) {
		t.Fatal("the development origin must be accepted")
	}
	prodHref := regexp.MustCompile(`(?:href|src)="https://linearbits\.com[/"]`)

	pages := map[string]string{"plaintext": WrapPlainText("Booking", "Hello.")}
	for _, s := range allSamples(t) {
		pages[s.kind+" "+s.id] = s.html
	}
	for name, page := range pages {
		if m := prodHref.FindString(page); m != "" {
			t.Errorf("%s still links to production on a development deploy: %s", name, m)
		}
		if isCandidateSample(strings.TrimPrefix(strings.TrimPrefix(name, "message "), "template ")) {
			continue
		}
		if !strings.Contains(page, `href="`+dev+`/help"`) || !strings.Contains(page, `<a href="`+dev+`"`) {
			t.Errorf("%s: the logo and Help center links must use the deploy origin", name)
		}
	}
	welcome := pages["message welcome"]
	if !strings.Contains(welcome, `href="`+dev+`/learn/memory/rooms?utm_source=email`) {
		t.Error("sample action links must be rebased onto the deploy origin for test sends")
	}
	if !strings.Contains(plainTextPart("t", "b", referenceMailFooter), dev+"/help") {
		t.Error("the plain-text footer must link to this deploy's help center")
	}
}

// APP_URL is the origin billing, feedback and OAuth use. Development's
// APP_BASE_URL has pointed at the raw Railway host, where the session cookie
// and Google sign-in do not work, so it must lose to APP_URL.
func TestConfigTakesTheAppOriginFromAppURL(t *testing.T) {
	t.Setenv("APP_BASE_URL", "https://linear-pad-learning-hub-development.up.railway.app")
	t.Setenv("APP_URL", "https://learn-dev.linearbits.com/")
	t.Setenv("PUBLIC_APP_URL", "")
	t.Setenv("MAIL_ASSET_BASE_URL", "")
	cfg := ConfigFromEnv()
	if cfg.AppBaseURL != "https://learn-dev.linearbits.com" {
		t.Errorf("AppBaseURL = %q, want the APP_URL origin", cfg.AppBaseURL)
	}
	if cfg.AssetBaseURL != "https://learn-dev.linearbits.com/" {
		t.Errorf("AssetBaseURL = %q, want APP_URL", cfg.AssetBaseURL)
	}
	t.Setenv("APP_URL", "")
	if got := ConfigFromEnv().AppBaseURL; got != "https://linear-pad-learning-hub-development.up.railway.app" {
		t.Errorf("APP_BASE_URL must remain the last fallback, got %q", got)
	}
}

func TestSendPlainReplyToAnswersTheVisitor(t *testing.T) {
	ctx := context.Background()
	sender := &capturingDeliverer{}
	svc := NewService(sender, Config{})
	if err := svc.SendPlainReplyTo(ctx, "ops@example.com", "Contact form: sales", "Hi.", `"Ada" <ada@example.com>`); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendPlainReplyTo(ctx, "ops@example.com", "Contact form: sales", "Hi.", "ada@example.com\r\nBcc: x@example.com"); err != nil {
		t.Fatal(err)
	}
	if len(sender.got) != 2 {
		t.Fatalf("sent %d messages, want 2 (a bad reply-to must not drop the alert)", len(sender.got))
	}
	if sender.got[0].ReplyTo != "ada@example.com" {
		t.Errorf("reply-to = %q, want the bare visitor address", sender.got[0].ReplyTo)
	}
	if sender.got[1].ReplyTo != "" {
		t.Errorf("an injected reply-to was kept: %q", sender.got[1].ReplyTo)
	}
}

func isCandidateSample(id string) bool {
	if id == TemplateCandidateLetter {
		return true
	}
	for _, spec := range Messages() {
		if spec.ID == id {
			return spec.TemplateID == TemplateCandidateLetter
		}
	}
	return false
}
