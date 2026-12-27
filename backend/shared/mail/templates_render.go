package mail

import (
	"bytes"
	"fmt"
	"html"
	"html/template"
	"strings"
)

// nl2br escapes plaintext and turns its newlines into line breaks.
//
// The escape happens here, before any markup is inserted, so the
// template.HTML conversion cannot smuggle caller markup through: by the time
// the string is marked safe it contains only escaped text and the <br> tags
// this function added.
func nl2br(s string) template.HTML {
	escaped := html.EscapeString(s)
	return template.HTML(strings.ReplaceAll(escaped, "\n", "<br>"))
}

// notificationHero picks the banner: an explicit Hero wins, then the tone, then
// the label.
func notificationHero(hero, label, tone string) string {
	switch strings.TrimSpace(hero) {
	case HeroNone:
		return ""
	case "":
	default:
		return validHero(hero)
	}
	if normalizeTone(tone) == ToneDanger || normalizeTone(tone) == ToneWarning {
		if strings.EqualFold(strings.TrimSpace(label), "Billing") {
			return HeroAlert
		}
	}
	switch strings.ToLower(strings.TrimSpace(label)) {
	case "billing":
		return HeroBilling
	case "support", "feedback":
		return HeroSupport
	case "learn", "progress":
		return HeroLearn
	case "security":
		return HeroSecurity
	case "scheduling", "booking":
		return HeroCalendar
	case "jobs":
		return HeroJobs
	case "gift":
		return HeroGift
	default:
		return HeroUpdate
	}
}

// notificationChromeHero is the hero a notification's chrome follows. A
// notification is always customer mail, so turning the banner off keeps the
// chrome its label and tone would pick: billing mail without a banner still
// leaves the dock out.
func notificationChromeHero(hero, label, tone string) string {
	if key := notificationHero(hero, label, tone); key != "" {
		return key
	}
	return notificationHero("", label, tone)
}

func notificationProduct(hero, label, tone string) template.HTML {
	return productCell(productForHero(notificationChromeHero(hero, label, tone)))
}

func notificationSignature(hero, label, tone, signature string) template.HTML {
	return signatureBlock(resolveSignature(signature, notificationChromeHero(hero, label, tone)))
}

func notificationDock(hero, label, tone string) template.HTML {
	if focusedHero(notificationChromeHero(hero, label, tone)) {
		return ""
	}
	return dockBlock()
}

var templateFuncs = template.FuncMap{
	"nl2br":                  nl2br,
	"richText":               richText,
	"practiceTable":          practiceTable,
	"heroBlock":              heroBlock,
	"notificationHero":       notificationHero,
	"notificationProduct":    notificationProduct,
	"notificationSignature":  notificationSignature,
	"notificationDock":       notificationDock,
	"markSrc":                markSrc,
	"siteBase":               currentSiteBaseURL,
	"postalAddressLine":      postalAddressLine,
	"capabilityGrid":         capabilityGrid,
	"defaultCaps":            func() []string { return DefaultCapabilities },
	"highlightList":          highlightList,
	"statTiles":              statTiles,
	"stepList":               stepList,
	"toneCallout":            toneCallout,
	"toneEyebrow":            toneEyebrow,
	"productCell":            productCell,
	"signatureBlock":         signatureBlock,
	"bandBlock":              bandBlock,
	"dockBlock":              dockBlock,
	"initialTile":            initialTile,
	"featureShowcaseCard":    featureShowcaseCard,
	"codePromptCard":         codePromptCard,
	"activityWeekStrip":      activityWeekStrip,
	"quickOptionList":        quickOptionList,
	"milestoneBanner":        milestoneBanner,
	"launchFeatureCards":     launchFeatureCards,
	"spotlightHero":          spotlightHero,
	"spotlightProduct":       spotlightProduct,
	"spotlightSignature":     spotlightSignature,
	"spotlightDock":          spotlightDock,
	"sceneIllustration":      sceneIllustration,
	"causalInferenceCard":    causalInferenceCard,
	"similarityClusterCard":  similarityClusterCard,
	"characterCard":          characterCard,
	"castRosterGrid":         castRosterGrid,
	"animationKeyframeStrip": animationKeyframeStrip,
	"worldSignature":         worldSignature,
}

// templateSource is one compiled template. hero is a fixed Hero* key and
// drives the chrome — breadcrumb, signature, band, dock — unless the template
// overrides the slots itself (notification, whose hero is data).
type templateSource struct {
	title     string
	preheader string
	hero      string
	body      string
	footer    string
	// signature overrides who signs; empty follows the hero.
	signature string
	// dynamic is set by the notification template, which writes every
	// chrome slot as template actions.
	dynamic *layoutParts
}

func mustParseTemplate(name string, src templateSource) *template.Template {
	var p layoutParts
	if src.dynamic != nil {
		p = *src.dynamic
	} else {
		c := chromeFor(src.hero, src.signature)
		p.product = `{{productCell "` + c.product + `"}}`
		p.hero = `{{heroBlock "` + src.hero + `"}}`
		p.signature = `{{signatureBlock "` + c.signature + `"}}`
		if c.band {
			p.band = `{{bandBlock}}`
		}
		if c.dock {
			p.dock = `{{dockBlock}}`
		}
	}
	p.title, p.preheader, p.body, p.footer = src.title, src.preheader, src.body, src.footer
	full := wrapLayout(p, true)
	return template.Must(template.New(name).Funcs(templateFuncs).Parse(full))
}

const greeting = `Hi{{if .UserName}} {{.UserName}}{{end}},`

var templates = map[string]*template.Template{
	TemplateCandidateLetter: template.Must(template.New(TemplateCandidateLetter).Funcs(templateFuncs).Parse(candidateLetterSource)),
	TemplatePasswordReset: mustParseTemplate(TemplatePasswordReset, templateSource{
		title:     `Reset your password`,
		preheader: `Reset your LinearBits password securely.`,
		hero:      HeroSecurity,
		body: eyebrow("Security", ToneNeutral) +
			heading("Reset your password") +
			para(greeting) +
			para(`We received a request to reset the password for your LinearBits account. Use the secure link below to choose a new one.{{if .ExpiresIn}} This link expires in `+emph(`{{.ExpiresIn}}`)+`.{{end}}`) +
			ctaBlock("{{.ResetURL}}", "Reset password") +
			callout(ToneNeutral, `Didn&#39;t request this?`, `You can safely ignore this email &mdash; your password stays unchanged without this link. LinearBits never asks for your password by email.`),
		footer: footerReason(`You received this because someone asked to reset the password for this address on LinearBits.`),
	}),

	TemplateVerificationCode: mustParseTemplate(TemplateVerificationCode, templateSource{
		title:     `{{if .Purpose}}{{.Purpose}}{{else}}Your verification code{{end}}`,
		preheader: `{{if .Purpose}}{{.Purpose}}{{else}}Your LinearBits verification code{{end}}.`,
		hero:      HeroCode,
		body: eyebrow("Verification", ToneNeutral) +
			heading(`{{if .Purpose}}{{.Purpose}}{{else}}Your verification code{{end}}`) +
			para(greeting) +
			para(`Enter this one-time code in LinearBits to continue{{if .ExpiresIn}}. It expires in `+emph(`{{.ExpiresIn}}`)+`{{end}}:`) +
			`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:4px 0 22px">
      <tr>
        <td class="lb-codebox" align="center" bgcolor="` + colorTile2 + `" style="background-color:` + colorTile2 + `;border:1px solid ` + colorTile + `;border-radius:16px;padding:22px 12px 20px;text-align:center">
          ` + textSkip(`<p style="margin:0 0 10px;color:`+colorTeal+`;font-size:10px;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;line-height:1.4">Your one-time code</p>`) + `
          <span class="lb-code" style="font-family:` + monoStack + `;font-size:36px;font-weight:700;letter-spacing:0.3em;color:` + colorInk + `;font-variant-numeric:tabular-nums;-webkit-user-select:all;user-select:all;white-space:nowrap">{{.Code}}</span>
          ` + textSkip(`<p style="margin:10px 0 0;color:`+darkFaint+`;font-size:11px;line-height:1.5">Tap and hold, or double-click, to copy</p>`) + `
        </td>
      </tr>
    </table>` +
			callout(ToneNeutral, `Keep this code private`, `LinearBits will never ask you to send it back by email. If you didn&#39;t request it, you can safely ignore this message.`),
		footer: footerReason(`You received this because this address was entered on LinearBits to request a code.`),
	}),

	TemplateAccountActivation: mustParseTemplate(TemplateAccountActivation, templateSource{
		title:     `Activate your account`,
		preheader: `Confirm your email to finish setting up LinearBits.`,
		hero:      HeroWelcome,
		body: eyebrow("Confirm your email", ToneNeutral) +
			heading("Activate your account") +
			para(greeting) +
			para(`Confirm this address to finish setting up your LinearBits account.{{if .ExpiresIn}} This link expires in `+emph(`{{.ExpiresIn}}`)+`.{{end}}`) +
			ctaBlock("{{.ActivateURL}}", "Activate account") +
			steps("What happens next",
				stepItem{`Confirm this address`, `One click on the button above and your account is ready.`},
				stepItem{`Choose your first practice problem`, `Read the requirements, explain an approach, and test your solution.`},
				stepItem{`Come back for review`, `Short recall prompts return on a schedule, so it sticks.`},
			) +
			smallPrint(`If you didn&#39;t create this account, you can safely ignore this email. The address will remain unconfirmed.`),
		footer: footerReason(`You received this because this address was used to create a LinearBits account.`),
	}),

	TemplateCompInvitation: mustParseTemplate(TemplateCompInvitation, templateSource{
		title:     `You have {{.Duration}} of {{.PlanName}}, on us`,
		preheader: `You have {{.Duration}} of LinearBits {{.PlanName}}, on us.`,
		hero:      HeroGift,
		body: eyebrow("A gift for you", ToneSuccess) +
			heading(`You have {{.Duration}} of {{.PlanName}}, on us`) +
			para(`Someone at LinearBits set aside {{.Duration}} of `+emph(`{{.PlanName}}`)+` for this address. No card, no trial that quietly starts charging &mdash; claim it and it is simply yours for the period.`) +
			`{{if .Note}}` + quote(`{{.Note}}`) + `{{end}}` +
			statRow(statTile{`{{.PlanName}}`, "Plan"}, statTile{`{{.Duration}}`, "Length"}) +
			ctaBlock("{{.RedeemURL}}", "Claim your access") +
			`{{capabilityGrid defaultCaps}}` +
			smallPrint(`You will be asked to sign in or create an account with this email address first, so the access lands on the right account.{{if .ExpiresIn}} This invitation expires in {{.ExpiresIn}}.{{end}}`),
		footer: footerReason(`You received this because someone at LinearBits gifted access to this address.`),
	}),

	TemplateCompGranted: mustParseTemplate(TemplateCompGranted, templateSource{
		title:     `{{.PlanName}} is on us for {{.Duration}}`,
		preheader: `Your LinearBits {{.PlanName}} access is active.`,
		hero:      HeroGift,
		body: eyebrow("A gift for you", ToneSuccess) +
			heading(`{{.PlanName}} is on us for {{.Duration}}`) +
			para(greeting) +
			para(`We have added {{.Duration}} of `+emph(`{{.PlanName}}`)+` to your account. It is already active &mdash; there is nothing to claim and nothing to pay.`) +
			`{{if .Note}}` + quote(`{{.Note}}`) + `{{end}}` +
			`{{if .Until}}` + statRow(statTile{`{{.PlanName}}`, "Plan"}, statTile{`{{.Until}}`, "Runs through"}) +
			para(`We will not charge you when it ends &mdash; your account simply returns to the free plan.`) +
			`{{end}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "Start learning") + `{{end}}` +
			`{{capabilityGrid defaultCaps}}`,
		footer: footerReason(`You received this because free access was added to your LinearBits account.`),
	}),

	TemplateNotification: mustParseTemplate(TemplateNotification, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}LinearBits{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else if .Title}}{{.Title}}.{{else}}A LinearBits service update.{{end}}`,
		dynamic: &layoutParts{
			product:   `{{notificationProduct .Hero .Label .Tone}}`,
			hero:      `{{heroBlock (notificationHero .Hero .Label .Tone)}}`,
			signature: `{{notificationSignature .Hero .Label .Tone .Signature}}`,
			band:      `{{bandBlock}}`,
			dock:      `{{notificationDock .Hero .Label .Tone}}`,
		},
		body: `{{toneEyebrow .Tone (or .Label "Update")}}` +
			heading(`{{.Title}}`) +
			`{{richText .Message}}` +
			`{{practiceTable .Problems}}` +
			`{{statTiles .Stats}}` +
			`{{highlightList .Highlights}}` +
			`{{stepList .StepsHeading .Steps}}` +
			`{{toneCallout .Tone .CalloutTitle .CalloutBody}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}View details{{end}}") + `{{end}}` +
			`{{if .SecondaryURL}}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:-8px 0 24px"><tr><td align="center">` + ghostButton("{{.SecondaryURL}}", "{{if .SecondaryText}}{{.SecondaryText}}{{else}}Learn more{{end}}") + `</td></tr></table>{{end}}` +
			`{{capabilityGrid .Capabilities}}` +
			`{{if .UnsubscribeURL}}<p class="lb-f" style="margin:0 0 16px;color:` + colorFaint + `;font-size:12px;line-height:1.55">Don&rsquo;t want these emails? ` + footerLink("{{.UnsubscribeURL}}", "Unsubscribe") + `.</p>{{end}}`,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this service message from LinearBits.{{end}}`) +
			`{{if or .PreferencesURL .UnsubscribeURL}}<p class="lb-f" style="margin:0 0 6px;color:` + colorFaint + `;font-size:12px;line-height:1.55">{{if .PreferencesURL}}` + footerLink("{{.PreferencesURL}}", "Manage email preferences") + `{{end}}{{if and .PreferencesURL .UnsubscribeURL}}&nbsp;&nbsp;&middot;&nbsp;&nbsp;{{end}}{{if .UnsubscribeURL}}` + footerLink("{{.UnsubscribeURL}}", "Unsubscribe") + `{{end}}</p>{{end}}`,
	}),

	TemplateSavedSearchDigest: mustParseTemplate(TemplateSavedSearchDigest, templateSource{
		title:     `New matches for {{.SearchName}}`,
		preheader: `{{len .Jobs}} new role {{if ne (len .Jobs) 1}}matches{{else}}match{{end}} for {{.SearchName}}.`,
		hero:      HeroDigest,
		body: eyebrow("Saved search", ToneSuccess) +
			heading(`New matches for &ldquo;{{.SearchName}}&rdquo;`) +
			para(`Hi{{if .UserName}} {{.UserName}}{{end}}, `+emph(`{{len .Jobs}}`)+` new role{{if ne (len .Jobs) 1}}s{{end}} matched your search.`) +
			`{{range .Jobs}}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 10px">
      <tr>
        <td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;padding:16px 18px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%">
            <tr>
              <td width="52" valign="top" style="width:52px">` + textSkip(`{{initialTile .Company}}`) + `</td>
              <td valign="top">
                <p class="lb-h" style="margin:0 0 3px;color:` + colorText + `;font-size:16px;font-weight:800;letter-spacing:-0.02em;line-height:1.3">{{.Title}}</p>
                <p class="lb-p" style="margin:0 0 10px;color:` + colorMuted + `;font-size:13px;line-height:1.45">{{if .Company}}{{.Company}}{{end}}{{if and .Company .Location}} &middot; {{end}}{{if .Location}}{{.Location}}{{end}}</p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td class="lb-digest-meta" style="vertical-align:middle">
                      {{if .Score}}` + pill(`{{.Score}} match`, ToneSuccess) + `{{end}}{{if and .Score .PostedAt}}&nbsp;&nbsp;{{end}}{{if .PostedAt}}<span class="lb-f" style="color:` + colorFaint + `;font-size:12px">Posted {{.PostedAt}}</span>{{end}}
                    </td>
                    {{if .ActionURL}}
                    <td class="lb-digest-link" align="right" style="vertical-align:middle;white-space:nowrap">
                      <a class="lb-a" href="{{.ActionURL}}" style="color:` + colorBrand + `;font-size:13px;font-weight:800;text-decoration:none">View role &rarr;</a>
                    </td>
                    {{end}}
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    {{end}}` +
			`{{if gt .Withheld 0}}<p class="lb-f" style="margin:8px 0 22px;color:` + colorFaint + `;font-size:13px;line-height:1.55">{{.Withheld}} more match{{if ne .Withheld 1}}es were{{else}} was{{end}} not included because this search reached its daily email cap. Open Linear Job to review the current results.</p>{{end}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "Open Linear Job") + `{{end}}` +
			`{{if .UnsubscribeURL}}<p class="lb-f" style="margin:16px 0 0;text-align:center;color:` + colorFaint + `;font-size:12px;line-height:1.5">` + footerLink("{{.UnsubscribeURL}}", "Turn off email alerts for this search") + `</p>{{end}}`,
		footer: footerReason(`You received this because you saved a search with email alerts in Linear Job.`),
	}),
}

// Rendered is one message in both of the forms it is sent in.
type Rendered struct {
	HTML string
	Text string
}

// Renderer executes email templates with supplied data and returns rendered HTML.
type Renderer struct{ footer mailFooter }

// NewRenderer creates a Renderer. Templates are compiled at package init time.
func NewRenderer() *Renderer {
	return &Renderer{footer: referenceMailFooter}
}

// Render executes the named template with data and returns the resulting HTML.
func (r *Renderer) Render(templateName string, data any) (string, error) {
	out, err := r.RenderParts(templateName, data)
	return out.HTML, err
}

// RenderParts executes the named template and returns the HTML together with
// the plain-text alternative derived from it.
func (r *Renderer) RenderParts(templateName string, data any) (Rendered, error) {
	tmpl, ok := templates[templateName]
	if !ok {
		return Rendered{}, fmt.Errorf("mail: template %q not found", templateName)
	}
	var buf bytes.Buffer
	if err := tmpl.Execute(&buf, data); err != nil {
		return Rendered{}, fmt.Errorf("mail: render %q: %w", templateName, err)
	}
	page := finalizeEmailHTML(buf.String(), r.footer)
	return Rendered{HTML: page, Text: TextFromHTML(page)}, nil
}
