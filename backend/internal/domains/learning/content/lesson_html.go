package content

import (
	"encoding/json"
	"html"
	"regexp"
	"strings"
)

var (
	lessonScriptRE     = regexp.MustCompile(`(?is)<script\b.*?</script\s*>`)
	lessonScriptOpenRE = regexp.MustCompile(`(?is)<script\b[^>]*>`)
	lessonIframeRE     = regexp.MustCompile(`(?is)<iframe\b.*?</iframe\s*>`)
	lessonIframeOpenRE = regexp.MustCompile(`(?is)<iframe\b[^>]*>`)
	// RE2 has no backreferences, so each paired tag is its own pattern. The
	// SVG animation elements can write a javascript: URL into an href through
	// values/to/from, which the URL check below never reads, so they go whole.
	lessonPairedTagREs = compileLessonPairedTagREs(
		"object", "embed", "form", "base", "link", "meta", "style", "noscript", "template",
		"animate", "set", "animatemotion", "animatetransform",
	)
	lessonVoidRE       = regexp.MustCompile(`(?is)<(object|embed|form|base|link|meta|style|noscript|template|animate|set|animatemotion|animatetransform)\b[^>]*\/?>`)
	lessonOnAttrRE     = regexp.MustCompile(`(?i)([\s/"'])on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)`)
	lessonDangerousURI = regexp.MustCompile(`(?i)([\s/"'])((?:xlink:)?href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))`)
)

func compileLessonPairedTagREs(tags ...string) []*regexp.Regexp {
	out := make([]*regexp.Regexp, 0, len(tags))
	for _, tag := range tags {
		out = append(out, regexp.MustCompile(`(?is)<`+tag+`\b.*?</`+tag+`\s*>`))
	}
	return out
}

func sanitizeLessonBodyHTML(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 {
		return raw
	}
	var payload any
	if err := json.Unmarshal(raw, &payload); err != nil {
		return raw
	}
	sanitizeLessonValue(payload)
	out, err := json.Marshal(payload)
	if err != nil {
		return raw
	}
	return out
}

func sanitizeLessonValue(v any) {
	switch node := v.(type) {
	case map[string]any:
		if html, ok := node["html"].(string); ok {
			node["html"] = stripLessonHTML(html)
		}
		for _, child := range node {
			sanitizeLessonValue(child)
		}
	case []any:
		for _, child := range node {
			sanitizeLessonValue(child)
		}
	}
}

// lessonStripPasses bounds how often stripLessonHTML runs again over its own
// output. Removing one vector can splice its neighbours into another:
// `<sty onx="a"le>` is not a <style> until its handler is gone. So it strips
// until a pass changes nothing. Markup still changing after this many passes is
// nesting built to outlast the strip (honest lesson HTML settles in one or two),
// and is refused rather than stored half-stripped.
const lessonStripPasses = 8

// stripLessonHTML removes the script, frame, host-document and <style> elements,
// the on* handlers and the script-capable URLs from authored lesson HTML. The
// result is a fixed point: stripping it again finds nothing more.
func stripLessonHTML(html string) string {
	for pass := 0; pass < lessonStripPasses; pass++ {
		next := stripLessonHTMLOnce(html)
		if next == html {
			return next
		}
		html = next
	}
	return ""
}

func stripLessonHTMLOnce(html string) string {
	out := lessonOnAttrRE.ReplaceAllStringFunc(html, func(match string) string {
		if match != "" && (match[0] == '"' || match[0] == '\'') {
			return match[:1]
		}
		return ""
	})
	out = lessonScriptRE.ReplaceAllString(out, "")
	out = lessonScriptOpenRE.ReplaceAllString(out, "")
	out = lessonIframeRE.ReplaceAllString(out, "")
	out = lessonIframeOpenRE.ReplaceAllString(out, "")
	for _, re := range lessonPairedTagREs {
		out = re.ReplaceAllString(out, "")
	}
	out = lessonVoidRE.ReplaceAllString(out, "")
	out = lessonDangerousURI.ReplaceAllStringFunc(out, func(match string) string {
		parts := lessonDangerousURI.FindStringSubmatch(match)
		if len(parts) < 3 {
			return match
		}
		prefix := parts[1]
		attr := parts[2]
		value := parts[3]
		if value == "" {
			value = parts[4]
		}
		if value == "" {
			value = parts[5]
		}
		if scriptCapableURI(value) {
			if prefix == `"` || prefix == `'` {
				return prefix + " " + attr + `=""`
			}
			return " " + attr + `=""`
		}
		return match
	})
	return out
}

// scriptCapableURI reads a URL attribute the way a browser does before
// choosing a scheme: character references decoded, and the tabs, newlines and
// other control characters it drops removed, so `java&#x09;script:` and
// `&#106;avascript:` are caught along with the plain spelling.
func scriptCapableURI(value string) bool {
	normalized := strings.ToLower(strings.Map(func(r rune) rune {
		if r <= ' ' {
			return -1
		}
		return r
	}, html.UnescapeString(value)))
	return strings.HasPrefix(normalized, "javascript:") ||
		strings.HasPrefix(normalized, "data:") ||
		strings.HasPrefix(normalized, "vbscript:")
}
