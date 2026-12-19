package mail

import (
	"html"
	"html/template"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync/atomic"
)

// Template names used by the renderer.
const (
	TemplateCandidateLetter      = "candidate_letter"
	TemplatePasswordReset        = "password_reset"
	TemplateVerificationCode     = "verification_code"
	TemplateNotification         = "notification"
	TemplateSavedSearchDigest    = "saved_search_digest"
	TemplateAccountActivation    = "account_activation"
	TemplateCompInvitation       = "comp_invitation"
	TemplateCompGranted          = "comp_granted"
	TemplateFeatureSpotlight     = "feature_spotlight"
	TemplateProblemChallenge     = "problem_challenge"
	TemplateWeeklyDigest         = "weekly_digest"
	TemplateInterviewPlaybook    = "interview_playbook"
	TemplateMilestoneCelebration = "milestone_celebration"
	TemplateReengagementSpark    = "reengagement_spark"
	TemplateProductLaunch        = "product_launch"
	TemplateMemoryRoomTour       = "memory_room_tour"
	TemplatePatternSimilarity    = "pattern_similarity"
	TemplateCharacterGuide       = "character_guide"
	TemplateVisualAnimationWalk  = "visual_animation_walk"
)

// Markers stand in for markup html/template would strip — conditional
// comments above all — and are swapped for the real thing after execution.
// Customer copy can never forge one: every data value is escaped, so a "<span"
// in a title arrives as "&lt;span".
const (
	msoHeadMarker        = `<meta name="lb-mso-head-marker" content="">`
	msoOpenMarker        = `<span data-lb-mso-open="true"></span>`
	msoCloseMarker       = `<span data-lb-mso-close="true"></span>`
	notMsoOpenMarker     = `<span data-lb-not-mso-open="true"></span>`
	notMsoCloseMarker    = `<span data-lb-not-mso-close="true"></span>`
	textSkipOpenMarker   = `<span data-lb-text-skip="open"></span>`
	textSkipCloseMarker  = `<span data-lb-text-skip="close"></span>`
	supportFooterMarker  = `<span data-lb-support-footer="true"></span>`
	operatorFooterMarker = `<span data-lb-operator-footer="true"></span>`

	msoHead     = `<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style type="text/css">body,table,td,a,p,h1{font-family:Arial,Helvetica,sans-serif!important}</style><![endif]-->`
	msoOpen     = `<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->`
	msoClose    = `<!--[if mso]></td></tr></table><![endif]-->`
	notMsoOpen  = `<!--[if !mso]><!-->`
	notMsoClose = `<!--<![endif]-->`
	// Kept as comments in the sent HTML so the plain-text part can be derived
	// from a finished page too (SendRaw); every client ignores them.
	textSkipOpen  = `<!--lb-text-skip-->`
	textSkipClose = `<!--/lb-text-skip-->`
)

// PasswordResetData holds variables for the password-reset email template.
type PasswordResetData struct {
	ResetURL  string
	UserName  string
	ExpiresIn string
}

// AccountActivationData holds variables for the account activation email.
type AccountActivationData struct {
	ActivateURL string
	UserName    string
	ExpiresIn   string
}

// CompInvitationData holds variables for a free-subscription invitation sent to
// an address that has no account yet.
type CompInvitationData struct {
	RedeemURL string
	// Human-readable length of the gift: "a free week", "a free month".
	Duration  string
	PlanName  string
	Note      string
	ExpiresIn string
}

// CompGrantedData holds variables for the notice sent to someone who already
// has an account when a free subscription is applied to it.
type CompGrantedData struct {
	UserName string
	Duration string
	PlanName string
	// Formatted date the free access runs through.
	Until     string
	Note      string
	ActionURL string
}

// VerificationCodeData holds variables for a one-time code email.
type VerificationCodeData struct {
	Code      string
	UserName  string
	ExpiresIn string
	Purpose   string
}

// NotificationData holds variables for a generic notification email.
//
// Only Title and Message are required. Every other field adds one block and
// is left out entirely when empty, so the plain call sites that predate the
// richer blocks render exactly as before, in the new chrome.
type NotificationData struct {
	Label string
	// Preheader overrides the hidden inbox preview snippet. Falls back to Title.
	Preheader  string
	Title      string
	Message    string
	ActionURL  string
	ActionText string
	// UnsubscribeURL, when set, adds a footer line that lets the recipient stop
	// this stream of mail, and the RFC 8058 one-click List-Unsubscribe headers.
	// It must be an HTTPS link to this API, not the SPA, and must accept a POST.
	UnsubscribeURL string

	// Hero names the banner (Hero* constants). Empty picks one from Label and
	// Tone; HeroNone turns it off.
	Hero string
	// Tone colors the eyebrow and the callout: "", success, warning, danger.
	Tone string
	// Highlights is a checklist under the message.
	Highlights []string
	Problems   []PracticeProblem
	// Stats is a row of up to three figures.
	Stats []Stat
	// StepsHeading and Steps add a numbered "what happens next" list.
	StepsHeading string
	Steps        []Step
	// CalloutTitle/CalloutBody add a tinted box in the Tone's color.
	CalloutTitle string
	CalloutBody  string
	// SecondaryURL/SecondaryText add an outlined second action.
	SecondaryURL  string
	SecondaryText string
	// Capabilities adds the product showcase; see the Capability* keys.
	Capabilities []string
	// PreferencesURL adds a "Manage email preferences" footer link.
	PreferencesURL string
	// Reason replaces the footer's "why you got this" line.
	Reason string
	// Signature picks who signs: "team", "none", or a BigO City guide
	// ("buffer", "leo", …). Empty follows the hero — learner mail is signed
	// by the LinearBits team, as is job mail.
	Signature string
}

// HeroNone turns the banner off for one notification.
const HeroNone = "none"

// ListUnsubscribeURL is the URL for the List-Unsubscribe header.
func (d NotificationData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// SavedSearchDigestItem is one job row in a saved-search digest.
type SavedSearchDigestItem struct {
	Title     string
	Company   string
	Location  string
	Score     string // e.g. "82%" — empty when the search has no résumé
	PostedAt  string // human-readable; empty when the source gave no posting date
	ActionURL string
}

// SavedSearchDigestData holds variables for a batched saved-search alert email.
// Withheld is the number of matches the daily cap trimmed from this digest.
type SavedSearchDigestData struct {
	UserName       string
	SearchName     string
	Jobs           []SavedSearchDigestItem
	Withheld       int
	ActionURL      string // deep link back into the board for this search
	UnsubscribeURL string // flips the search's cadence to off
}

var postalAddress atomic.Value

type mailFooter struct {
	operatorName string
	supportEmail string
}

var referenceMailFooter = mailFooter{
	operatorName: "Linear Bits LLC",
	supportEmail: "hello@linearbits.com",
}

func (footer mailFooter) supportEmailLink() string {
	email := footer.supportEmail
	if email == "" {
		return ""
	}
	return `<a class="lb-a" href="mailto:` + html.EscapeString(url.PathEscape(email)) +
		`" style="color:` + colorBrand + `;font-weight:700;text-decoration:none">` +
		html.EscapeString(email) + `</a>&nbsp;&middot;&nbsp;`
}

func (footer mailFooter) operatorCredit() string {
	name := footer.operatorName
	if name == "" {
		return ""
	}
	return ` Built and operated by <span class="lb-p" style="color:` +
		colorMuted + `">` + html.EscapeString(name) + `</span>. &copy; All rights reserved.`
}

// SetPostalAddress sets the mailing address printed in every footer
// (MAIL_POSTAL_ADDRESS). CAN-SPAM requires one on mail with a marketing
// purpose — the onboarding drip and win-back mail.
func SetPostalAddress(addr string) {
	postalAddress.Store(strings.Join(strings.Fields(addr), " "))
}

func currentPostalAddress() string {
	v, _ := postalAddress.Load().(string)
	return v
}

// The shared shell. {{TITLE}} … {{FOOTER}} are filled once, in one pass,
// before parse (or before send, for WrapPlainText, which is never parsed).
// Deployment settings resolve at execution time, after environment configuration.
//
// Top to bottom: the brand row with a product breadcrumb, then one card —
// hero, the Sampled Line rule, the message, the signature and the BigO City
// skyline band — then the app dock and the footer.
var baseLayout = `<!DOCTYPE html>
<html lang="en" dir="ltr" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>{{TITLE}}</title>
  <style type="text/css">` + responsiveCSS + `
  </style>
  <style type="text/css">` + darkModeCSS + `
  </style>
  ` + msoHeadMarker + `
</head>
<body id="body" class="lb-canvas" style="margin:0;padding:0;width:100%;word-spacing:normal;background-color:` + colorCanvas + `;font-family:` + fontStack + `;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
  <div role="article" aria-roledescription="email" aria-label="{{TITLE}}" lang="en" dir="ltr">
  <div style="display:none;font-size:1px;color:` + colorCanvas + `;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">{{PREHEADER}}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
  <table class="lb-canvas" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="` + colorCanvas + `" style="width:100%;background-color:` + colorCanvas + `">
    <tr>
      <td class="lb-outer" align="center" style="padding:32px 16px 40px">
        ` + msoOpenMarker + `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto">
          <tr>
            <td style="padding:0 6px 16px">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle" nowrap style="white-space:nowrap">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                      <td width="32" valign="middle" style="width:32px"><a href="[[SITE]]" target="_blank" rel="noopener" style="text-decoration:none"><img src="[[MARK]]" width="32" height="32" alt="LinearBits" style="display:block;width:32px;height:32px;border:0;border-radius:8px;color:` + colorText + `;font-size:11px;font-weight:700"></a></td>
                      <td valign="middle" nowrap class="lb-h" style="padding-left:11px;font-family:` + monoStack + `;font-size:16px;font-weight:700;color:` + colorText + `;letter-spacing:-0.01em;line-height:1.2;white-space:nowrap">LinearBits</td>{{PRODUCT}}
                    </tr></table>
                  </td>
                  <td width="100%" valign="middle" align="right" class="lb-f lb-hide-sm" style="width:100%;padding-left:12px;color:` + colorFaint + `;font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;line-height:1.4">Learning · Interviews · Careers</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td>
              <table class="lb-card" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="` + colorSurface + `" style="width:100%;background-color:` + colorSurface + `;border:1px solid ` + colorBorder + `;border-radius:20px;border-collapse:separate!important;overflow:hidden;box-shadow:0 1px 2px rgba(6,22,21,0.05),0 16px 40px rgba(6,22,21,0.07)">
                {{HERO}}
                <tr>
                  <td style="font-size:0;line-height:0">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
                      <td width="33%" height="4" bgcolor="` + colorTeal + `" style="height:4px;background-color:` + colorTeal + `;font-size:0;line-height:0">&nbsp;</td>
                      <td width="34%" height="4" bgcolor="` + colorGreen + `" style="height:4px;background-color:` + colorGreen + `;font-size:0;line-height:0">&nbsp;</td>
                      <td width="33%" height="4" bgcolor="` + colorTeal + `" style="height:4px;background-color:` + colorTeal + `;font-size:0;line-height:0">&nbsp;</td>
                    </tr></table>
                  </td>
                </tr>
                <tr><td class="lb-content" style="padding:34px 40px 10px">{{BODY}}</td></tr>
                {{SIGNATURE}}
                {{BAND}}
              </table>
            </td>
          </tr>
          {{DOCK}}
          <tr>
            <td style="padding:14px 24px 0;text-align:center">
              {{FOOTER}}
              <p class="lb-f" style="margin:0 0 6px;color:` + colorFaint + `;font-size:12px;line-height:1.6">Questions? [[SUPPORT]]<a class="lb-a" href="[[SITE]]/help" style="color:` + colorBrand + `;text-decoration:underline">Help center</a>&nbsp;&middot;&nbsp;<a class="lb-a" href="[[SITE]]/about" style="color:` + colorBrand + `;text-decoration:underline">Company &amp; services</a></p>
              [[POSTAL]]
              <p class="lb-f" style="margin:0;color:` + colorFaint + `;font-size:11px;line-height:1.55">Build technical skills, prepare for interviews, and explore your next role.[[OPERATOR]]</p>
            </td>
          </tr>
        </table>
        ` + msoCloseMarker + `
      </td>
    </tr>
  </table>
  </div>
</body>
</html>`

type layoutParts struct {
	title, preheader, product, hero, body, signature, band, dock, footer string
}

// wrapLayout fills the shell in one pass, so text placed in one slot is never
// rescanned for another slot's placeholder. dynamic leaves the runtime parts
// as template actions; otherwise they resolve now.
func wrapLayout(p layoutParts, dynamic bool) string {
	mark, site, postal := html.EscapeString(markSrc()), html.EscapeString(currentSiteBaseURL()), string(postalAddressLine())
	if dynamic {
		mark, site, postal = "{{markSrc}}", "{{siteBase}}", "{{postalAddressLine}}"
	}
	return strings.NewReplacer(
		"{{TITLE}}", p.title,
		"{{PREHEADER}}", p.preheader,
		"{{PRODUCT}}", p.product,
		"{{HERO}}", p.hero,
		"{{BODY}}", p.body,
		"{{SIGNATURE}}", p.signature,
		"{{BAND}}", p.band,
		"{{DOCK}}", p.dock,
		"{{FOOTER}}", p.footer,
		"[[MARK]]", mark,
		"[[SITE]]", site,
		"[[POSTAL]]", postal,
		"[[SUPPORT]]", supportFooterMarker,
		"[[OPERATOR]]", operatorFooterMarker,
	).Replace(baseLayout)
}

// productCell is the breadcrumb after the wordmark: "LinearBits / Learn".
func productCell(product string) template.HTML {
	product = strings.TrimSpace(product)
	if product == "" {
		return ""
	}
	return template.HTML(`<td valign="middle" nowrap class="lb-f" style="padding-left:8px;color:` + colorFaint + `;font-size:14px;font-weight:600;line-height:1.2;white-space:nowrap"><span style="color:` + colorBorder + `">/</span>&nbsp; ` + html.EscapeString(product) + `</td>`)
}

// staticChrome resolves the hero-driven parts of the shell for mail that is
// assembled at send time rather than parsed (WrapPlainText).
func staticChrome(hero, signature, product string) (p layoutParts) {
	c := chromeFor(hero, signature)
	if strings.TrimSpace(product) == "" {
		product = c.product
	}
	p.product = string(productCell(product))
	p.hero = string(heroBlock(hero))
	p.signature = string(signatureBlock(c.signature))
	if c.band {
		p.band = string(bandBlock())
	}
	if c.dock {
		p.dock = string(dockBlock())
	}
	return p
}

func footerReason(text string) string {
	return `<p class="lb-f" style="margin:0 0 6px;color:` + colorFaint + `;font-size:12px;line-height:1.55">` + text + `</p>`
}

func footerLink(href, label string) string {
	return `<a class="lb-a" href="` + href + `" style="color:` + colorBrand + `;text-decoration:underline">` + label + `</a>`
}

var vmlButtonMarker = regexp.MustCompile(`<span data-lb-vml-url="([^"]*)" data-lb-vml-label="([^"]*)" data-lb-vml-variant="(primary|ghost)"></span>`)

// vmlButton is the Outlook-for-Windows twin of a table button. Width is
// estimated from the label because VML cannot size to its text.
func vmlButton(href, label, variant string) string {
	plain := html.UnescapeString(label)
	width := max(200, len([]rune(plain))*10+72)
	fill, stroke, color := colorTile2, `stroke="f"`, colorInk
	if variant == "ghost" {
		fill, stroke, color = colorSurface, `strokecolor="`+colorBorder+`" strokeweight="1.5px"`, colorBrand
	}
	return `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="` + href + `" style="height:48px;v-text-anchor:middle;width:` + strconv.Itoa(width) + `px;" arcsize="50%" ` + stroke + ` fillcolor="` + fill + `"><w:anchorlock/><center style="color:` + color + `;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">` + label + `</center></v:roundrect><![endif]-->`
}

// finalizeEmailHTML swaps every marker for the markup it stands for.
func finalizeEmailHTML(rendered string, footer mailFooter) string {
	rendered = vmlButtonMarker.ReplaceAllStringFunc(rendered, func(m string) string {
		parts := vmlButtonMarker.FindStringSubmatch(m)
		return vmlButton(parts[1], parts[2], parts[3])
	})
	rendered = textOnlyMarker.ReplaceAllString(rendered, "<!--lb-text:$1-->")
	return strings.NewReplacer(
		msoHeadMarker, msoHead,
		msoOpenMarker, msoOpen,
		msoCloseMarker, msoClose,
		notMsoOpenMarker, notMsoOpen,
		notMsoCloseMarker, notMsoClose,
		textSkipOpenMarker, textSkipOpen,
		textSkipCloseMarker, textSkipClose,
		supportFooterMarker, footer.supportEmailLink(),
		operatorFooterMarker, footer.operatorCredit(),
	).Replace(rendered)
}

// WrapHTML places inner markup inside the compact shell: no banner, band,
// dock or signature, because its callers write on someone else's behalf (an
// AI Apply application is signed by the applicant). inner is trusted markup;
// it is not escaped.
func WrapHTML(inner string) string {
	p := staticChrome("", SignatureNone, "")
	p.title, p.body = "LinearBits", inner
	p.preheader = "A clear service update from LinearBits."
	p.footer = footerReason("You received this service message from LinearBits.")
	return finalizeEmailHTML(wrapLayout(p, false), referenceMailFooter)
}
