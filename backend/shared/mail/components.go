package mail

import (
	"html"
	"html/template"
	"regexp"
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
	return template.HTML(`<tr><td class="lb-hero" bgcolor="` + colorTile + `" style="background-color:` + colorTile + `;font-size:0;line-height:0;border-radius:20px 20px 0 0">` +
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
	return template.HTML(b.String())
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
	return template.HTML(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:2px 0 14px">` + rows.String() + `</table>`)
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
	return template.HTML(statRow(tiles...))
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
	return template.HTML(steps(html.EscapeString(heading), rows...))
}

func toneCallout(tone, title, body string) template.HTML {
	if strings.TrimSpace(title) == "" && strings.TrimSpace(body) == "" {
		return ""
	}
	return template.HTML(callout(normalizeTone(tone), html.EscapeString(title), formatRichPlainText(body)))
}

func toneEyebrow(tone, text string) template.HTML {
	return template.HTML(eyebrow(html.EscapeString(text), normalizeTone(tone)))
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
	return template.HTML(b.String())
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
	return template.HTML(`<p class="lb-f" style="margin:0 0 4px;color:` + colorFaint + `;font-size:11px;line-height:1.5">` + html.EscapeString(addr) + `</p>`)
}

// initialTile is a company's first letter on a tinted square: the job card's
// logo stand-in, since mail cannot fetch a company's real mark reliably.
func initialTile(name string) template.HTML {
	letter := "?"
	for _, r := range strings.TrimSpace(name) {
		letter = strings.ToUpper(string(r))
		break
	}
	return template.HTML(`<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="lb-btn lb-btn-t" width="40" height="40" align="center" valign="middle" bgcolor="` + colorTile2 + `" style="width:40px;height:40px;border-radius:12px;background-color:` + colorTile2 + `;color:` + colorTeal + `;font-family:` + monoStack + `;font-size:17px;font-weight:700;line-height:40px;text-align:center">` + html.EscapeString(letter) + `</td></tr></table>`)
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

var (
	inlineBoldRe = regexp.MustCompile(`\*\*([^*\n]+?)\*\*`)
	inlineCodeRe = regexp.MustCompile("`([^`\n]+?)`")
)

// formatRichPlainText escapes plaintext, turns **bold** and `code` into styled
// inline elements, and turns http(s) URLs into links. Escaping always happens
// first, and URLs are never touched by inline formatting.
func formatRichPlainText(text string) string {
	var out strings.Builder
	for len(text) > 0 {
		httpIndex := strings.Index(text, "http://")
		httpsIndex := strings.Index(text, "https://")
		start := httpIndex
		if start < 0 || (httpsIndex >= 0 && httpsIndex < start) {
			start = httpsIndex
		}
		if start < 0 {
			out.WriteString(applyInlineStyle(html.EscapeString(text)))
			break
		}
		out.WriteString(applyInlineStyle(html.EscapeString(text[:start])))
		remaining := text[start:]
		end := len(remaining)
		if i := strings.IndexAny(remaining, " \t\n"); i >= 0 {
			end = i
		}
		url, suffix := splitPlainTextURL(remaining[:end])
		escapedURL := html.EscapeString(url)
		out.WriteString(`<a class="lb-a" href="` + escapedURL + `" style="color:` + colorBrand + `;text-decoration:underline;word-break:break-all">` + escapedURL + `</a>`)
		out.WriteString(applyInlineStyle(html.EscapeString(suffix)))
		text = remaining[end:]
	}
	return out.String()
}

func applyInlineStyle(escaped string) string {
	styled := inlineBoldRe.ReplaceAllString(escaped, `<strong class="lb-h" style="color:`+colorText+`;font-weight:700">$1</strong>`)
	styled = inlineCodeRe.ReplaceAllString(styled, `<code class="lb-code-inline" style="font-family:`+monoStack+`;font-size:13px;background-color:`+colorSurfaceAlt+`;border:1px solid `+colorBorder+`;border-radius:6px;padding:1px 4px;color:`+colorText+`">$1</code>`)
	return styled
}

// difficultyTone maps a problem difficulty label to a semantic badge tone.
func difficultyTone(diff string) Tone {
	switch strings.ToLower(strings.TrimSpace(diff)) {
	case "easy":
		return ToneSuccess
	case "medium":
		return ToneWarning
	case "hard":
		return ToneDanger
	default:
		return ToneNeutral
	}
}

// featureShowcaseCard renders a dark-tile signature feature preview card used
// by feature spotlight emails to make one capability feel tactile and immediate.
func featureShowcaseCard(eyebrowText, title, body, meta, ctaText, ctaURL string) template.HTML {
	if strings.TrimSpace(title) == "" && strings.TrimSpace(body) == "" {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:12px 0 22px">`)
	b.WriteString(`<tr><td bgcolor="` + colorTile2 + `" style="background-color:` + colorTile2 + `;border:1px solid ` + darkBorder + `;border-top:3px solid ` + colorTeal + `;border-radius:16px;padding:22px 24px">`)
	if e := strings.TrimSpace(eyebrowText); e != "" {
		b.WriteString(`<p style="margin:0 0 8px;color:` + colorTeal + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;line-height:1.4">` + html.EscapeString(e) + `</p>`)
	}
	if t := strings.TrimSpace(title); t != "" {
		b.WriteString(`<p style="margin:0 0 8px;color:` + colorInk + `;font-size:20px;font-weight:800;letter-spacing:-0.02em;line-height:1.28">` + html.EscapeString(t) + `</p>`)
	}
	if d := strings.TrimSpace(body); d != "" {
		b.WriteString(`<p style="margin:0 0 14px;color:` + darkMuted + `;font-size:14px;line-height:1.6">` + html.EscapeString(d) + `</p>`)
	}
	if m := strings.TrimSpace(meta); m != "" {
		b.WriteString(`<p style="margin:0 0 14px;color:` + colorGold + `;font-family:` + monoStack + `;font-size:12px;font-weight:700;line-height:1.4">` + html.EscapeString(m) + `</p>`)
	}
	if safe := strings.TrimSpace(ctaURL); isHTTPURL(safe) {
		label := strings.TrimSpace(ctaText)
		if label == "" {
			label = "Open in LinearBits"
		}
		b.WriteString(`<p style="margin:0"><a href="` + html.EscapeString(safe) + `" target="_blank" rel="noopener" style="color:` + colorGreen + `;font-size:14px;font-weight:800;text-decoration:none">` + html.EscapeString(label) + `&nbsp;&rarr;</a></p>`)
	}
	b.WriteString(`</td></tr></table>`)
	return template.HTML(b.String())
}

// codePromptCard renders an interactive-style coding challenge prompt box with
// difficulty, complexity targets, and a dark monospace Example Input/Output block.
func codePromptCard(title, difficulty, timeTarget, spaceTarget, summary, exampleIn, exampleOut string) template.HTML {
	if strings.TrimSpace(title) == "" {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:12px 0 22px">`)
	b.WriteString(`<tr><td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;padding:20px 22px">`)
	b.WriteString(`<p style="margin:0 0 10px;line-height:1.4">`)
	if d := strings.TrimSpace(difficulty); d != "" {
		b.WriteString(pill(html.EscapeString(d), difficultyTone(d)))
	}
	if tt := strings.TrimSpace(timeTarget); tt != "" {
		b.WriteString(`&nbsp;&nbsp;<span class="lb-chip lb-a" style="display:inline-block;background-color:` + colorChipBg + `;border:1px solid ` + colorChipLine + `;border-radius:999px;padding:4px 10px;color:` + colorBrand + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;line-height:1.3">Time ` + html.EscapeString(tt) + `</span>`)
	}
	if st := strings.TrimSpace(spaceTarget); st != "" {
		b.WriteString(`&nbsp;&nbsp;<span class="lb-chip lb-a" style="display:inline-block;background-color:` + colorChipBg + `;border:1px solid ` + colorChipLine + `;border-radius:999px;padding:4px 10px;color:` + colorBrand + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;line-height:1.3">Space ` + html.EscapeString(st) + `</span>`)
	}
	b.WriteString(`</p>`)
	b.WriteString(`<p class="lb-h" style="margin:0 0 8px;color:` + colorText + `;font-size:19px;font-weight:800;letter-spacing:-0.02em;line-height:1.3">` + html.EscapeString(title) + `</p>`)
	if s := strings.TrimSpace(summary); s != "" {
		b.WriteString(`<p class="lb-p" style="margin:0 0 14px;color:` + colorMuted + `;font-size:14px;line-height:1.6">` + formatRichPlainText(s) + `</p>`)
	}
	if strings.TrimSpace(exampleIn) != "" || strings.TrimSpace(exampleOut) != "" {
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr><td bgcolor="` + colorTile + `" style="background-color:` + colorTile + `;border:1px solid ` + darkBorder + `;border-radius:12px;padding:14px 16px">`)
		b.WriteString(textSkip(`<p style="margin:0 0 8px;font-size:10px;line-height:1"><span style="color:#ff9b85">&#9679;</span>&nbsp;<span style="color:` + colorGold + `">&#9679;</span>&nbsp;<span style="color:` + colorGreen + `">&#9679;</span></p>`))
		if in := strings.TrimSpace(exampleIn); in != "" {
			b.WriteString(`<p style="margin:0 0 4px;color:` + darkFaint + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase">Input</p>`)
			b.WriteString(`<p style="margin:0 0 10px;color:` + colorInk + `;font-family:` + monoStack + `;font-size:13px;line-height:1.5;word-break:break-word">` + html.EscapeString(in) + `</p>`)
		}
		if out := strings.TrimSpace(exampleOut); out != "" {
			b.WriteString(`<p style="margin:0 0 4px;color:` + darkFaint + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase">Output</p>`)
			b.WriteString(`<p style="margin:0;color:` + colorGreen + `;font-family:` + monoStack + `;font-size:13px;font-weight:700;line-height:1.5;word-break:break-word">` + html.EscapeString(out) + `</p>`)
		}
		b.WriteString(`</td></tr></table>`)
	}
	b.WriteString(`</td></tr></table>`)
	return template.HTML(b.String())
}

// ActivityDay is one day cell in a 7-day momentum strip.
type ActivityDay struct {
	Label  string // e.g. "Mon"
	Active bool
}

// activityWeekStrip renders a 7-day visual momentum bar (Mon–Sun) built with
// pure email-safe table cells.
func activityWeekStrip(days []ActivityDay) template.HTML {
	if len(days) == 0 {
		return ""
	}
	var b strings.Builder
	var activeLabels []string
	for _, d := range days {
		if d.Active && strings.TrimSpace(d.Label) != "" {
			activeLabels = append(activeLabels, d.Label)
		}
	}
	b.WriteString(sectionLabel("Your 7-day rhythm"))
	if len(activeLabels) > 0 {
		b.WriteString(textOnly("Active days: " + strings.Join(activeLabels, ", ")))
	}
	b.WriteString(textSkip(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 20px"><tr>`))
	for i, d := range days {
		if i > 0 {
			b.WriteString(textSkip(`<td width="6" style="width:6px;font-size:0;line-height:0">&nbsp;</td>`))
		}
		if d.Active {
			b.WriteString(textSkip(`<td align="center" bgcolor="` + colorTile2 + `" style="background-color:` + colorTile2 + `;border:1px solid ` + colorGreen + `;border-radius:12px;padding:10px 4px;text-align:center">` +
				`<p style="margin:0 0 4px;color:` + colorGreen + `;font-size:14px;font-weight:800;line-height:1">&#10003;</p>` +
				`<p style="margin:0;color:` + colorInk + `;font-family:` + monoStack + `;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;line-height:1.2">` + html.EscapeString(d.Label) + `</p>` +
				`</td>`))
		} else {
			b.WriteString(textSkip(`<td class="lb-day-off" align="center" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:12px;padding:10px 4px;text-align:center">` +
				`<p class="lb-f" style="margin:0 0 4px;color:` + colorBorder + `;font-size:14px;font-weight:700;line-height:1">&middot;</p>` +
				`<p class="lb-f" style="margin:0;color:` + colorFaint + `;font-family:` + monoStack + `;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;line-height:1.2">` + html.EscapeString(d.Label) + `</p>` +
				`</td>`))
		}
	}
	b.WriteString(textSkip(`</tr></table>`))
	return template.HTML(b.String())
}

// QuickOption is one clickable card in a comeback spark or prep playbook email.
type QuickOption struct {
	Tag        string // e.g. "2 min", "Stage 1 · 15 min"
	Title      string
	Body       string
	ActionText string
	ActionURL  string
}

func quickOptionList(heading string, items []QuickOption) template.HTML {
	if len(items) == 0 {
		return ""
	}
	var b strings.Builder
	if h := strings.TrimSpace(heading); h != "" {
		b.WriteString(sectionLabel(html.EscapeString(h)))
	}
	for _, it := range items {
		if strings.TrimSpace(it.Title) == "" {
			continue
		}
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 12px"><tr>`)
		b.WriteString(`<td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-left:4px solid ` + colorTeal + `;border-radius:14px;padding:16px 18px">`)
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr>`)
		b.WriteString(`<td class="lb-digest-meta" valign="top">`)
		if tag := strings.TrimSpace(it.Tag); tag != "" {
			b.WriteString(`<p style="margin:0 0 6px;line-height:1">` + pill(html.EscapeString(tag), ToneNeutral) + `</p>`)
		}
		b.WriteString(`<p class="lb-h" style="margin:0 0 4px;color:` + colorText + `;font-size:16px;font-weight:800;letter-spacing:-0.015em;line-height:1.3">` + html.EscapeString(it.Title) + `</p>`)
		if body := strings.TrimSpace(it.Body); body != "" {
			b.WriteString(`<p class="lb-p" style="margin:0;color:` + colorMuted + `;font-size:14px;line-height:1.55">` + formatRichPlainText(body) + `</p>`)
		}
		b.WriteString(`</td>`)
		if safe := strings.TrimSpace(it.ActionURL); isHTTPURL(safe) {
			label := strings.TrimSpace(it.ActionText)
			if label == "" {
				label = "Start"
			}
			b.WriteString(`<td class="lb-opt-cta" align="right" valign="middle" style="padding-left:14px;white-space:nowrap">` +
				`<a class="lb-a" href="` + html.EscapeString(safe) + `" target="_blank" rel="noopener" style="color:` + colorBrand + `;font-size:13px;font-weight:800;text-decoration:none">` + html.EscapeString(label) + `&nbsp;&rarr;</a></td>`)
		}
		b.WriteString(`</tr></table></td></tr></table>`)
	}
	return template.HTML(b.String())
}

// milestoneBanner renders a high-impact dark/gold celebration badge card.
func milestoneBanner(badgeLabel, metric, caption string) template.HTML {
	if strings.TrimSpace(metric) == "" && strings.TrimSpace(badgeLabel) == "" {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:12px 0 22px">`)
	b.WriteString(`<tr><td align="center" bgcolor="` + colorTile2 + `" style="background-color:` + colorTile2 + `;border:1px solid ` + darkBorder + `;border-top:4px solid ` + colorGold + `;border-radius:18px;padding:24px 20px;text-align:center">`)
	if bl := strings.TrimSpace(badgeLabel); bl != "" {
		b.WriteString(`<p style="margin:0 0 8px;color:` + colorGold + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;line-height:1.4">` + html.EscapeString(bl) + `</p>`)
	}
	if m := strings.TrimSpace(metric); m != "" {
		b.WriteString(`<p style="margin:0 0 8px;color:` + colorInk + `;font-size:32px;font-weight:800;letter-spacing:-0.03em;line-height:1.15">` + html.EscapeString(m) + `</p>`)
	}
	if c := strings.TrimSpace(caption); c != "" {
		b.WriteString(`<p style="margin:0;color:` + darkMuted + `;font-size:14px;line-height:1.55">` + html.EscapeString(c) + `</p>`)
	}
	b.WriteString(`</td></tr></table>`)
	return template.HTML(b.String())
}

// LaunchFeature is one highlighted capability card in a product launch email.
type LaunchFeature struct {
	Badge     string
	Title     string
	Body      string
	ActionURL string
	Action    string
}

func launchFeatureCards(items []LaunchFeature) template.HTML {
	if len(items) == 0 {
		return ""
	}
	var b strings.Builder
	for _, f := range items {
		if strings.TrimSpace(f.Title) == "" {
			continue
		}
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 14px"><tr>`)
		b.WriteString(`<td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;padding:18px 20px">`)
		if badge := strings.TrimSpace(f.Badge); badge != "" {
			b.WriteString(`<p style="margin:0 0 8px;line-height:1">` + pill(html.EscapeString(badge), ToneSuccess) + `</p>`)
		}
		b.WriteString(`<p class="lb-h" style="margin:0 0 6px;color:` + colorText + `;font-size:17px;font-weight:800;letter-spacing:-0.015em;line-height:1.3">` + html.EscapeString(f.Title) + `</p>`)
		if body := strings.TrimSpace(f.Body); body != "" {
			b.WriteString(`<p class="lb-p" style="margin:0 0 12px;color:` + colorMuted + `;font-size:14px;line-height:1.6">` + formatRichPlainText(body) + `</p>`)
		}
		if safe := strings.TrimSpace(f.ActionURL); isHTTPURL(safe) {
			label := strings.TrimSpace(f.Action)
			if label == "" {
				label = "Try it now"
			}
			b.WriteString(`<p style="margin:0"><a class="lb-a" href="` + html.EscapeString(safe) + `" target="_blank" rel="noopener" style="color:` + colorBrand + `;font-size:14px;font-weight:800;text-decoration:none">` + html.EscapeString(label) + `&nbsp;&rarr;</a></p>`)
		}
		b.WriteString(`</td></tr></table>`)
	}
	return template.HTML(b.String())
}
