package mail

import (
	"html/template"
	"strings"
)

// FeatureSpotlightData powers a founder-style / editorial feature spotlight email:
// a curiosity hook, crisp story with bold punchlines, a dark signature preview
// card, scannable value bullets, and one high-contrast CTA.
type FeatureSpotlightData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Hero           string // Defaults to HeroWhiteboard when empty.
	Title          string
	Story          string // Multi-paragraph copy supporting **bold** and `code`.
	SceneKey       string // Optional inline miniature diorama illustration (Scene* constants).
	SceneCaption   string
	SceneURL       string
	SceneLinkText  string
	CardEyebrow    string
	CardTitle      string
	CardBody       string
	CardMeta       string
	CardURL        string
	CardAction     string
	BulletsHeading string
	Bullets        []string
	ClosingLine    string
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Signature      string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d FeatureSpotlightData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// ProblemChallengeData powers an interactive-feeling coding interview challenge
// email with a dark terminal Example Input/Output block and complexity pills.
type ProblemChallengeData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Title          string
	Intro          string
	SceneKey       string // Optional inline illustration plate (Scene* constants).
	SceneCaption   string
	ProblemTitle   string
	Difficulty     string
	TimeTarget     string
	SpaceTarget    string
	Prompt         string
	ExampleInput   string
	ExampleOutput  string
	TrapTitle      string
	TrapBody       string
	StepsHeading   string
	Steps          []Step
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Signature      string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d ProblemChallengeData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// WeeklyDigestData powers a rich weekly momentum summary with a 7-day visual
// rhythm strip, stat tiles, curated next problem cards, and an interview tip.
type WeeklyDigestData struct {
	UserName       string
	Preheader      string
	WeekRange      string
	Title          string
	Intro          string
	Days           []ActivityDay
	Stats          []Stat
	Highlights     []string
	Problems       []PracticeProblem
	TipTitle       string
	TipBody        string
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d WeeklyDigestData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// InterviewPlaybookData powers a structured multi-stage interview sprint guide
// linking learners into LinearBits' Dojo, Memory Rooms, Prep Plans, and Canvas.
type InterviewPlaybookData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Title          string
	Intro          string
	StagesHeading  string
	Stages         []QuickOption
	CalloutTitle   string
	CalloutBody    string
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Capabilities   []string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d InterviewPlaybookData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// MilestoneCelebrationData powers a high-dopamine streak or mastery celebration
// email with a dark/gold achievement banner and next-step recommendation.
type MilestoneCelebrationData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Title          string
	BadgeLabel     string
	Metric         string
	Caption        string
	Message        string
	Stats          []Stat
	NextTitle      string
	NextBody       string
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d MilestoneCelebrationData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// ReengagementSparkData powers a zero-guilt "5-minute comeback" email offering
// clickable quick-start options so dormant users return effortlessly.
type ReengagementSparkData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Title          string
	Intro          string
	OptionsHeading string
	Options        []QuickOption
	WhatsNewTitle  string
	WhatsNewBody   string
	ActionURL      string
	ActionText     string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d ReengagementSparkData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// ProductLaunchData powers a magazine-grade multi-feature release announcement.
type ProductLaunchData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Title          string
	Intro          string
	Features       []LaunchFeature
	Highlights     []string
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d ProductLaunchData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

func spotlightHero(hero string) string {
	switch strings.TrimSpace(hero) {
	case HeroNone:
		return ""
	case "":
		return HeroWhiteboard
	default:
		if v := validHero(hero); v != "" {
			return v
		}
		return HeroWhiteboard
	}
}

func spotlightChromeHero(hero string) string {
	if h := spotlightHero(hero); h != "" {
		return h
	}
	return HeroWhiteboard
}

func spotlightProduct(hero string) template.HTML {
	return productCell(productForHero(spotlightChromeHero(hero)))
}

func spotlightSignature(hero, sig string) template.HTML {
	return signatureBlock(resolveSignature(sig, spotlightChromeHero(hero)))
}

func spotlightDock(hero string) template.HTML {
	if focusedHero(spotlightChromeHero(hero)) {
		return ""
	}
	return dockBlock()
}

var (
	optOutBodyLine = `{{if .UnsubscribeURL}}<p class="lb-f" style="margin:0 0 16px;color:` + colorFaint + `;font-size:12px;line-height:1.55">Don&rsquo;t want these emails? ` + footerLink("{{.UnsubscribeURL}}", "Unsubscribe") + `.</p>{{end}}`

	optOutFooterLinks = `{{if or .PreferencesURL .UnsubscribeURL}}<p class="lb-f" style="margin:0 0 6px;color:` + colorFaint + `;font-size:12px;line-height:1.55">{{if .PreferencesURL}}` + footerLink("{{.PreferencesURL}}", "Manage email preferences") + `{{end}}{{if and .PreferencesURL .UnsubscribeURL}}&nbsp;&nbsp;&middot;&nbsp;&nbsp;{{end}}{{if .UnsubscribeURL}}` + footerLink("{{.UnsubscribeURL}}", "Unsubscribe") + `{{end}}</p>{{end}}`
)

func secondaryActionBlock() string {
	return `{{if .SecondaryURL}}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:-8px 0 24px"><tr><td align="center">` + ghostButton("{{.SecondaryURL}}", "{{if .SecondaryText}}{{.SecondaryText}}{{else}}Learn more{{end}}") + `</td></tr></table>{{end}}`
}

func init() {
	templates[TemplateFeatureSpotlight] = mustParseTemplate(TemplateFeatureSpotlight, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}LinearBits Spotlight{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else if .Title}}{{.Title}}.{{else}}Discover a faster way to prepare on LinearBits.{{end}}`,
		dynamic: &layoutParts{
			product:   `{{spotlightProduct .Hero}}`,
			hero:      `{{heroBlock (spotlightHero .Hero)}}`,
			signature: `{{spotlightSignature .Hero .Signature}}`,
			band:      `{{bandBlock}}`,
			dock:      `{{spotlightDock .Hero}}`,
		},
		body: `{{toneEyebrow "" (or .Eyebrow "Feature Spotlight")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hey {{.UserName}},`) + `{{end}}` +
			`{{richText .Story}}` +
			`{{sceneIllustration .SceneKey .SceneCaption .SceneURL .SceneLinkText}}` +
			`{{featureShowcaseCard .CardEyebrow .CardTitle .CardBody .CardMeta .CardAction .CardURL}}` +
			`{{if .Bullets}}{{if .BulletsHeading}}` + sectionLabel(`{{.BulletsHeading}}`) + `{{end}}{{highlightList .Bullets}}{{end}}` +
			`{{if .ClosingLine}}` + para(`{{.ClosingLine}}`) + `{{end}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Try it on LinearBits{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because LinearBits feature tips are turned on for your account.{{end}}`) +
			optOutFooterLinks,
	})

	templates[TemplateProblemChallenge] = mustParseTemplate(TemplateProblemChallenge, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}Weekly Interview Challenge{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}Can you solve {{.ProblemTitle}} and explain the optimal trade-off?{{end}}`,
		hero:      HeroChallenge,
		body: `{{toneEyebrow "warning" (or .Eyebrow "Interview Challenge")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Intro}}` +
			`{{sceneIllustration .SceneKey .SceneCaption .ActionURL "See it move"}}` +
			`{{codePromptCard .ProblemTitle .Difficulty .TimeTarget .SpaceTarget .Prompt .ExampleInput .ExampleOutput}}` +
			`{{toneCallout "warning" .TrapTitle .TrapBody}}` +
			`{{stepList .StepsHeading .Steps}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Solve &amp; Watch Visual Replay{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because interview challenge emails are turned on for your LinearBits account.{{end}}`) +
			optOutFooterLinks,
	})

	templates[TemplateWeeklyDigest] = mustParseTemplate(TemplateWeeklyDigest, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}Your LinearBits week{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}Your weekly rhythm, verified solves, and next high-leverage pattern.{{end}}`,
		hero:      HeroProgress,
		body: `{{toneEyebrow "success" (or .WeekRange "Weekly Momentum")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Intro}}` +
			`{{activityWeekStrip .Days}}` +
			`{{statTiles .Stats}}` +
			`{{highlightList .Highlights}}` +
			`{{practiceTable .Problems}}` +
			`{{toneCallout "" .TipTitle .TipBody}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Keep your momentum going{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because weekly progress summaries are turned on for your LinearBits account.{{end}}`) +
			optOutFooterLinks,
	})

	templates[TemplateInterviewPlaybook] = mustParseTemplate(TemplateInterviewPlaybook, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}Your Interview Sprint Playbook{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}A focused, stage-by-stage technical interview plan you can run today.{{end}}`,
		hero:      HeroDojo,
		body: `{{toneEyebrow "" (or .Eyebrow "Interview Playbook")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Intro}}` +
			`{{quickOptionList .StagesHeading .Stages}}` +
			`{{toneCallout "success" .CalloutTitle .CalloutBody}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Open your prep plan{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			`{{capabilityGrid .Capabilities}}` +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because interview prep guides are turned on for your LinearBits account.{{end}}`) +
			optOutFooterLinks,
	})

	templates[TemplateMilestoneCelebration] = mustParseTemplate(TemplateMilestoneCelebration, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}Milestone unlocked on LinearBits{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}You just crossed a real milestone on LinearBits — see what unlocked next.{{end}}`,
		hero:      HeroMilestone,
		body: `{{toneEyebrow "success" (or .Eyebrow "Milestone Unlocked")}}` +
			heading(`{{.Title}}`) +
			`{{milestoneBanner .BadgeLabel .Metric .Caption}}` +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Message}}` +
			`{{statTiles .Stats}}` +
			`{{toneCallout "success" .NextTitle .NextBody}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Keep the streak alive{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because milestone alerts are turned on for your LinearBits account.{{end}}`) +
			optOutFooterLinks,
	})

	templates[TemplateReengagementSpark] = mustParseTemplate(TemplateReengagementSpark, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}Pick a 5-minute comeback{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}No 3-hour grind required. Pick one 5-minute drill and jump right back in.{{end}}`,
		hero:      HeroMemory,
		body: `{{toneEyebrow "" (or .Eyebrow "5-Minute Comeback")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Intro}}` +
			`{{quickOptionList .OptionsHeading .Options}}` +
			`{{toneCallout "" .WhatsNewTitle .WhatsNewBody}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Jump back into LinearBits{{end}}") + `{{end}}` +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because LinearBits practice reminders are turned on for your account.{{end}}`) +
			optOutFooterLinks,
	})

	templates[TemplateProductLaunch] = mustParseTemplate(TemplateProductLaunch, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}What's new in LinearBits{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}New interactive tools to help you visualize, practice, and land your next role.{{end}}`,
		hero:      HeroUpdate,
		body: `{{toneEyebrow "success" (or .Eyebrow "New in LinearBits")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Intro}}` +
			`{{launchFeatureCards .Features}}` +
			`{{highlightList .Highlights}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Explore what's new{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because product update emails are turned on for your LinearBits account.{{end}}`) +
			optOutFooterLinks,
	})
}
