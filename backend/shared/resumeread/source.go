package resumeread

import (
	"regexp"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	// maxSourceBytes bounds what one reading sends to the provider.
	maxSourceBytes = 120_000
	// longLineRunes is where a line is cut at sentence ends: some text layers
	// return a whole page as one line, which no reference could point into.
	longLineRunes = 400
	// maxReferenceLines bounds one reference. A bullet or paragraph that claims
	// more lines than this is a misreading.
	maxReferenceLines = 40
)

// columnGap is what a run of space wide enough to separate columns becomes.
const columnGap = "  "

const bulletGlyphs = "•●▪■◦‣⁃∙·➢➔►▸\uf0b7\uf0a7\uf0d8"

var (
	pageMarkerRe    = regexp.MustCompile(`(?i)^page\s+\d+(?:\s*(?:of|/)\s*\d+)?$|^\d+\s+of\s+\d+$`)
	sentenceBreakRe = regexp.MustCompile(`[.!?]\s+`)
	leadingBulletRe = regexp.MustCompile(`^(?:[` + bulletGlyphs + `]+\s*|[-–—*+o]\s+)`)
	invisibleRunes  = strings.NewReplacer("\u200b", "", "\u200c", "", "\u200d", "", "\ufeff", "", "\u2060", "")
)

// source is a résumé's text as numbered lines. Line 1 is lines[0]; blank marks
// a line that a paragraph break follows.
type source struct {
	lines     []string
	blank     []bool
	truncated bool
}

func newSource(text string) source {
	var out source
	if len(text) > maxSourceBytes {
		cut := maxSourceBytes
		for cut > 0 && !utf8.RuneStart(text[cut]) {
			cut--
		}
		text, out.truncated = text[:cut], true
	}
	text = invisibleRunes.Replace(strings.NewReplacer("\r\n", "\n", "\r", "\n", "\f", "\n").Replace(text))
	for _, raw := range strings.Split(text, "\n") {
		line := collapseSpaces(raw)
		if line == "" || pageMarkerRe.MatchString(line) {
			if n := len(out.lines); n > 0 {
				out.blank[n-1] = true
			}
			continue
		}
		for _, piece := range splitLine(line) {
			out.lines = append(out.lines, piece)
			out.blank = append(out.blank, false)
		}
	}
	return out
}

// numbered is the text the model sees.
func (s source) numbered() string {
	var b strings.Builder
	for i, line := range s.lines {
		b.WriteString(strconv.Itoa(i + 1))
		b.WriteByte('|')
		b.WriteString(line)
		b.WriteByte('\n')
		if s.blank[i] {
			b.WriteByte('\n')
		}
	}
	return b.String()
}

// passage joins lines first through last (1-based, inclusive) into one
// paragraph, dropping the list marker the first one starts with.
func (s source) passage(first, last int) (string, bool) {
	if first < 1 || last < first || last > len(s.lines) || last-first >= maxReferenceLines {
		return "", false
	}
	var b strings.Builder
	for _, line := range s.lines[first-1 : last] {
		if b.Len() == 0 {
			b.WriteString(trimBullet(line))
			continue
		}
		joined := b.String()
		switch {
		case strings.HasSuffix(joined, "\u00ad"):
			b.Reset()
			b.WriteString(strings.TrimSuffix(joined, "\u00ad"))
		case endsInWordHyphen(joined) && startsLower(line):
		default:
			b.WriteByte(' ')
		}
		b.WriteString(line)
	}
	return strings.TrimSpace(strings.ReplaceAll(b.String(), "\u00ad", "")), true
}

// splitLine separates list items that share one line, then cuts what is still
// very long at sentence ends.
func splitLine(line string) []string {
	var items []string
	start := 0
	for i, r := range line {
		if i > start && strings.ContainsRune("•●▪■◦‣➢➔►▸\uf0b7\uf0a7\uf0d8", r) && leadingBulletRe.MatchString(line[start:]) {
			items = append(items, strings.TrimSpace(line[start:i]))
			start = i
		}
	}
	items = append(items, strings.TrimSpace(line[start:]))

	out := make([]string, 0, len(items))
	for _, item := range items {
		for utf8.RuneCountInString(item) > longLineRunes {
			cut := 0
			for _, at := range sentenceBreakRe.FindAllStringIndex(item, -1) {
				if at[1] >= len(item) {
					break
				}
				cut = at[1]
				if utf8.RuneCountInString(item[:cut]) >= longLineRunes/2 {
					break
				}
			}
			if cut == 0 {
				break
			}
			out = append(out, strings.TrimSpace(item[:cut]))
			item = item[cut:]
		}
		if item = strings.TrimSpace(item); item != "" {
			out = append(out, item)
		}
	}
	return out
}

// collapseSpaces trims a line and turns runs of space into one, or into a
// columnGap: that gap tells the model a date or location sits apart from the
// title before it.
func collapseSpaces(line string) string {
	var b strings.Builder
	b.Grow(len(line))
	run := 0
	for _, r := range line {
		if unicode.IsSpace(r) {
			if r == '\t' {
				run += 3
			} else {
				run++
			}
			continue
		}
		switch {
		case run == 0 || b.Len() == 0:
		case run > 2:
			b.WriteString(columnGap)
		default:
			b.WriteByte(' ')
		}
		run = 0
		b.WriteRune(r)
	}
	return b.String()
}

func trimBullet(line string) string {
	return strings.TrimSpace(leadingBulletRe.ReplaceAllString(line, ""))
}

func endsInWordHyphen(text string) bool {
	if !strings.HasSuffix(text, "-") {
		return false
	}
	r, _ := utf8.DecodeLastRuneInString(strings.TrimSuffix(text, "-"))
	return unicode.IsLetter(r)
}

func startsLower(text string) bool {
	r, _ := utf8.DecodeRuneInString(text)
	return unicode.IsLower(r)
}
