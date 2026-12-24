package mail

import (
	"strings"
	"testing"
)

// Who signs, and how much shell a mail wears, follows what the mail is for.
func TestSignatureAndChromeFollowTheMail(t *testing.T) {
	render := func(name string, data any) string {
		t.Helper()
		page, err := NewRenderer().Render(name, data)
		if err != nil {
			t.Fatal(err)
		}
		return page
	}
	cases := []struct {
		name       string
		page       string
		want, deny []string
	}{
		{
			name: "password reset is signed by the team, without the dock",
			page: render(TemplatePasswordReset, PasswordResetData{ResetURL: "https://linearbits.com/r"}),
			want: []string{"avatar-team.png", "The LinearBits team", "band-city.png", "&nbsp; Account</td>"},
			deny: []string{"nav-learn.png", "avatar-buffer.png"},
		},
		{
			name: "activation is signed by the team, with the dock",
			page: render(TemplateAccountActivation, AccountActivationData{ActivateURL: "https://linearbits.com/a"}),
			want: []string{"avatar-team.png", "The LinearBits team", "nav-learn.png", "/learn/memory/rooms"},
		},
		{
			name: "a saved-search digest is signed by the team",
			page: render(TemplateSavedSearchDigest, SavedSearchDigestData{SearchName: "s", Jobs: []SavedSearchDigestItem{{Title: "Role", Company: "acme"}}}),
			want: []string{"avatar-team.png", "The LinearBits team", ">A</td>"},
		},
		{
			name: "a billing notification leaves the dock out",
			page: render(TemplateNotification, NotificationData{Label: "Billing", Title: "t", Message: "m"}),
			want: []string{"avatar-team.png", "&nbsp; Billing</td>"},
			deny: []string{"nav-learn.png"},
		},
		{
			name: "a notification can name its guide",
			page: render(TemplateNotification, NotificationData{Label: "Learn", Title: "t", Message: "m", Signature: "tya"}),
			want: []string{"avatar-tya.png", "Stack Tower"},
		},
		{
			name: "a notification can go unsigned",
			page: render(TemplateNotification, NotificationData{Title: "t", Message: "m", Signature: SignatureNone}),
			deny: []string{`class="lb-sig"`, "avatar-"},
		},
		{
			name: "a billing notification with its banner off still leaves the dock out",
			page: render(TemplateNotification, NotificationData{Label: "Billing", Hero: HeroNone, Title: "t", Message: "m"}),
			want: []string{"avatar-team.png", "band-city.png"},
			deny: []string{"nav-learn.png", "hero-"},
		},
		{
			name: "internal plain text has no band, dock or signature",
			page: WrapPlainText("Report", "Line one."),
			deny: []string{"band-city.png", "nav-learn.png", "avatar-"},
		},
	}
	for _, c := range cases {
		for _, w := range c.want {
			if !strings.Contains(c.page, w) {
				t.Errorf("%s: missing %q", c.name, w)
			}
		}
		for _, d := range c.deny {
			if strings.Contains(c.page, d) {
				t.Errorf("%s: unexpectedly contains %q", c.name, d)
			}
		}
	}
}

func TestResolveSignatureKeepsKnownKeysOnly(t *testing.T) {
	cases := []struct{ key, hero, want string }{
		{"", HeroLearn, SignatureTeam},
		{"", HeroDigest, SignatureTeam},
		{"", HeroSecurity, SignatureTeam},
		{"", "", SignatureNone},
		{" Leo ", HeroUpdate, "leo"},
		{"leo", HeroSecurity, SignatureTeam},
		{"buffer", HeroAlert, SignatureTeam},
		{"nobody", HeroLearn, SignatureTeam},
		{SignatureNone, HeroLearn, SignatureNone},
	}
	for _, c := range cases {
		if got := resolveSignature(c.key, c.hero); got != c.want {
			t.Errorf("resolveSignature(%q, %q) = %q, want %q", c.key, c.hero, got, c.want)
		}
	}
}

// Plain-text mail gets its structure from the text's own shape.
func TestPlainTextInfersActionStatsAndSignOff(t *testing.T) {
	body := "Hello,\n\nYour review queue is ready.\nDue now: 4 problems.\n\n" +
		"Continue in LinearBits:\nhttps://linearbits.com/learn\n\n" +
		"Open the map:\nhttps://linearbits.com/learn/map\n\n" +
		"About this summary\nOnly practice synced to your account is included.\n\n" +
		"— LinearBits\nYou’re receiving this because review reminders are turned on.\nTurn off review reminders:\nhttps://linearbits.com/api/unsub?token=a&b=1\n"
	page := WrapPlainTextWith("4 reviews are ready", body, PlainTextOptions{Hero: HeroLearn})
	for _, want := range []string{
		`href="https://linearbits.com/learn" style="height:48px`,
		">Continue in LinearBits</center>",
		">4 problems</p>",
		">Due now</p>",
		">About this summary</p>",
		">Review</span></p>",
		"avatar-team.png",
		"You’re receiving this because review reminders are turned on.",
		`<a class="lb-a" href="https://linearbits.com/api/unsub?token=a&amp;b=1" style="color:#0b6e64;text-decoration:underline">Turn off review reminders</a>`,
		`href="https://linearbits.com/learn/map"`,
	} {
		if !strings.Contains(page, want) {
			t.Errorf("wrapped review digest missing %q", want)
		}
	}
	if strings.Contains(page, "— LinearBits") {
		t.Error("the sign-off line must give way to the signature")
	}
	if n := strings.Count(page, "<v:roundrect"); n != 1 {
		t.Errorf("a plain-text mail gets one primary button, got %d", n)
	}
	text := TextFromHTML(page)
	for _, want := range []string{"Due now: 4 problems", "Continue in LinearBits (https://linearbits.com/learn)", "-- The LinearBits team"} {
		if !strings.Contains(text, want) {
			t.Errorf("text part missing %q:\n%s", want, text)
		}
	}

	internal := WrapPlainText("Report", "Due now: 4 problems.\nTracked: 9 problems.")
	if !strings.Contains(internal, `class="lb-meta-key`) || strings.Contains(internal, `class="lb-alt lb-stat-tile"`) {
		t.Error("internal mail keeps facts in the table rather than stat tiles")
	}
}

func TestQuotedLinesRenderAsAQuotePanel(t *testing.T) {
	html := string(richText("Your original message\n> The replay <b>freezes</b>.\n> Every time."))
	for _, want := range []string{">Your original message</p>", "The replay &lt;b&gt;freezes&lt;/b&gt;.<br>", "font-style:italic"} {
		if !strings.Contains(html, want) {
			t.Errorf("quoted block missing %q: %s", want, html)
		}
	}
	if strings.Contains(html, "&gt; The replay") {
		t.Error("the quote marker must not print in the HTML")
	}
}

// Regressions from review: plain-text inference must not misread prose, and
// must not give a stranger's link our button.
func TestPlainTextInferenceLeavesProseAlone(t *testing.T) {
	learn := PlainTextOptions{Hero: HeroLearn}
	cases := []struct {
		name, body string
		opts       PlainTextOptions
		want, deny []string
	}{
		{
			name: "a clock time is not a stat",
			body: "Thanks for booking.\nSee you at 9:00",
			opts: learn,
			want: []string{"See you at 9:00"},
			deny: []string{`class="lb-alt lb-stat-tile"`},
		},
		{
			name: "a fact in the lead keeps the block a table",
			body: "Name: Ada\nYour review is ready.\nDue: 4",
			opts: learn,
			deny: []string{`class="lb-alt lb-stat-tile"`},
		},
		{
			name: "a stranger's link stays a raw URL, not our button",
			body: "Hello,\n\nConfirm payment:\nhttps://phish.test/pay\n\nGuest notes: https://phish.test/x",
			opts: PlainTextOptions{Hero: HeroCalendar},
			want: []string{`>https://phish.test/pay</a>`, `>https://phish.test/x</a>`},
			deny: []string{"<v:roundrect"},
		},
		{
			name: "a closing name and address are not headings",
			body: "Hello,\n\nThanks\nThe LinearBits team\n\nLinear Bits LLC\n123 Main St",
			opts: learn,
			deny: []string{">Thanks</p>", ">Linear Bits LLC</p>"},
		},
		{
			name: "a sign-off after a closing line gives way to the signature",
			body: "Your queue is ready.\n\nThanks,\n— LinearBits\nYou get this because reminders are on.",
			opts: learn,
			want: []string{"Thanks,", "avatar-team.png", "You get this because reminders are on."},
			deny: []string{"— LinearBits"},
		},
		{
			name: "the -- separator over a name is a sign-off",
			body: "Your queue is ready.\n\n--\nThe LinearBits team",
			opts: learn,
			deny: []string{"The LinearBits team</p>"},
		},
		{
			name: "a hyphen list naming LinearBits is a list",
			body: "Our services:\n\n- LinearBits\n- Linear Job",
			opts: learn,
			want: []string{"<!--lb-text:- -->Linear Job</td>", "<!--lb-text:- -->LinearBits</td>"},
		},
		{
			name: "mail without a signature row keeps its sign-off",
			body: "Report body.\n\n— LinearBits",
			want: []string{"— LinearBits"},
		},
		{
			name: "a body that is only a sign-off is kept",
			body: "— LinearBits",
			opts: learn,
			want: []string{"— LinearBits"},
			deny: []string{"No additional details"},
		},
	}
	for _, c := range cases {
		page := WrapPlainTextWith("t", c.body, c.opts)
		for _, w := range c.want {
			if !strings.Contains(page, w) {
				t.Errorf("%s: missing %q", c.name, w)
			}
		}
		for _, d := range c.deny {
			if strings.Contains(page, d) {
				t.Errorf("%s: unexpectedly contains %q", c.name, d)
			}
		}
	}
}
