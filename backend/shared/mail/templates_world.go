package mail

import (
	"html/template"
	"strings"
)

// MemoryRoomTourData showcases one handcrafted LinearBits Memory Room diorama,
// its Memory Language v3.1 Human Inference breakdown (Visual Paradox ->
// Constraint Question -> Invariant Rule -> Code Mapping), and its Big O City guide.
type MemoryRoomTourData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Hero           string // Defaults to HeroRoom when empty.
	Title          string
	Intro          string
	SceneKey       string // Handcrafted 1:12 miniature diorama plate (Scene* constant).
	SceneCaption   string
	SceneLinkText  string
	Inference      CausalInference
	GuideID        string // Big O City guide owning the room (e.g. "leo", "ness", "bruno").
	GuidePitch     string
	GuideURL       string
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Signature      string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d MemoryRoomTourData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// PatternSimilarityData showcases LinearBits' Similar Problems kinship graph
// and Code-to-Pattern reverse lookup: learn one anchor problem deeply and
// unlock its twin problems via Shared code shape, Same family, and Same technique.
type PatternSimilarityData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Title          string
	Intro          string
	SceneKey       string
	SceneCaption   string
	AnchorTitle    string
	AnchorPattern  string
	AnchorURL      string
	Neighbors      []SimilarNeighbor
	CalloutTitle   string
	CalloutBody    string
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Signature      string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d PatternSimilarityData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// CharacterGuideData introduces the Big O City cast and Memory Language world
// in a warm character-led email featuring real character portraits and districts.
type CharacterGuideData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Title          string
	Intro          string
	LeadGuideID    string
	LeadGuidePitch string
	LeadGuideURL   string
	SceneKey       string
	SceneCaption   string
	RosterHeading  string
	RosterGuideIDs []string
	CalloutTitle   string
	CalloutBody    string
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Signature      string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d CharacterGuideData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

// VisualAnimationWalkData showcases LinearBits' step-by-step algorithm
// animations and Complexity Stairs using an illustrated plate plus concrete
// frame-by-frame state transitions.
type VisualAnimationWalkData struct {
	UserName       string
	Preheader      string
	Eyebrow        string
	Title          string
	Intro          string
	SceneKey       string
	SceneCaption   string
	FramesHeading  string
	Frames         []AnimationFrame
	CalloutTitle   string
	CalloutBody    string
	ActionURL      string
	ActionText     string
	SecondaryURL   string
	SecondaryText  string
	Signature      string
	Reason         string
	PreferencesURL string
	UnsubscribeURL string
}

func (d VisualAnimationWalkData) ListUnsubscribeURL() string { return d.UnsubscribeURL }

func worldHero(hero, fallback string) string {
	switch strings.TrimSpace(hero) {
	case HeroNone:
		return ""
	case "":
		return fallback
	default:
		if v := validHero(hero); v != "" {
			return v
		}
		return fallback
	}
}

func worldSignature(sig, hero string) template.HTML {
	return signatureBlock(resolveSignature(sig, hero))
}

func init() {
	templateFuncs["worldHero"] = worldHero

	templates[TemplateMemoryRoomTour] = mustParseTemplate(TemplateMemoryRoomTour, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}Step inside a LinearBits Memory Room{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}See the visual paradox, lock in the invariant, and never blank on this pattern again.{{end}}`,
		dynamic: &layoutParts{
			product:   `{{productCell "Learn"}}`,
			hero:      `{{heroBlock (worldHero .Hero "room")}}`,
			signature: `{{worldSignature .Signature (worldHero .Hero "room")}}`,
			band:      `{{bandBlock}}`,
			dock:      `{{dockBlock}}`,
		},
		body: `{{toneEyebrow "" (or .Eyebrow "Memory Room Tour")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Intro}}` +
			`{{sceneIllustration .SceneKey .SceneCaption .ActionURL (or .SceneLinkText "Step inside this room")}}` +
			`{{causalInferenceCard .Inference}}` +
			`{{characterCard .GuideID .GuidePitch .GuideURL "Explore district"}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Walk this Memory Room{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because LinearBits Memory Room tours are on for your account.{{end}}`) +
			optOutFooterLinks,
	})

	templates[TemplatePatternSimilarity] = mustParseTemplate(TemplatePatternSimilarity, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}One pattern, five interview problems unlocked{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}Stop grinding isolated problems — see how LinearBits links shared code shapes and pattern families.{{end}}`,
		dynamic: &layoutParts{
			product:   `{{productCell "Learn"}}`,
			hero:      `{{heroBlock "similarity"}}`,
			signature: `{{worldSignature .Signature "similarity"}}`,
			band:      `{{bandBlock}}`,
			dock:      `{{dockBlock}}`,
		},
		body: `{{toneEyebrow "success" (or .Eyebrow "Pattern Similarity")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Intro}}` +
			`{{sceneIllustration .SceneKey .SceneCaption .AnchorURL "Open anchor problem"}}` +
			`{{similarityClusterCard .AnchorTitle .AnchorPattern .AnchorURL .Neighbors}}` +
			`{{toneCallout "" .CalloutTitle .CalloutBody}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Try Code to Pattern{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because LinearBits pattern guides are on for your account.{{end}}`) +
			optOutFooterLinks,
	})

	templates[TemplateCharacterGuide] = mustParseTemplate(TemplateCharacterGuide, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}Meet your guides in Big O City{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}Every data structure lives in a district with a guide who helps you remember the invariant.{{end}}`,
		dynamic: &layoutParts{
			product:   `{{productCell "Learn"}}`,
			hero:      `{{heroBlock "characters"}}`,
			signature: `{{worldSignature .Signature "characters"}}`,
			band:      `{{bandBlock}}`,
			dock:      `{{dockBlock}}`,
		},
		body: `{{toneEyebrow "" (or .Eyebrow "Big O City Cast")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Intro}}` +
			`{{characterCard .LeadGuideID .LeadGuidePitch .LeadGuideURL "Meet your guide"}}` +
			`{{sceneIllustration .SceneKey .SceneCaption .ActionURL "Explore Big O City"}}` +
			`{{castRosterGrid .RosterHeading .RosterGuideIDs}}` +
			`{{toneCallout "success" .CalloutTitle .CalloutBody}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Explore Big O City{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because LinearBits Memory System updates are on for your account.{{end}}`) +
			optOutFooterLinks,
	})

	templates[TemplateVisualAnimationWalk] = mustParseTemplate(TemplateVisualAnimationWalk, templateSource{
		title:     `{{if .Title}}{{.Title}}{{else}}Watch the algorithm move frame by frame{{end}}`,
		preheader: `{{if .Preheader}}{{.Preheader}}{{else}}Step through every pointer swap and window jump before writing a single line of code.{{end}}`,
		dynamic: &layoutParts{
			product:   `{{productCell "Learn"}}`,
			hero:      `{{heroBlock "animation"}}`,
			signature: `{{worldSignature .Signature "animation"}}`,
			band:      `{{bandBlock}}`,
			dock:      `{{dockBlock}}`,
		},
		body: `{{toneEyebrow "success" (or .Eyebrow "Visual Replay")}}` +
			heading(`{{.Title}}`) +
			`{{if .UserName}}` + para(`Hi {{.UserName}},`) + `{{end}}` +
			`{{richText .Intro}}` +
			`{{sceneIllustration .SceneKey .SceneCaption .ActionURL "Play interactive animation"}}` +
			`{{animationKeyframeStrip .FramesHeading .Frames}}` +
			`{{toneCallout "" .CalloutTitle .CalloutBody}}` +
			`{{if .ActionURL}}` + ctaBlock("{{.ActionURL}}", "{{if .ActionText}}{{.ActionText}}{{else}}Play Interactive Replay{{end}}") + `{{end}}` +
			secondaryActionBlock() +
			optOutBodyLine,
		footer: footerReason(`{{if .Reason}}{{.Reason}}{{else}}You received this because LinearBits visual walkthroughs are on for your account.{{end}}`) +
			optOutFooterLinks,
	})
}
