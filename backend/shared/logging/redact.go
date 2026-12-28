package logging

import (
	"fmt"
	"log/slog"
	"regexp"
	"strings"
)

// RedactedPlaceholder replaces scrubbed secret or PII values.
const RedactedPlaceholder = "[REDACTED]"

var scrubAttrKeys = map[string]struct{}{
	"email":          {},
	"to":             {},
	"cookie":         {},
	"set-cookie":     {},
	"authorization":  {},
	"bearer":         {},
	"password":       {},
	"password_hash":  {},
	"token":          {},
	"access_token":   {},
	"refresh_token":  {},
	"secret":         {},
	"api_key":        {},
	"apikey":         {},
	"client_secret":  {},
	"webhook_secret": {},
	"private_key":    {},
	"database_url":   {},
	"dsn":            {},
	"jwt":            {},
	"privatekey":     {},
	"clientsecret":   {},
	"passwordhash":   {},
	"passphrase":     {},
	"signing_key":    {},
	"encryption_key": {},
	"stripe_key":     {},
	"csrf":           {},
	"otp":            {},
	"credential":     {},
	"credentials":    {},
	"signature":      {},
	"key":            {},
}

var (
	emailPattern = regexp.MustCompile(`[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[^\s@<>"'(),;:]+`)
	dsnPattern   = regexp.MustCompile(`([a-zA-Z][a-zA-Z0-9+.\-]*://[^:@/\s]+):([^@/\s]+)@`)
	tokenPattern = regexp.MustCompile(`(?i)(bearer\s+[A-Za-z0-9._\-]+|sk_(?:live|test)_[A-Za-z0-9]+|whsec_[A-Za-z0-9]+|phc_[A-Za-z0-9]+|ljx_[A-Za-z0-9._\-]+)`)
)

// RedactText replaces embedded email addresses, DSN credentials, and known secret tokens in s.
func RedactText(s string) string {
	if s == "" {
		return s
	}
	if strings.Contains(s, "://") && strings.Contains(s, "@") {
		s = dsnPattern.ReplaceAllString(s, "${1}:[redacted]@")
	}
	if strings.Contains(s, "@") {
		s = emailPattern.ReplaceAllString(s, "[email]")
	}
	if tokenPattern.MatchString(s) {
		s = tokenPattern.ReplaceAllString(s, "[redacted]")
	}
	return s
}

// ShouldScrubKey reports whether key (or its trailing '.', '_' or '-' segment)
// names a secret or PII attribute that must never be emitted verbatim.
func ShouldScrubKey(key string) bool {
	if key == "" {
		return false
	}
	lower := key
	if !isLowerASCII(key) {
		lower = strings.ToLower(key)
	}
	if _, ok := scrubAttrKeys[lower]; ok {
		return true
	}
	if i := strings.LastIndexAny(lower, "._-"); i >= 0 {
		if _, ok := scrubAttrKeys[lower[i+1:]]; ok {
			return true
		}
	}
	return false
}

// ErrorAttr returns the canonical structured error attribute ("error").
func ErrorAttr(err error) slog.Attr {
	if err == nil {
		return slog.Attr{}
	}
	return slog.String("error", RedactText(err.Error()))
}

func isLowerASCII(s string) bool {
	for i := range len(s) {
		b := s[i]
		if (b >= 'A' && b <= 'Z') || b >= 0x80 {
			return false
		}
	}
	return true
}

func redactAttrs(attrs []slog.Attr, prefix string) []slog.Attr {
	out := make([]slog.Attr, 0, len(attrs))
	for _, attr := range attrs {
		if clean, ok := redactAttr(attr, prefix); ok {
			out = append(out, clean)
		}
	}
	return out
}

func redactAttr(attr slog.Attr, prefix string) (slog.Attr, bool) {
	attr.Value = attr.Value.Resolve()
	if attr.Equal(slog.Attr{}) {
		return slog.Attr{}, false
	}
	key := attr.Key
	if prefix != "" {
		key = prefix + key
	}
	if ShouldScrubKey(key) {
		return slog.Attr{}, false
	}
	switch attr.Value.Kind() {
	case slog.KindString:
		orig := attr.Value.String()
		if clean := RedactText(orig); clean != orig {
			return slog.String(attr.Key, clean), true
		}
		return attr, true
	case slog.KindAny:
		switch v := attr.Value.Any().(type) {
		case error:
			orig := v.Error()
			if clean := RedactText(orig); clean != orig {
				return slog.String(attr.Key, clean), true
			}
		case fmt.Stringer:
			orig := v.String()
			if clean := RedactText(orig); clean != orig {
				return slog.String(attr.Key, clean), true
			}
		}
		return attr, true
	case slog.KindGroup:
		children := redactAttrs(attr.Value.Group(), key+".")
		if len(children) == 0 {
			return slog.Attr{}, false
		}
		return slog.Attr{Key: attr.Key, Value: slog.GroupValue(children...)}, true
	default:
		return attr, true
	}
}
