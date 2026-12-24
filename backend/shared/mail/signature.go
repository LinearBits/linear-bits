package mail

import (
	"html"
	"html/template"
	"strconv"
	"strings"
)

// Signatures, the app dock and the skyline band: the parts of the shell that
// say who is writing and where the reader goes next.
//
// Customer mail defaults to the team; callers may explicitly request a guide.
// Security and billing mail always use the team.

// Signature keys. A guide's key is its cast id.
const (
	SignatureTeam = "team"
	SignatureNone = "none"
)

// Guide is a BigO City cast member who can sign mail.
type Guide struct {
	ID       string
	Name     string
	Title    string
	District string
	// Line is the guide's standing line from the guide picker.
	Line string
}

var guides = map[string]Guide{
	"buffer":   {"buffer", "Buffer", "The steady guardian", "String Lightworks", "Slow is smooth. Smooth is fast."},
	"bitty":    {"bitty", "Bitty", "The digital botanist", "Binary Tree Gardens", "Flip one switch until the pattern blooms."},
	"leo":      {"leo", "Leo", "The meticulous cataloger", "Hash Archive", "A place for every clue."},
	"link":     {"link", "Link", "The explorer", "Array Avenue", "Index zero. Let’s move."},
	"tya":      {"tya", "Tya", "The vertical designer", "Stack Tower", "Newest clue, first one back out."},
	"gigabyte": {"gigabyte", "Gigabyte", "The mountain explorer", "Binary Ridge", "Feed me a bug."},
	"bruno":    {"bruno", "Bruno", "The structural unifier", "Set Foundry", "Separate parts, one structure."},
	"dex":      {"dex", "Dex", "The visualizer", "Graph Observatory", "Every problem is a graph if you squint."},
	"h":        {"h", "H", "The coordinator", "Coordinate Square", "Stay calm when every direction matters."},
	"quest":    {"quest", "Quest", "The enthusiastic organizer", "Queue Station", "First in, first out. No queue-jumping."},
	"ness":     {"ness", "Ness", "The digital engineer", "Linked District", "Follow the pointer."},
}

// GuideKeys lists every guide with an avatar, for tests and the gallery.
func GuideKeys() []string {
	return []string{"buffer", "bitty", "leo", "link", "tya", "gigabyte", "bruno", "dex", "h", "quest", "ness"}
}

// signatureForHero uses the team for customer mail and leaves internal mail unsigned.
func signatureForHero(hero string) string {
	switch hero {
	case "":
		return SignatureNone
	case HeroWelcome, HeroLearn, HeroProgress:
		return SignatureTeam
	case HeroJobs, HeroDigest:
		return SignatureTeam
	default:
		return SignatureTeam
	}
}

// resolveSignature keeps a known key and falls back to the hero's default.
// A guide never signs mail read for trust: on security, code and money mail
// a requested guide becomes the team.
func resolveSignature(key, hero string) string {
	key = strings.ToLower(strings.TrimSpace(key))
	if key == SignatureTeam || key == SignatureNone {
		return key
	}
	if _, ok := guides[key]; ok {
		if focusedHero(hero) {
			return SignatureTeam
		}
		return key
	}
	return signatureForHero(hero)
}

// focusedHero reports whether a hero belongs to mail read for trust — codes,
// passwords, money — which leaves the app dock out so the one action stands
// alone.
func focusedHero(hero string) bool {
	switch hero {
	case HeroSecurity, HeroCode, HeroBilling, HeroAlert:
		return true
	}
	return false
}

// productForHero names the product in the header breadcrumb.
func productForHero(hero string) string {
	switch hero {
	case HeroJobs, HeroDigest:
		return "Linear Job"
	case HeroCalendar:
		return "Scheduling"
	case HeroBilling, HeroAlert:
		return "Billing"
	case HeroGift:
		return "Pro"
	case HeroSecurity, HeroCode:
		return "Account"
	case HeroSupport:
		return "Support"
	case HeroReport:
		return "Operations"
	case HeroWhiteboard:
		return "Interviews"
	case HeroWelcome, HeroLearn, HeroProgress, HeroChallenge, HeroMemory, HeroDojo, HeroMilestone,
		HeroSimilarity, HeroCharacters, HeroAnimation, HeroRoom:
		return "Learn"
	}
	return ""
}

// labelForHero is the eyebrow a plain-text mail gets when its sender set none.
func labelForHero(hero string) string {
	switch hero {
	case HeroLearn:
		return "Review"
	case HeroProgress:
		return "Progress"
	case HeroWelcome:
		return "Welcome"
	case HeroSecurity:
		return "Security"
	case HeroCode:
		return "Verification"
	case HeroBilling:
		return "Billing"
	case HeroAlert:
		return "Action needed"
	case HeroGift:
		return "A gift for you"
	case HeroJobs:
		return "Linear Job"
	case HeroDigest:
		return "Saved search"
	case HeroSupport:
		return "Support"
	case HeroCalendar:
		return "Scheduling"
	case HeroReport:
		return "Report"
	case HeroWhiteboard:
		return "Interview Canvas"
	case HeroChallenge:
		return "Interview Challenge"
	case HeroMemory:
		return "Memory Rooms"
	case HeroDojo:
		return "Problem Dojo"
	case HeroMilestone:
		return "Milestone"
	case HeroSimilarity:
		return "Pattern Similarity"
	case HeroCharacters:
		return "Big O City"
	case HeroAnimation:
		return "Visual Replay"
	case HeroRoom:
		return "Memory Room"
	}
	return ""
}

// signatureBlock is the card's closing row: a hairline, then the guide or the
// team, avatar first. Runtime func: art URLs depend on the deploy.
func signatureBlock(key string) template.HTML {
	key = resolveSignature(key, HeroUpdate)
	if key == SignatureNone {
		return ""
	}
	var avatar, alt, lead, sub, line string
	if g, ok := guides[key]; ok {
		avatar, alt = avatarURL(g.ID), g.Name+", your guide in BigO City"
		lead = `<strong class="lb-h" style="color:` + colorText + `;font-weight:800">` + html.EscapeString(g.Name) + `</strong>` +
			`<span class="lb-f" style="color:` + colorFaint + `;font-weight:600">&nbsp;&amp; the LinearBits team</span>`
		sub = html.EscapeString(g.Title) + ` of ` + html.EscapeString(g.District)
		line = `&ldquo;` + html.EscapeString(g.Line) + `&rdquo;`
	} else {
		avatar, alt = avatarURL("team"), "The LinearBits mark"
		lead = `<strong class="lb-h" style="color:` + colorText + `;font-weight:800">The LinearBits team</strong>`
		sub = `Learning, interviews, and your next career step.`
	}
	var b strings.Builder
	b.WriteString(`<tr><td class="lb-sig" style="padding:6px 40px 30px">`)
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr><td class="lb-rule" height="1" bgcolor="` + colorBorder + `" style="height:1px;background-color:` + colorBorder + `;font-size:0;line-height:0">&nbsp;</td></tr></table>`)
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:20px"><tr>`)
	b.WriteString(`<td width="` + strconv.Itoa(avatarSize) + `" valign="top" style="width:` + strconv.Itoa(avatarSize) + `px">` +
		`<img src="` + html.EscapeString(avatar) + `" width="` + strconv.Itoa(avatarSize) + `" height="` + strconv.Itoa(avatarSize) + `" alt="` + html.EscapeString(alt) + `" style="display:block;width:` + strconv.Itoa(avatarSize) + `px;height:` + strconv.Itoa(avatarSize) + `px;border:0;border-radius:999px;color:` + colorFaint + `;font-size:10px"></td>`)
	b.WriteString(`<td valign="middle" style="padding-left:14px">`)
	b.WriteString(textOnly("-- ") + `<p class="lb-p" style="margin:0;color:` + colorMuted + `;font-size:15px;line-height:1.45">` + lead + `</p>`)
	b.WriteString(`<p class="lb-f" style="margin:2px 0 0;color:` + colorFaint + `;font-size:12px;line-height:1.5">` + sub + `</p>`)
	if line != "" {
		b.WriteString(`<p class="lb-a" style="margin:6px 0 0;color:` + colorBrand + `;font-size:13px;font-style:italic;font-weight:600;line-height:1.5">` + line + `</p>`)
	}
	b.WriteString(`</td></tr></table></td></tr>`)
	return template.HTML(b.String())
}

// bandBlock closes a customer card on the BigO City skyline.
func bandBlock() template.HTML {
	return template.HTML(`<tr><td class="lb-hero" bgcolor="` + colorTile + `" style="background-color:` + colorTile + `;font-size:0;line-height:0;border-radius:0 0 20px 20px">` +
		`<img src="` + html.EscapeString(bandURL()) + `" width="` + strconv.Itoa(heroWidth) + `" height="` + strconv.Itoa(bandHeight) + `" alt="" style="display:block;width:100%;max-width:` + strconv.Itoa(heroWidth) + `px;height:auto;border:0;border-radius:0 0 20px 20px;background-color:` + colorTile + `"></td></tr>`)
}

type dockLink struct{ icon, label, path string }

var dockLinks = []dockLink{
	{"learn", "Learn", "/learn"},

	{"practice", "Practice", "/learn/memory/rooms"},
	{"jobs", "Jobs", "/jobs"},
	{"help", "Help", "/help"},
}

// dockBlock is the row of app destinations under the card. Icons alone on
// phones, icon and label on wider screens. The links are inline blocks in one
// centred cell rather than table cells, so a client that ignores the phone
// rules wraps them instead of scrolling the page sideways.
func dockBlock() template.HTML {
	var links strings.Builder
	for _, l := range dockLinks {
		links.WriteString(`<a class="lb-a lb-dock-cell" href="` + html.EscapeString(siteURL(l.path)) + `" target="_blank" rel="noopener" style="display:inline-block;padding:0 9px 8px;color:` + colorBrand + `;text-decoration:none;font-size:12px;font-weight:700;line-height:20px;white-space:nowrap">` +
			`<img src="` + html.EscapeString(navIconURL(l.icon)) + `" width="` + strconv.Itoa(navIconSize) + `" height="` + strconv.Itoa(navIconSize) + `" alt="` + html.EscapeString(l.label) + `" style="display:inline-block;width:20px;height:20px;border:0;border-radius:5px;vertical-align:middle">` +
			`<span class="lb-dock-label" aria-hidden="true">&nbsp;` + html.EscapeString(l.label) + `</span></a>`)
	}
	// The text part already lists the help links; the dock is visual only.
	return template.HTML(`<tr><td align="center" style="padding:18px 8px 4px;text-align:center">` + textSkip(links.String()) + `</td></tr>`)
}

// chrome is how much of the shell a mail wears.
type chrome struct {
	product   string
	signature string
	band      bool
	dock      bool
}

// chromeFor derives the shell from the hero: customer mail gets the band and
// a signature, mail read for trust leaves the dock out, and mail with no hero
// is internal — no band, no dock, no signature.
func chromeFor(hero, signature string) chrome {
	if hero == "" {
		return chrome{product: "", signature: resolveSignature(signature, "")}
	}
	return chrome{
		product:   productForHero(hero),
		signature: resolveSignature(signature, hero),
		band:      true,
		dock:      !focusedHero(hero),
	}
}
