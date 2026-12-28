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
	"x_api_key":      {},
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
	"secret_key":     {},
	"access_key":     {},
	"hmac_key":       {},
	"session_key":    {},
	"jwt_key":        {},
	"auth_key":       {},
	"openai_key":     {},
	"resend_key":     {},
	"gemini_key":     {},
	"anthropic_key":  {},
	"csrf":           {},
	"csrf_token":     {},
	"otp":            {},
	"credential":     {},
	"credentials":    {},
	"signature":      {},
}

var (
	emailPattern   = regexp.MustCompile(`[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[^\s@<>"'(),;:]+`)
	dsnPattern     = regexp.MustCompile(`([a-zA-Z][a-zA-Z0-9+.\-]*://[^:@/\s]*):([^\s/?#]+)@`)
	querySecretPat = regexp.MustCompile(`(?i)([?&](?:token|key|api_key|apikey|access_token|secret|sig|signature|x-amz-signature|x-amz-security-token)=)[^&\s"'<>#]+`)
	tokenPattern   = regexp.MustCompile(`(?i)(bearer\s+[A-Za-z0-9._\-+/=]+|basic\s+[A-Za-z0-9+/=]{8,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]+|sk-[A-Za-z0-9_\-]{12,}|re_[A-Za-z0-9_]{12,}|whsec_[A-Za-z0-9]+|phc_[A-Za-z0-9]+|ljx_[A-Za-z0-9._\-]+|aiza[0-9A-Za-z_\-]{20,}|xox[bpasr]-[0-9A-Za-z\-]+|gh[posru]_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,}|akia[0-9A-Z]{16}|eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,})`)
)

func safeResolveValue(v slog.Value) (out slog.Value, ok bool) {
	defer func() {
		if recover() != nil {
			out = slog.Value{}
			ok = false
		}
	}()
	return v.Resolve(), true
}

func safeFormatValue(fn func() string) (out string, ok bool) {
	defer func() {
		if recover() != nil {
			out = ""
			ok = false
		}
	}()
	return fn(), true
}

// RedactText replaces embedded email addresses, DSN credentials, query secrets, and known secret tokens in s.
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
	if (strings.Contains(s, "?") || strings.Contains(s, "&")) && strings.Contains(s, "=") {
		s = querySecretPat.ReplaceAllString(s, "${1}[redacted]")
	}
	if tokenPattern.MatchString(s) {
		s = tokenPattern.ReplaceAllString(s, "[redacted]")
	}
	return s
}

func normalizeKeySnake(key string) string {
	var b strings.Builder
	b.Grow(len(key) + 4)
	for i := range len(key) {
		c := key[i]
		if c == '-' || c == '.' {
			b.WriteByte('_')
			continue
		}
		if c >= 'A' && c <= 'Z' {
			if i > 0 {
				prev := key[i-1]
				prevLower := (prev >= 'a' && prev <= 'z') || (prev >= '0' && prev <= '9')
				nextLower := i+1 < len(key) && key[i+1] >= 'a' && key[i+1] <= 'z'
				prevUpper := prev >= 'A' && prev <= 'Z'
				if prevLower || (prevUpper && nextLower) {
					b.WriteByte('_')
				}
			}
			b.WriteByte(c + ('a' - 'A'))
			continue
		}
		b.WriteByte(c)
	}
	return b.String()
}

// ShouldScrubKey reports whether key (any '.'-delimited group segment, its
// trailing segment, or camelCase/hyphen/dot-normalized compound suffix such as
// x-api-key or accessToken) names a secret or PII attribute.
var scrubSuffixes = func() []string {
	out := make([]string, 0, len(scrubAttrKeys))
	for secret := range scrubAttrKeys {
		if strings.Contains(secret, "_") {
			out = append(out, "_"+secret)
		}
	}
	return out
}()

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
	if strings.Contains(lower, ".") {
		parts := strings.Split(lower, ".")
		for _, part := range parts[:len(parts)-1] {
			if _, ok := scrubAttrKeys[part]; ok || scrubAttrKeysNormalized(part) {
				return true
			}
		}
	}
	normalized := normalizeKeySnake(key)
	if _, ok := scrubAttrKeys[normalized]; ok {
		return true
	}
	if i := strings.LastIndexAny(lower, "._-"); i >= 0 {
		if _, ok := scrubAttrKeys[lower[i+1:]]; ok {
			return true
		}
	}
	if strings.Contains(normalized, "_") {
		for _, suffix := range scrubSuffixes {
			if strings.HasSuffix(normalized, suffix) {
				return true
			}
		}
	}
	return false
}

func scrubAttrKeysNormalized(part string) bool {
	if part == "" {
		return false
	}
	_, ok := scrubAttrKeys[normalizeKeySnake(part)]
	return ok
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
	resolved, ok := safeResolveValue(attr.Value)
	if !ok {
		return slog.String(attr.Key, RedactedPlaceholder), true
	}
	attr.Value = resolved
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
			orig, ok := safeFormatValue(v.Error)
			if !ok {
				return slog.String(attr.Key, RedactedPlaceholder), true
			}
			if clean := RedactText(orig); clean != orig {
				return slog.String(attr.Key, clean), true
			}
		case fmt.Stringer:
			orig, ok := safeFormatValue(v.String)
			if !ok {
				return slog.String(attr.Key, RedactedPlaceholder), true
			}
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
