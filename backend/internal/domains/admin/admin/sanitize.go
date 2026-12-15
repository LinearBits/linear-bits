package admin

import (
	"regexp"
	"strconv"
	"strings"
	"unicode"
)

// SVG stored-XSS defense: authored SVG glyphs are rendered raw to end users, so
// strip the common script/event/navigation vectors before storing. This is
// defense-in-depth on write; render sites should still sanitize (DOMPurify).
var (
	svgScriptRe = regexp.MustCompile(`(?is)<\s*script\b[^>]*>.*?<\s*/\s*script\s*>`)
	// <style> is document-global even inside an inline SVG: it restyles the page
	// around the glyph, and @import / url() make the browser fetch attacker URLs.
	svgStyleRe    = regexp.MustCompile(`(?is)<\s*style\b[^>]*>.*?<\s*/\s*style\s*>`)
	svgScriptOpen = regexp.MustCompile(`(?is)<\s*/?\s*(script|foreignObject|iframe|object|embed|animate|set|style)\b[^>]*>`)
	// `/` separates attributes just like whitespace, and so does the quote that
	// closes the previous value: `r="5"onload=...` is read as a handler too.
	svgEventAttrRe = regexp.MustCompile(`(?is)[\s/"']on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)`)
	svgJSURIRe     = regexp.MustCompile(`(?is)(href|xlink:href|src)\s*=\s*("|')?\s*javascript:[^"'>\s]*`)
	// A `>` inside a quoted value ends svgTagRe early, so a reference behind one
	// escapes this pass; render sites sanitize with DOMPurify, which parses the tag.
	svgTagRe     = regexp.MustCompile(`<[a-zA-Z][^>]*>`)
	svgAttrRe    = regexp.MustCompile(`([a-zA-Z_:][-\w:.]*)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)`)
	svgCharRefRe = regexp.MustCompile(`(?i)&#(?:x([0-9a-f]+)|([0-9]+));?`)
)

// svgStripPasses bounds how often sanitizeSVG runs again over its own output.
// Removing one vector can splice its neighbours into another: `<sty onx="a"le>`
// is not a <style> until its handler is gone. So it strips until a pass changes
// nothing. Markup still changing after this many passes is nesting built to
// outlast the strip (an honest glyph settles in one or two), and is refused
// rather than stored half-stripped.
const svgStripPasses = 8

// sanitizeSVG removes the most dangerous constructs from an authored SVG string:
// script, frame and <style> elements, on* handlers, javascript: URLs, and any
// href / xlink:href that is not a same-document #fragment. The result is a fixed
// point: sanitizing it again finds nothing more.
func sanitizeSVG(s string) string {
	for pass := 0; pass < svgStripPasses; pass++ {
		next := sanitizeSVGOnce(s)
		if next == s {
			return next
		}
		s = next
	}
	return ""
}

func sanitizeSVGOnce(s string) string {
	s = svgEventAttrRe.ReplaceAllStringFunc(s, dropSVGHandler)
	s = svgScriptRe.ReplaceAllString(s, "")
	s = svgStyleRe.ReplaceAllString(s, "")
	s = svgScriptOpen.ReplaceAllString(s, "")
	s = svgTagRe.ReplaceAllStringFunc(s, dropSVGExternalRefs)
	s = svgJSURIRe.ReplaceAllString(s, "")
	return s
}

// dropSVGHandler removes a matched on* attribute but keeps the quote that closed
// the value before it: taking the quote too would leave that attribute open and
// swallow what follows.
func dropSVGHandler(match string) string {
	if lead := match[0]; lead == '"' || lead == '\'' {
		return string(lead)
	}
	return ""
}

// dropSVGExternalRefs removes every href / xlink:href in one tag that is not a
// same-document #fragment. A glyph only ever references itself: <image> and
// <feImage> fetch a remote href (an IP and referrer beacon), <a> navigates to it,
// and a javascript: or entity-obfuscated URL is no fragment either. An allowlist
// rather than a blocklist, so an unfamiliar scheme or a protocol-relative URL
// fails closed.
func dropSVGExternalRefs(tag string) string {
	return svgAttrRe.ReplaceAllStringFunc(tag, func(attr string) string {
		parts := svgAttrRe.FindStringSubmatch(attr)
		if len(parts) < 3 {
			return attr
		}
		name := strings.ToLower(parts[1])
		if (name == "href" || name == "xlink:href") && !strings.HasPrefix(svgRefTarget(parts[2]), "#") {
			return ""
		}
		return attr
	})
}

// svgRefTarget normalises an attribute value the way an HTML parser does before
// it resolves a URL: unquote, decode numeric character references, drop
// whitespace and control characters, lower-case. `&#106;avascript:` and
// `java<TAB>script:` navigate, so reading the raw text is not enough. A named
// reference such as &num; is left undecoded, which only ever makes a value look
// less like a fragment.
func svgRefTarget(raw string) string {
	if n := len(raw); n >= 2 && (raw[0] == '"' || raw[0] == '\'') {
		raw = raw[1 : n-1]
	}
	raw = svgCharRefRe.ReplaceAllStringFunc(raw, func(ref string) string {
		parts := svgCharRefRe.FindStringSubmatch(ref)
		if len(parts) < 3 {
			return ref
		}
		digits, base := parts[2], 10
		if parts[1] != "" {
			digits, base = parts[1], 16
		}
		// A null, surrogate or out-of-range reference reads as U+FFFD, which is
		// not a `#`, rather than vanishing and exposing the text after it.
		code, err := strconv.ParseInt(digits, base, 32)
		if err != nil || code <= 0 || code > unicode.MaxRune || (code >= 0xD800 && code <= 0xDFFF) {
			return "�"
		}
		return string(rune(code))
	})
	return strings.ToLower(strings.Map(func(r rune) rune {
		if r <= ' ' {
			return -1
		}
		return r
	}, raw))
}
