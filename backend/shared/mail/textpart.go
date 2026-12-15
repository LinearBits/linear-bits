package mail

import (
	"html"
	"regexp"
	"strings"
)

// The plain-text alternative.
//
// Every message goes out as multipart/alternative. A text part is what
// screen-reader mail modes, watches, terminal clients and some corporate
// gateways show, and a message without one scores worse with spam filters.
// It is derived from the finished HTML rather than written twice, so the two
// can never say different things. Two hints steer it: a text-skip region is
// left out (the copy-this-link fallback, decorative glyphs), and a text-only
// note is printed in the text part only (list bullets, "Plan: Pro").

// textOnly is printed in the plain-text part and nowhere else. s is template
// source and lands in an attribute, so html/template escapes any data in it.
func textOnly(s string) string {
	return `<span data-lb-text-only="` + s + `"></span>`
}

// textSkip leaves inner out of the plain-text part.
func textSkip(inner string) string {
	return textSkipOpenMarker + inner + textSkipCloseMarker
}

var (
	textOnlyMarker  = regexp.MustCompile(`<span data-lb-text-only="([^"]*)"></span>`)
	textOnlyComment = regexp.MustCompile(`<!--lb-text:([\s\S]*?)-->`)
	textSkipRegion  = regexp.MustCompile(`<!--lb-text-skip-->[\s\S]*?<!--/lb-text-skip-->`)
	htmlComment     = regexp.MustCompile(`<!--[\s\S]*?-->`)
	bodyOpen        = regexp.MustCompile(`(?i)<body`)
	headSection     = regexp.MustCompile(`(?is)<head\b.*?</head>`)
	hiddenBlock     = regexp.MustCompile(`(?is)<div style="display:none[^"]*">.*?</div>`)
	styleOrScript   = regexp.MustCompile(`(?is)<(style|script)\b.*?</(style|script)>`)
	anchorTag       = regexp.MustCompile(`(?is)<a\b[^>]*?\bhref="([^"]*)"[^>]*>(.*?)</a>`)
	lineBreakTag    = regexp.MustCompile(`(?i)<br\s*/?>`)
	paragraphEnd    = regexp.MustCompile(`(?i)</(p|h[1-6]|li)>`)
	rowEnd          = regexp.MustCompile(`(?i)</(tr|table|div)>`)
	cellEnd         = regexp.MustCompile(`(?i)</td>`)
	anyTag          = regexp.MustCompile(`(?s)<[^>]+>`)
	runOfSpace      = regexp.MustCompile(`[ \t\x{00a0}]+`)
	manyNewlines    = regexp.MustCompile(`\n{3,}`)
	invisibleChars  = strings.NewReplacer("\u034f", "", "\u200c", "", "\u200b", "", "\ufeff", "")
)

// TextFromHTML derives a readable plain-text version of an email page.
func TextFromHTML(page string) string {
	s := page
	// Not an index into strings.ToLower(s): lowering changes byte lengths
	// ("İ" shrinks, "Ⱥ" grows), so that offset would cut the original mid-tag.
	if loc := bodyOpen.FindStringIndex(s); loc != nil {
		s = s[loc[0]:]
	}
	s = headSection.ReplaceAllString(s, "")
	s = styleOrScript.ReplaceAllString(s, "")
	s = textSkipRegion.ReplaceAllString(s, "")
	s = textOnlyComment.ReplaceAllString(s, "$1")
	s = textOnlyMarker.ReplaceAllString(s, "$1")
	s = htmlComment.ReplaceAllString(s, "")
	s = hiddenBlock.ReplaceAllString(s, "")
	s = anchorTag.ReplaceAllStringFunc(s, func(m string) string {
		parts := anchorTag.FindStringSubmatch(m)
		href := strings.TrimSpace(html.UnescapeString(parts[1]))
		label := strings.TrimSpace(runOfSpace.ReplaceAllString(anyTag.ReplaceAllString(parts[2], " "), " "))
		plainLabel := strings.TrimSpace(html.UnescapeString(label))
		switch {
		case plainLabel == "":
			return ""
		case href == "" || strings.HasPrefix(href, "#"):
			return label
		case strings.HasPrefix(href, "mailto:"):
			if strings.TrimPrefix(href, "mailto:") == plainLabel {
				return label
			}
			return label + " (" + html.EscapeString(strings.TrimPrefix(href, "mailto:")) + ")"
		case href == plainLabel:
			return label
		default:
			return label + " (" + html.EscapeString(href) + ")"
		}
	})
	s = lineBreakTag.ReplaceAllString(s, "\n")
	s = paragraphEnd.ReplaceAllString(s, "\n\n")
	s = rowEnd.ReplaceAllString(s, "\n")
	s = cellEnd.ReplaceAllString(s, " ")
	s = anyTag.ReplaceAllString(s, "")
	s = invisibleChars.Replace(html.UnescapeString(s))

	lines := strings.Split(s, "\n")
	for i, line := range lines {
		lines[i] = strings.TrimSpace(runOfSpace.ReplaceAllString(line, " "))
	}
	s = strings.Join(lines, "\n")
	s = manyNewlines.ReplaceAllString(s, "\n\n")
	return strings.TrimSpace(s) + "\n"
}
