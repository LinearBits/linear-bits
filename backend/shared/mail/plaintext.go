package mail

import (
	"html"
	"strings"
)

// PlainTextOptions dresses a plaintext body in the branded shell.
type PlainTextOptions struct {
	// Hero names a banner (Hero* constants). Empty keeps the compact shell
	// internal mail uses: no banner, band, dock or signature.
	Hero string
	// Label replaces the eyebrow; empty takes the hero's.
	Label string
	// Signature picks who signs: "team", "none", or a BigO City guide. Empty
	// follows the hero.
	Signature string
}

// WrapPlainText escapes plaintext, preserves its hierarchy, makes HTTP links
// usable, and wraps it in the branded shell.
func WrapPlainText(title, plainBody string) string {
	return WrapPlainTextWith(title, plainBody, PlainTextOptions{})
}

// WrapPlainTextWith is WrapPlainText with a banner and label.
//
// Plain-text mail is composed by its sender and read as-is in the text part,
// so the HTML is inferred from the text's own shape: a "Label:" line over a
// bare link is the button, a short run of "Label: value" facts under a
// sentence is a row of stat tiles, a short unpunctuated first line is a
// section label, and a closing "— LinearBits" block becomes the signature,
// with whatever follows it moved to the footer.
func WrapPlainTextWith(title, plainBody string, opts PlainTextOptions) string {
	return wrapPlainText(title, plainBody, opts, referenceMailFooter)
}

func wrapPlainText(title, plainBody string, opts PlainTextOptions, footer mailFooter) string {
	hero := validHero(opts.Hero)
	label := strings.TrimSpace(opts.Label)
	if label == "" {
		label = labelForHero(hero)
	}
	if label == "" {
		label = "LinearBits service message"
	}
	c := chromeFor(hero, opts.Signature)
	r := plainRenderer{customer: hero != "", signs: c.signature != SignatureNone}
	body := eyebrow(html.EscapeString(label), ToneNeutral)
	if title != "" {
		body += heading(html.EscapeString(title))
	}
	body += r.render(plainBody)
	preheader := strings.TrimSpace(title)
	if preheader == "" {
		preheader = "A service message from LinearBits."
	}
	p := staticChrome(hero, opts.Signature, "")
	p.title, p.preheader, p.body = html.EscapeString(preheader), html.EscapeString(preheader), body
	p.footer = r.footer
	if p.footer == "" {
		p.footer = footerReason("You received this service message from LinearBits.")
	}
	return finalizeEmailHTML(wrapLayout(p, false), footer)
}

// plainRenderer turns a plaintext body into blocks, remembering what it has
// already placed: one primary button per mail, and the sign-off's footer.
type plainRenderer struct {
	// customer mail may promote facts to stat tiles and links to buttons;
	// internal reports keep every fact in the table, where long values read
	// better.
	customer bool
	// signs is set when the shell prints a signature row, which is what lets a
	// written sign-off give way to it.
	signs   bool
	ctaUsed bool
	footer  string
}

func (r *plainRenderer) render(plainBody string) string {
	normalized := strings.ReplaceAll(strings.ReplaceAll(plainBody, "\r\n", "\n"), "\r", "\n")
	var blocks []string
	for _, raw := range strings.Split(normalized, "\n\n") {
		if block := strings.TrimSpace(raw); block != "" {
			blocks = append(blocks, block)
		}
	}
	// A closing sign-off is the signature row's job, and what follows it is
	// footer. Mail without a signature row keeps its sign-off as written, and
	// a body that is nothing but a sign-off is left alone.
	if n := len(blocks); n > 0 && r.signs {
		if before, rest, ok := signOff(blocks[n-1]); ok && (len(before) > 0 || n > 1) {
			blocks = blocks[:n-1]
			if len(before) > 0 {
				blocks = append(blocks, strings.Join(before, "\n"))
			}
			r.footer = signOffFooter(rest)
		}
	}
	// "Scheduling provided by LinearBits." closing a mail is attribution, not
	// copy: it reads as small print.
	var closing string
	if n := len(blocks); n > 1 && !strings.Contains(blocks[n-1], "\n") && strings.HasSuffix(strings.TrimSuffix(blocks[n-1], "."), " by LinearBits") {
		closing = smallPrint(html.EscapeString(blocks[n-1]))
		blocks = blocks[:n-1]
	}
	var out strings.Builder
	for _, block := range blocks {
		out.WriteString(r.renderBlock(block))
	}
	out.WriteString(closing)
	if out.Len() == 0 {
		return para("No additional details were provided.")
	}
	return out.String()
}

func (r *plainRenderer) renderBlock(block string) string {
	lines := strings.Split(block, "\n")
	for i := range lines {
		lines[i] = strings.TrimSpace(lines[i])
	}

	var out strings.Builder
	if lines[0] == "--" || lines[0] == "---" {
		out.WriteString(divider())
		lines = lines[1:]
	}
	if len(lines) == 0 {
		return out.String()
	}

	if section, ok := plainTextSectionTitle(lines[0]); ok {
		out.WriteString(sectionLabel(html.EscapeString(section)))
		lines = lines[1:]
	} else if isSectionHeading(lines) {
		out.WriteString(sectionLabel(html.EscapeString(lines[0])))
		lines = lines[1:]
	}
	if len(lines) == 0 {
		return out.String()
	}

	// "Continue in LinearBits:" over a bare link is the mail's action.
	if len(lines) == 2 && strings.HasSuffix(lines[0], ":") && isBareURL(lines[1]) {
		label := strings.TrimSpace(strings.TrimSuffix(lines[0], ":"))
		if label != "" && len([]rune(label)) <= 48 && !strings.Contains(label, "://") {
			out.WriteString(r.action(label, lines[1]))
			return out.String()
		}
	}

	if q, ok := quotedLines(lines); ok {
		out.WriteString(q)
		return out.String()
	}

	if items, ordered, ok := listItems(lines); ok {
		out.WriteString(renderList(items, ordered))
		return out.String()
	}

	if r.customer {
		if lead, stats, ok := plainTextStats(lines); ok {
			if len(lead) > 0 {
				out.WriteString(renderPlainTextParagraph(lead))
			}
			out.WriteString(statRow(stats...))
			return out.String()
		}
	}

	if rows, ok := plainTextMetadata(lines); ok {
		var facts, links []plainTextMetadataRow
		for _, row := range rows {
			if isBareURL(row.value) {
				links = append(links, row)
			} else {
				facts = append(facts, row)
			}
		}
		if len(facts) > 0 {
			out.WriteString(renderPlainTextMetadata(facts))
		}
		for _, link := range links {
			out.WriteString(r.action(link.label, link.value))
		}
		return out.String()
	}

	if len(lines) > 1 {
		if label, value, ok := plainTextKeyValue(lines[len(lines)-1]); ok && isHTTPURL(value) {
			out.WriteString(renderPlainTextParagraph(lines[:len(lines)-1]))
			out.WriteString(renderPlainTextAction(label, value))
			return out.String()
		}
	}
	out.WriteString(renderPlainTextParagraph(lines))
	return out.String()
}

// action is the mail's first link as its button, and any later one as a
// link panel, so a mail never has two competing primary actions. Only a link
// to LinearBits itself becomes the branded button: plain-text bodies carry
// text other people wrote (booking notes, quoted replies), and a "Confirm
// payment:" line over a stranger's link must not look like our call to
// action. Everything else shows its raw URL in a panel.
func (r *plainRenderer) action(label, value string) string {
	url, _ := splitPlainTextURL(value)
	if r.ctaUsed || !r.customer || !isOwnSite(url) {
		return renderPlainTextAction(label, value)
	}
	r.ctaUsed = true
	return ctaBlock(html.EscapeString(url), html.EscapeString(label))
}

// isOwnSite reports whether url points at this deploy's app or any
// linearbits.com host.
func isOwnSite(url string) bool {
	origin, ok := safeOrigin(url)
	if !ok {
		return false
	}
	if origin == currentSiteBaseURL() {
		return true
	}
	host := strings.TrimPrefix(origin, "https://")
	return host == "linearbits.com" || strings.HasSuffix(host, ".linearbits.com")
}

// signOffNames are the names a written sign-off may close with.
var signOffNames = map[string]bool{
	"linearbits": true, "the linearbits team": true, "linearbits team": true,
	"linearbits support": true, "the linearbits support team": true,
}

// signOff finds a closing sign-off in block — "— LinearBits", "-- The
// LinearBits team", or the "-- " separator over a name — and returns the
// lines before it and after it. A single hyphen is a list item, not a dash.
func signOff(block string) (before, rest []string, ok bool) {
	lines := strings.Split(block, "\n")
	for i := range lines {
		lines[i] = strings.TrimSpace(lines[i])
	}
	for i, line := range lines {
		next := i + 1
		switch {
		case line == "--" && next < len(lines) && signOffNames[signOffName(lines[next])]:
			next++
		case strings.HasPrefix(line, "—") || strings.HasPrefix(line, "–") || strings.HasPrefix(line, "--"):
			if !signOffNames[signOffName(strings.TrimLeft(line, "—–- "))] {
				continue
			}
		default:
			continue
		}
		for _, l := range lines[next:] {
			if l != "" {
				rest = append(rest, l)
			}
		}
		return lines[:i], rest, true
	}
	return nil, nil, false
}

func signOffName(s string) string {
	return strings.ToLower(strings.TrimSuffix(strings.TrimSpace(s), "."))
}

// signOffFooter turns the sign-off's trailing lines into footer lines: a
// "Label:" line over a bare link becomes that link.
func signOffFooter(lines []string) string {
	var b strings.Builder
	for i := 0; i < len(lines); i++ {
		line := lines[i]
		if strings.HasSuffix(line, ":") && i+1 < len(lines) && isBareURL(lines[i+1]) {
			url, _ := splitPlainTextURL(lines[i+1])
			b.WriteString(footerReason(footerLink(html.EscapeString(url), html.EscapeString(strings.TrimSuffix(line, ":")))))
			i++
			continue
		}
		b.WriteString(footerReason(linkifyPlainText(line)))
	}
	return b.String()
}

// isPlainHeading is a short, unpunctuated, capitalized line: "About this
// summary".
func isPlainHeading(line string) bool {
	if n := len([]rune(line)); n < 3 || n > 40 || isHTTPURL(line) {
		return false
	}
	if strings.ContainsAny(line[len(line)-1:], ".:,;!?)") || strings.Contains(line, ":") {
		return false
	}
	first := []rune(line)[0]
	return first >= 'A' && first <= 'Z'
}

// greetingWords open lines that are salutations or sign-offs, never headings.
var greetingWords = map[string]bool{
	"hi": true, "hello": true, "hey": true, "dear": true, "thanks": true, "thank": true,
	"cheers": true, "best": true, "regards": true, "sincerely": true, "welcome": true,
}

// isSectionHeading reports whether a block opens with a heading line over
// prose: "About this summary" above a sentence. A name over an address, or
// "Thanks" over a signature, is not one — the lines under a heading must end
// as a sentence does, and the heading must be two words or more.
func isSectionHeading(lines []string) bool {
	if len(lines) < 2 || !isPlainHeading(lines[0]) || anyKeyValue(lines[1:]) {
		return false
	}
	words := strings.Fields(lines[0])
	if len(words) < 2 || greetingWords[strings.ToLower(strings.Trim(words[0], ",.!"))] {
		return false
	}
	last := lines[len(lines)-1]
	return strings.HasSuffix(last, ".") || strings.HasSuffix(last, "!") || strings.HasSuffix(last, "?")
}

func anyKeyValue(lines []string) bool {
	for _, line := range lines {
		if _, _, ok := plainTextKeyValue(line); ok {
			return true
		}
	}
	return false
}

func isBareURL(value string) bool {
	return isHTTPURL(value) && !strings.ContainsAny(value, " \t")
}

// plainTextStats finds one to three short "Label: value" facts closing a
// block, under an optional lead sentence: "Due now: 4 problems." reads as a
// tile, not a table row.
func plainTextStats(lines []string) (lead []string, tiles []statTile, ok bool) {
	k := len(lines)
	for k > 0 {
		if _, _, isFact := statFact(lines[k-1]); !isFact {
			break
		}
		k--
	}
	facts := lines[k:]
	if len(facts) == 0 || len(facts) > 3 {
		return nil, nil, false
	}
	// A fact in the lead means the block is a table, not a sentence and its
	// figures.
	for _, line := range lines[:k] {
		if _, _, isKV := plainTextKeyValue(line); isKV {
			return nil, nil, false
		}
	}
	for _, line := range facts {
		label, value, _ := statFact(line)
		value = strings.TrimSuffix(value, ".")
		if isHTTPURL(value) || len([]rune(value)) > 24 || len([]rune(label)) > 28 {
			return nil, nil, false
		}
		tiles = append(tiles, statTile{html.EscapeString(value), html.EscapeString(label)})
	}
	return lines[:k], tiles, true
}

// statFact is a "Label: value" line written as a fact: a space after the
// colon and a label that is words. "See you at 9:00" is a sentence with a
// clock in it, not a fact labelled "See you at 9".
func statFact(line string) (label, value string, ok bool) {
	label, value, ok = plainTextKeyValue(line)
	if !ok {
		return "", "", false
	}
	i := strings.IndexByte(line, ':')
	if i+1 >= len(line) || line[i+1] != ' ' {
		return "", "", false
	}
	if last := label[len(label)-1]; last >= '0' && last <= '9' {
		return "", "", false
	}
	return label, value, true
}

func plainTextSectionTitle(line string) (string, bool) {
	trimmed := strings.TrimSpace(line)
	if len(trimmed) < 3 {
		return "", false
	}
	if strings.HasPrefix(trimmed, "—") && strings.HasSuffix(trimmed, "—") {
		return strings.TrimSpace(strings.Trim(trimmed, "—")), true
	}
	if strings.HasPrefix(trimmed, "-- ") && strings.HasSuffix(trimmed, " --") {
		return strings.TrimSpace(strings.Trim(trimmed, "-")), true
	}
	return "", false
}

type plainTextMetadataRow struct {
	label string
	value string
}

func plainTextMetadata(lines []string) ([]plainTextMetadataRow, bool) {
	rows := make([]plainTextMetadataRow, 0, len(lines))
	for _, line := range lines {
		label, value, ok := plainTextKeyValue(line)
		if !ok {
			return nil, false
		}
		rows = append(rows, plainTextMetadataRow{label: label, value: value})
	}
	return rows, len(rows) > 0
}

func plainTextKeyValue(line string) (string, string, bool) {
	if isHTTPURL(line) {
		return "", "", false
	}
	i := strings.IndexByte(line, ':')
	if i < 1 || i > 32 {
		return "", "", false
	}
	if strings.HasPrefix(line[i+1:], "//") {
		return "", "", false
	}
	label := strings.TrimSpace(line[:i])
	value := strings.TrimSpace(line[i+1:])
	if label == "" || value == "" {
		return "", "", false
	}
	for _, r := range label {
		if (r < 'A' || r > 'Z') && (r < 'a' || r > 'z') && (r < '0' || r > '9') && r != ' ' && r != '-' && r != '_' {
			return "", "", false
		}
	}
	return label, value, true
}

func renderPlainTextMetadata(rows []plainTextMetadataRow) string {
	var out strings.Builder
	out.WriteString(`<table class="lb-alt" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="` + colorSurfaceAlt + `" style="width:100%;margin:0 0 16px;background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:14px">`)
	for _, row := range rows {
		out.WriteString(`<tr><td class="lb-meta-key lb-f" width="32%" style="width:32%;padding:8px 8px 8px 14px;vertical-align:top;color:` + colorFaint + `;font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;line-height:1.5">` + html.EscapeString(row.label) + `</td><td class="lb-meta-value lb-h" style="padding:8px 14px 8px 8px;vertical-align:top;color:` + colorText + `;font-size:13px;line-height:1.5;word-break:break-word">` + linkifyPlainText(row.value) + `</td></tr>`)
	}
	out.WriteString(`</table>`)
	return out.String()
}

func renderPlainTextAction(label, value string) string {
	url, suffix := splitPlainTextURL(value)
	escapedURL := html.EscapeString(url)
	return `<table class="lb-alt" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="` + colorSurfaceAlt + `" style="width:100%;margin:0 0 16px;background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-left:3px solid ` + colorTeal + `;border-radius:12px"><tr><td style="padding:12px 14px"><p class="lb-f" style="margin:0 0 5px;color:` + colorFaint + `;font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;line-height:1.4">` + html.EscapeString(label) + `</p><a class="lb-a" href="` + escapedURL + `" style="color:` + colorBrand + `;font-size:14px;font-weight:700;line-height:1.5;text-decoration:underline;word-break:break-all">` + escapedURL + `</a>` + html.EscapeString(suffix) + `</td></tr></table>`
}

func renderPlainTextParagraph(lines []string) string {
	var out strings.Builder
	out.WriteString(`<p class="lb-p" style="` + pStyle + `">`)
	for i, line := range lines {
		if i > 0 {
			out.WriteString("<br>")
		}
		out.WriteString(formatRichPlainText(line))
	}
	out.WriteString(`</p>`)
	return out.String()
}

func linkifyPlainText(text string) string {
	var out strings.Builder
	for len(text) > 0 {
		httpIndex := strings.Index(text, "http://")
		httpsIndex := strings.Index(text, "https://")
		start := httpIndex
		if start < 0 || (httpsIndex >= 0 && httpsIndex < start) {
			start = httpsIndex
		}
		if start < 0 {
			out.WriteString(html.EscapeString(text))
			break
		}
		out.WriteString(html.EscapeString(text[:start]))
		remaining := text[start:]
		end := len(remaining)
		if i := strings.IndexAny(remaining, " \t\n"); i >= 0 {
			end = i
		}
		url, suffix := splitPlainTextURL(remaining[:end])
		escapedURL := html.EscapeString(url)
		out.WriteString(`<a class="lb-a" href="` + escapedURL + `" style="color:` + colorBrand + `;text-decoration:underline;word-break:break-all">` + escapedURL + `</a>`)
		out.WriteString(html.EscapeString(suffix))
		text = remaining[end:]
	}
	return out.String()
}

func splitPlainTextURL(value string) (string, string) {
	cut := len(value)
	for cut > 0 {
		switch value[cut-1] {
		case '.', ',', ';', ':', '!', '?', '\'', '"':
			cut--
		case ')':
			if strings.Count(value[:cut], ")") > strings.Count(value[:cut], "(") {
				cut--
				continue
			}
			return value[:cut], value[cut:]
		case ']':
			if strings.Count(value[:cut], "]") > strings.Count(value[:cut], "[") {
				cut--
				continue
			}
			return value[:cut], value[cut:]
		case '}':
			if strings.Count(value[:cut], "}") > strings.Count(value[:cut], "{") {
				cut--
				continue
			}
			return value[:cut], value[cut:]
		default:
			return value[:cut], value[cut:]
		}
	}
	return value, ""
}

func isHTTPURL(value string) bool {
	return strings.HasPrefix(value, "https://") || strings.HasPrefix(value, "http://")
}
