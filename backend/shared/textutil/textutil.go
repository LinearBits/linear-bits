// Package textutil provides pure HTML-to-text normalization, rune truncation,
// and canonical URL helpers shared across LinearBits Go services.
package textutil

import (
	"html"
	"net/url"
	"regexp"
	"strings"
)

var (
	htmlBreakRe         = regexp.MustCompile(`(?i)<(?:br\s*/?|/p|/ul|/ol|/div|/h[1-6]|/tr|/blockquote)[^>]*>`)
	htmlBulletRe        = regexp.MustCompile(`(?i)<li[^>]*>`)
	htmlTagRe           = regexp.MustCompile(`(?s)<[^>]*>`)
	spaceRunRe          = regexp.MustCompile(`[ \t\x{00a0}]+`)
	newlineRunRe        = regexp.MustCompile(`\n{3,}`)
	trailingWSRe        = regexp.MustCompile(`[ \t]+\n`)
	leadingWSRe         = regexp.MustCompile(`\n[ \t]+`)
	htmlMarkerRe        = regexp.MustCompile(`(?i)<(?:p|div|span|br|ul|ol|li|h[1-6]|strong|em|b|i|a|table|tr|td|th|blockquote|font|section|article|header|footer|main|nav|img|hr)\b`)
	escapedHTMLMarkerRe = regexp.MustCompile(`(?i)&lt;(?:p|div|span|br|ul|ol|li|h[1-6]|strong|em|b|i|a|table)\b`)
	htmlHiddenBlockRe   = regexp.MustCompile(`(?is)<(?:script|style)\b[^>]*>.*?</(?:script|style)\s*>`)

	trackingQueryParams = map[string]bool{
		"gh_src": true, "lever-source": true, "ref": true, "source": true,
		"src": true, "trk": true, "si": true, "fbclid": true, "gclid": true,
		"mc_cid": true, "mc_eid": true, "ref_id": true, "referrer": true,
	}
)

// HTMLToText converts a real HTML fragment to readable plain text, preserving
// paragraph/list breaks and dropping script/style blocks before tag stripping.
func HTMLToText(s string) string {
	if strings.TrimSpace(s) == "" {
		return ""
	}
	s = strings.ReplaceAll(s, "\r\n", "\n")
	s = htmlHiddenBlockRe.ReplaceAllString(s, " ")
	s = htmlBreakRe.ReplaceAllString(s, "\n")
	s = htmlBulletRe.ReplaceAllString(s, "\n- ")
	s = htmlTagRe.ReplaceAllString(s, " ")
	s = html.UnescapeString(s)
	s = spaceRunRe.ReplaceAllString(s, " ")
	s = trailingWSRe.ReplaceAllString(s, "\n")
	s = leadingWSRe.ReplaceAllString(s, "\n")
	s = newlineRunRe.ReplaceAllString(s, "\n\n")
	return strings.TrimSpace(s)
}

// EscapedHTMLToText handles doubly-escaped HTML payloads before calling HTMLToText.
func EscapedHTMLToText(s string) string {
	return HTMLToText(html.UnescapeString(s))
}

// TruncateRunes caps s at maxRunes characters without splitting a multi-byte rune.
func TruncateRunes(s string, maxRunes int) string {
	if maxRunes <= 0 {
		return ""
	}
	if len(s) <= maxRunes {
		return s
	}
	runes := []rune(s)
	if len(runes) <= maxRunes {
		return s
	}
	return string(runes[:maxRunes])
}

// NormalizePlainText flattens HTML or entity-escaped HTML copy to plain text
// and truncates to maxRunes. Plain text with incidental angle brackets (e.g.
// "Vec<T>") is left intact.
func NormalizePlainText(s string, maxRunes int) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}
	switch {
	case escapedHTMLMarkerRe.MatchString(s):
		s = EscapedHTMLToText(s)
	case htmlMarkerRe.MatchString(s):
		s = HTMLToText(s)
	}
	return TruncateRunes(s, maxRunes)
}

// FirstNonEmpty returns the first value whose trimmed form is non-empty,
// trimmed. Returns "" when all values are empty or whitespace-only.
func FirstNonEmpty(values ...string) string {
	for _, v := range values {
		if t := strings.TrimSpace(v); t != "" {
			return t
		}
	}
	return ""
}

// CanonicalizeURL normalizes a URL for deduplication: lowercases host, drops
// leading "www.", strips tracking query params, and preserves hash-router paths.
func CanonicalizeURL(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return ""
	}
	host := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
	q := u.Query()
	for k := range q {
		lk := strings.ToLower(k)
		if strings.HasPrefix(lk, "utm_") || trackingQueryParams[lk] {
			q.Del(k)
		}
	}
	path := strings.TrimRight(u.Path, "/")
	if path == "" {
		path = "/"
	}
	out := host + path
	if encoded := q.Encode(); encoded != "" {
		out += "?" + encoded
	}
	if strings.HasPrefix(u.Fragment, "/") || strings.HasPrefix(u.Fragment, "!/") {
		out += "#" + u.EscapedFragment()
	}
	return out
}
