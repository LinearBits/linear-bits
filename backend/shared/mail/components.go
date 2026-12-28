package mail

import (
	"html"
	"html/template"
	"strconv"
	"strings"
)

// Components build the template source of each email. Arguments are template
// source, not data: they may hold {{actions}}, and literal copy written into
// them must already be HTML-safe. Data reaches the page only through actions,
// where html/template escapes it, or through the runtime funcs at the bottom,
// which escape before they mark anything safe.

const (
	pStyle     = `margin:0 0 16px;color:` + colorMuted + `;font-size:16px;line-height:1.65;word-break:break-word`
	labelStyle = `margin:8px 0 12px;color:` + colorBrand + `;font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;line-height:1.4`
	boxTable   = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 18px">`
)

// eyebrow is the context chip over the heading: a tinted pill with a dot.
func eyebrow(text string, tone Tone) string {
	p := chipPalette(tone)
	dot := colorTeal
	if tone != ToneNeutral {
		dot = p.text
	}
	return `<p style="margin:0 0 14px;line-height:1">` +
		`<span class="` + p.boxClass + ` ` + p.textClass + `" style="display:inline-block;background-color:` + p.bg + `;border:1px solid ` + p.line + `;border-radius:999px;padding:6px 12px 6px 10px;color:` + p.text + `;font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;line-height:1.5">` +
		textSkip(`<span style="color:`+dot+`;font-size:10px;letter-spacing:0">&#9679;</span>&nbsp;&nbsp;`) + text + `</span></p>`
}

func heading(text string) string {
	return `<h1 class="lb-title lb-h" style="margin:0 0 14px;color:` + colorText + `;font-size:28px;font-weight:800;letter-spacing:-0.025em;line-height:1.2">` + text + `</h1>`
}

func para(text string) string {
	return `<p class="lb-p" style="` + pStyle + `">` + text + `</p>`
}

// sectionLabel is the small uppercase heading over a list or grid.
func sectionLabel(text string) string {
	return `<p class="lb-a" style="` + labelStyle + `">` + text + `</p>`
}

func smallPrint(text string) string {
	return `<p class="lb-f" style="margin:0 0 16px;color:` + colorFaint + `;font-size:12px;line-height:1.55">` + text + `</p>`
}

func emph(text string) string {
	return `<strong class="lb-h" style="color:` + colorText + `;font-weight:700">` + text + `</strong>`
}

// pill is a small rounded label, such as a match score.
func pill(text string, tone Tone) string {
	p := paletteFor(tone)
	return `<span class="` + p.boxClass + ` ` + p.textClass + `" style="display:inline-block;background-color:` + p.bg + `;border:1px solid ` + p.line + `;color:` + p.text + `;font-size:11px;font-weight:700;line-height:1.3;padding:4px 10px;border-radius:999px">` + text + `</span>`
}

// button is a bulletproof call to action. Outlook for Windows ignores padding
// and radius on links, so it gets a VML roundrect; every other client gets the
// table button. Both are emitted as markers and swapped in after execution —
// html/template strips the conditional comments they need. The URL rides a
// data-*-url attribute so html/template still filters javascript: and friends.
func button(href, label string) string {
	return buttonVariant(href, label, false)
}

func ghostButton(href, label string) string {
	return buttonVariant(href, label, true)
}

func buttonVariant(href, label string, ghost bool) string {
	// A border on a table cell drops its radius in most engines, so the ghost
	// variant draws its outline on the link instead.
	variant, cellClass, cellBg, border := "primary", "lb-btn", colorTile2, ""
	linkClass, linkColor := "lb-btn-t", colorInk
	if ghost {
		variant, cellClass, cellBg, border = "ghost", "lb-card", colorSurface, `border:1.5px solid `+colorBorder+`;border-radius:999px;`
		linkClass, linkColor = "lb-a lb-ghost", colorBrand
	}
	// The arrow is the primary action's tell; it stays out of the VML twin and
	// the text part, where it would read as a stray glyph.
	arrow, shadow := "", ""
	if !ghost {
		arrow = textSkip(`<span class="lb-btn-t" style="color:` + colorTeal + `;font-weight:800">&nbsp;&nbsp;&rarr;</span>`)
		shadow = `box-shadow:0 8px 20px rgba(6,22,21,0.22);`
	}
	return `<span data-lb-vml-url="` + href + `" data-lb-vml-label="` + label + `" data-lb-vml-variant="` + variant + `"></span>` + notMsoOpenMarker +
		`<table class="lb-btn-table" role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr><td class="` + cellClass + `" align="center" bgcolor="` + cellBg + `" style="background-color:` + cellBg + `;border-radius:999px;` + shadow + `">` +
		`<a class="lb-btn-link ` + linkClass + `" href="` + href + `" target="_blank" rel="noopener" style="display:inline-block;` + border + `padding:15px 32px;font-family:` + fontStack + `;font-size:16px;font-weight:700;line-height:1.2;color:` + linkColor + `;text-decoration:none;text-align:center;letter-spacing:-0.005em">` + label + arrow + `</a>` +
		`</td></tr></table>` + notMsoCloseMarker
}

// ctaBlock is the primary action and the copy-this-link fallback for clients
// that break buttons. The fallback is left out of the plain-text part, where
// the link is already printed.
func ctaBlock(href, label string) string {
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:8px 0 24px">
  <tr><td align="center">` + button(href, label) + `</td></tr>
  <tr><td align="center" class="lb-f" style="padding:14px 8px 0;color:` + colorFaint + `;font-size:11px;line-height:1.55">` + textSkip(`Button not working? Copy and paste this link:<br><a class="lb-a" href="`+href+`" style="color:`+colorBrand+`;text-decoration:underline;word-break:break-all">`+href+`</a>`) + `</td></tr>
</table>`
}

// panel is a tinted box with a colored rail on its left edge.
func panel(boxClass, bg, line, rail, padding, inner string) string {
	return boxTable + `<tr><td class="` + boxClass + `" bgcolor="` + bg + `" style="background-color:` + bg + `;border:1px solid ` + line + `;border-left:4px solid ` + rail + `;border-radius:14px;padding:` + padding + `">` + inner + `</td></tr></table>`
}

// callout is a tinted box with a bold lead line.
func callout(tone Tone, title, body string) string {
	p := paletteFor(tone)
	titleColor, titleClass, rail := colorText, "lb-h", colorTeal
	if tone != ToneNeutral {
		titleColor, titleClass, rail = p.text, p.textClass, p.text
	}
	return panel(p.boxClass, p.bg, p.line, rail, "14px 18px",
		`<p class="`+titleClass+`" style="margin:0 0 3px;color:`+titleColor+`;font-size:14px;font-weight:800;line-height:1.45">`+title+`</p>`+
			`<p class="lb-p" style="margin:0;color:`+colorMuted+`;font-size:14px;line-height:1.6">`+body+`</p>`)
}

// quote sets a sender's personal note apart.
func quote(text string) string {
	return panel("lb-ok", colorOkBg, colorOkLine, colorGreen, "16px 20px",
		`<p class="lb-p" style="margin:0;color:`+colorMuted+`;font-size:16px;line-height:1.6;font-style:italic">&ldquo;`+text+`&rdquo;</p>`)
}

// statRow lays out up to three value/label tiles side by side, on phones too.
type statTile struct{ value, label string }

func statRow(tiles ...statTile) string {
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:2px 0 20px"><tr>`)
	n := max(len(tiles), 1)
	width := strconv.Itoa(100 / n)
	for i, t := range tiles {
		pad := ""
		if i < n-1 {
			pad = ` style="padding-right:10px"`
		}
		b.WriteString(`<td width="` + width + `%" valign="top"` + pad + `>` + statCell(t.value, t.label) + `</td>`)
	}
	b.WriteString(`</tr></table>`)
	return b.String()
}

func statCell(value, label string) string {
	return textOnly(label+`: `+value) + textSkip(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr><td class="lb-alt lb-stat-tile" bgcolor="`+colorSurfaceAlt+`" style="background-color:`+colorSurfaceAlt+`;border:1px solid `+colorBorder+`;border-top:3px solid `+colorTeal+`;border-radius:14px;padding:12px 14px 13px">`+
		`<p class="lb-h lb-stat" style="margin:0 0 3px;color:`+colorText+`;font-size:22px;font-weight:800;letter-spacing:-0.025em;line-height:1.2">`+value+`</p>`+
		`<p class="lb-f" style="margin:0;color:`+colorFaint+`;font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;line-height:1.4">`+label+`</p>`+
		`</td></tr></table>`)
}

// steps is a numbered "what happens next" list.
type stepItem struct{ title, body string }

func steps(heading string, items ...stepItem) string {
	var b strings.Builder
	b.WriteString(sectionLabel(heading))
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 14px">`)
	for i, it := range items {
		b.WriteString(stepRow(strconv.Itoa(i+1), it.title, it.body))
	}
	b.WriteString(`</table>`)
	return b.String()
}

func stepRow(num, title, body string) string {
	return `<tr><td width="40" valign="top" style="width:40px;padding:0 0 14px">` + textSkip(numberBadge(num)) + `</td>` +
		`<td valign="top" style="padding:3px 0 14px">` +
		`<p class="lb-p" style="margin:0;color:` + colorMuted + `;font-size:14px;line-height:1.55">` +
		`<strong class="lb-h" style="color:` + colorText + `;font-size:15px;font-weight:700;line-height:1.6">` + textOnly(num+`. `) + title + `</strong><br>` + body + `</p>` +
		`</td></tr>`
}

func numberBadge(num string) string {
	return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="lb-btn lb-btn-t" width="28" height="28" align="center" valign="middle" bgcolor="` + colorTile2 + `" style="width:28px;height:28px;border-radius:999px;background-color:` + colorTile2 + `;color:` + colorTeal + `;font-family:` + monoStack + `;font-size:13px;font-weight:700;line-height:28px;text-align:center">` + num + `</td></tr></table>`
}

// divider is a hairline rule.
func divider() string {
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:2px 0 16px"><tr><td class="lb-rule" height="1" bgcolor="` + colorBorder + `" style="height:1px;background-color:` + colorBorder + `;font-size:0;line-height:0">&nbsp;</td></tr></table>`
}

// ---------------------------------------------------------------------------
// Runtime funcs. They run during Execute with data in hand, so each one
// escapes what it is given before returning template.HTML.

// heroBlock is the banner row at the top of the card, or nothing.
func heroBlock(key string) template.HTML {
	key = validHero(key)
	if key == "" {
		return ""
	}
	src := html.EscapeString(heroURL(key))
	alt := html.EscapeString(heroAlt[key])
	return template.HTML(`<tr><td class="lb-hero" bgcolor="` + colorTile + `" style="background-color:` + colorTile + `;font-size:0;line-height:0;border-radius:20px 20px 0 0">` + //nolint:gosec // src/alt escaped above; rest are package constants
		`<img src="` + src + `" width="` + strconv.Itoa(heroWidth) + `" height="` + strconv.Itoa(heroHeight) + `" alt="` + alt + `" style="display:block;width:100%;max-width:` + strconv.Itoa(heroWidth) + `px;height:auto;border:0;border-radius:20px 20px 0 0;color:` + colorInk + `;font-family:` + fontStack + `;font-size:12px;line-height:1.4;text-align:center;background-color:` + colorTile + `">` +
		`</td></tr>`)
}

func markSrc() string { return markURL() }

// capabilityGrid renders the showcase: one tinted panel with icon rows two to
// a line, one to a line on phones.
func capabilityGrid(keys []string) template.HTML {
	caps := resolveCapabilities(keys)
	if len(caps) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString(sectionLabel("What you can do on LinearBits"))
	b.WriteString(boxTable + `<tr><td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;padding:18px 16px 4px">`)
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%">`)
	for i := 0; i < len(caps); i += 2 {
		b.WriteString(`<tr><td class="lb-col" width="50%" valign="top" style="width:50%;padding:0 8px 12px 0">` + capabilityCell(caps[i]) + `</td>`)
		if i+1 < len(caps) {
			b.WriteString(`<td class="lb-col" width="50%" valign="top" style="width:50%;padding:0 0 12px 8px">` + capabilityCell(caps[i+1]) + `</td>`)
		} else {
			b.WriteString(`<td class="lb-col lb-hide-sm" width="50%" style="width:50%">&nbsp;</td>`)
		}
		b.WriteString(`</tr>`)
	}
	b.WriteString(`</table></td></tr></table>`)
	return template.HTML(b.String()) //nolint:gosec // dynamic values escaped inside capabilityCell
}

func capabilityCell(c Capability) string {
	src := html.EscapeString(artURL(c.Icon + ".png"))
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
		`<td width="48" valign="top" style="width:48px;padding-right:12px"><img src="` + src + `" width="36" height="36" alt="" style="display:block;width:36px;height:36px;border:0;border-radius:10px"></td>` +
		`<td valign="top"><p class="lb-p" style="margin:0;color:` + colorMuted + `;font-size:13px;line-height:1.5">` +
		`<strong class="lb-h" style="color:` + colorText + `;font-size:14px;font-weight:700;line-height:1.6">` + textOnly("- ") + html.EscapeString(c.Title) + `</strong><br>` + html.EscapeString(c.Body) + `</p></td>` +
		`</tr></table>`
}

// highlightList is a checklist of short lines.
func highlightList(items []string) template.HTML {
	var rows strings.Builder
	for _, item := range items {
		if item = strings.TrimSpace(item); item == "" {
			continue
		}
		rows.WriteString(`<tr><td width="30" valign="top" style="width:30px;padding:2px 0 10px">` + textSkip(`<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="lb-ok lb-ok-t" width="20" height="20" align="center" valign="middle" bgcolor="`+colorOkBg+`" style="width:20px;height:20px;border-radius:999px;background-color:`+colorOkBg+`;color:`+colorOkText+`;font-size:11px;font-weight:800;line-height:20px;text-align:center">&#10003;</td></tr></table>`) + `</td>` +
			`<td valign="top" class="lb-p" style="padding:0 0 10px;color:` + colorMuted + `;font-size:15px;line-height:1.55">` + textOnly("- ") + formatRichPlainText(item) + `</td></tr>`)
	}
	if rows.Len() == 0 {
		return ""
	}
	return template.HTML(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:2px 0 14px">` + rows.String() + `</table>`) //nolint:gosec // items escaped via formatRichPlainText
}

// Stat is one figure in a notification's stat row.
type Stat struct {
	Value string
	Label string
}

func statTiles(stats []Stat) template.HTML {
	tiles := make([]statTile, 0, 3)
	for _, s := range stats {
		if strings.TrimSpace(s.Value) == "" {
			continue
		}
		tiles = append(tiles, statTile{html.EscapeString(s.Value), html.EscapeString(s.Label)})
		if len(tiles) == 3 {
			break
		}
	}
	if len(tiles) == 0 {
		return ""
	}
	return template.HTML(statRow(tiles...)) //nolint:gosec // tile Value/Label escaped above
}

// Step is one numbered item in a notification's "what happens next" list.
type Step struct {
	Title string
	Body  string
}

func stepList(heading string, items []Step) template.HTML {
	var rows []stepItem
	for _, it := range items {
		if strings.TrimSpace(it.Title) == "" {
			continue
		}
		rows = append(rows, stepItem{html.EscapeString(it.Title), formatRichPlainText(it.Body)})
	}
	if len(rows) == 0 {
		return ""
	}
	if strings.TrimSpace(heading) == "" {
		heading = "Next steps"
	}
	return template.HTML(steps(html.EscapeString(heading), rows...)) //nolint:gosec // heading/Title escaped, Body via formatRichPlainText
}

func toneCallout(tone, title, body string) template.HTML {
	if strings.TrimSpace(title) == "" && strings.TrimSpace(body) == "" {
		return ""
	}
	return template.HTML(callout(normalizeTone(tone), html.EscapeString(title), formatRichPlainText(body))) //nolint:gosec // tone normalized, title/body escaped
}

func toneEyebrow(tone, text string) template.HTML {
	return template.HTML(eyebrow(html.EscapeString(text), normalizeTone(tone))) //nolint:gosec // text escaped, tone normalized
}

// richText turns composed copy into paragraphs: a blank line starts a new
// paragraph, a single newline is a line break, a block of "- " or "1. " lines
// is a list, and http(s) URLs become links. Everything is escaped first.
func richText(s string) template.HTML {
	normalized := strings.ReplaceAll(strings.ReplaceAll(s, "\r\n", "\n"), "\r", "\n")
	var b strings.Builder
	for _, block := range strings.Split(normalized, "\n\n") {
		if strings.TrimSpace(block) == "" {
			continue
		}
		lines := strings.Split(strings.Trim(block, "\n"), "\n")
		if len(lines) > 1 && isPlainHeading(strings.TrimSpace(lines[0])) && len(strings.Fields(lines[0])) > 1 {
			if q, ok := quotedLines(lines[1:]); ok {
				b.WriteString(sectionLabel(html.EscapeString(strings.TrimSpace(lines[0]))) + q)
				continue
			}
		}
		if q, ok := quotedLines(lines); ok {
			b.WriteString(q)
			continue
		}
		if items, ordered, ok := listItems(lines); ok {
			b.WriteString(renderList(items, ordered))
			continue
		}
		b.WriteString(`<p class="lb-p" style="` + pStyle + `">`)
		for i, line := range lines {
			if i > 0 {
				b.WriteString("<br>")
			}
			b.WriteString(formatRichPlainText(line))
		}
		b.WriteString(`</p>`)
	}
	return template.HTML(b.String()) //nolint:gosec // dynamic values escaped inside capabilityCell
}

// listItems reports whether every line is a bullet ("- ", "* ", "• ") or
// every line a numbered item ("1. ", "2) "), and returns the items without
// their markers.
func listItems(lines []string) (items []string, ordered, ok bool) {
	items = make([]string, 0, len(lines))
	for i, raw := range lines {
		item, num, isItem := stripListMarker(strings.TrimSpace(raw))
		if !isItem || (i > 0 && num != ordered) {
			return nil, false, false
		}
		ordered = num
		items = append(items, item)
	}
	return items, ordered, len(items) > 0
}

func stripListMarker(line string) (item string, numbered, ok bool) {
	for _, m := range []string{"- ", "* ", "• "} {
		if strings.HasPrefix(line, m) && strings.TrimSpace(line[len(m):]) != "" {
			return strings.TrimSpace(line[len(m):]), false, true
		}
	}
	i := 0
	for i < len(line) && i < 3 && line[i] >= '0' && line[i] <= '9' {
		i++
	}
	if i > 0 && i+1 < len(line) && (line[i] == '.' || line[i] == ')') && line[i+1] == ' ' {
		if rest := strings.TrimSpace(line[i+2:]); rest != "" {
			return rest, true, true
		}
	}
	return "", false, false
}

func renderList(items []string, ordered bool) string {
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 14px">`)
	for i, item := range items {
		marker, textMarker := `<span style="color:`+colorTeal+`;font-size:11px">&#9632;</span>`, "- "
		if ordered {
			n := strconv.Itoa(i + 1)
			marker, textMarker = `<span class="lb-a" style="color:`+colorBrand+`;font-size:13px;font-weight:800">`+n+`.</span>`, n+". "
		}
		b.WriteString(`<tr><td width="22" valign="top" style="width:22px;padding:0 0 6px;line-height:1.6">` + textSkip(marker) + `</td>` +
			`<td valign="top" class="lb-p" style="padding:0 0 6px;color:` + colorMuted + `;font-size:16px;line-height:1.6">` + textOnly(textMarker) + formatRichPlainText(item) + `</td></tr>`)
	}
	b.WriteString(`</table>`)
	return b.String()
}

// postalAddressLine prints the configured postal address (MAIL_POSTAL_ADDRESS),
// which CAN-SPAM wants on any mail with a marketing purpose.
func postalAddressLine() template.HTML {
	addr := currentPostalAddress()
	if addr == "" {
		return ""
	}
	return template.HTML(`<p class="lb-f" style="margin:0 0 4px;color:` + colorFaint + `;font-size:11px;line-height:1.5">` + html.EscapeString(addr) + `</p>`) //nolint:gosec // addr escaped
}

// initialTile is a company's first letter on a tinted square: the job card's
// logo stand-in, since mail cannot fetch a company's real mark reliably.
func initialTile(name string) template.HTML {
	letter := "?"
	for _, r := range strings.TrimSpace(name) {
		letter = strings.ToUpper(string(r))
		break
	}
	return template.HTML(`<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="lb-btn lb-btn-t" width="40" height="40" align="center" valign="middle" bgcolor="` + colorTile2 + `" style="width:40px;height:40px;border-radius:12px;background-color:` + colorTile2 + `;color:` + colorTeal + `;font-family:` + monoStack + `;font-size:17px;font-weight:700;line-height:40px;text-align:center">` + html.EscapeString(letter) + `</td></tr></table>`) //nolint:gosec // letter escaped
}

// quotedLines renders a block of "> " lines — a quoted original message — as
// a quote panel, or reports that the block is not one.
func quotedLines(lines []string) (string, bool) {
	var parts []string
	for _, raw := range lines {
		line := strings.TrimSpace(raw)
		if !strings.HasPrefix(line, ">") {
			return "", false
		}
		parts = append(parts, strings.TrimSpace(strings.TrimPrefix(line, ">")))
	}
	if len(parts) == 0 {
		return "", false
	}
	var body strings.Builder
	for i, part := range parts {
		if i > 0 {
			body.WriteString("<br>")
		}
		body.WriteString(textOnly("> ") + linkifyPlainText(part))
	}
	return panel("lb-alt", colorSurfaceAlt, colorBorder, colorTeal, "14px 18px",
		`<p class="lb-p" style="margin:0;color:`+colorMuted+`;font-size:15px;line-height:1.6;font-style:italic">`+body.String()+`</p>`), true
}
