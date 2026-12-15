package credential

import (
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"
)

// canonicalJSON serializes a restricted value model to RFC 8785 (JCS) canonical
// bytes: object keys sorted, no insignificant whitespace, and JSON string
// escaping identical to ECMAScript JSON.stringify.
//
// A third-party verifier (in any language) must recompute byte-identical output
// from the same logical document, so the accepted value model is deliberately
// narrow and float-free — evidence bundles use only strings, int64, bool, nil,
// []any, and map[string]any. Encountering a float64 is an error rather than a
// silent divergence, because ECMAScript number formatting is the one part of JCS
// that is easy to get subtly wrong across languages. Keep bundles integer-only.
//
// Object keys must be ASCII. For ASCII, byte-order sorting equals JCS's UTF-16
// code-unit ordering; enforcing it keeps this encoder correct without carrying a
// full UTF-16 comparator. This matches every key the evidence builder emits.
func canonicalJSON(v any) ([]byte, error) {
	var b strings.Builder
	if err := encodeCanonical(&b, v); err != nil {
		return nil, err
	}
	return []byte(b.String()), nil
}

func encodeCanonical(b *strings.Builder, v any) error {
	switch x := v.(type) {
	case nil:
		b.WriteString("null")
	case bool:
		if x {
			b.WriteString("true")
		} else {
			b.WriteString("false")
		}
	case string:
		encodeCanonicalString(b, x)
	case int:
		b.WriteString(strconv.FormatInt(int64(x), 10))
	case int64:
		b.WriteString(strconv.FormatInt(x, 10))
	case float64:
		return errors.New("canonicalJSON: float64 is not permitted in evidence bundles (use int64/string)")
	case []any:
		b.WriteByte('[')
		for i, item := range x {
			if i > 0 {
				b.WriteByte(',')
			}
			if err := encodeCanonical(b, item); err != nil {
				return err
			}
		}
		b.WriteByte(']')
	case map[string]any:
		keys := make([]string, 0, len(x))
		for k := range x {
			if !isASCII(k) {
				return fmt.Errorf("canonicalJSON: non-ASCII object key %q", k)
			}
			keys = append(keys, k)
		}
		sort.Strings(keys)
		b.WriteByte('{')
		for i, k := range keys {
			if i > 0 {
				b.WriteByte(',')
			}
			encodeCanonicalString(b, k)
			b.WriteByte(':')
			if err := encodeCanonical(b, x[k]); err != nil {
				return err
			}
		}
		b.WriteByte('}')
	default:
		return fmt.Errorf("canonicalJSON: unsupported type %T", v)
	}
	return nil
}

const hexDigits = "0123456789abcdef"

// encodeCanonicalString writes a JSON string using the exact escaping of
// JSON.stringify: escape only ", \\, and control characters U+0000–U+001F, with
// short forms for \b \t \n \f \r; every other rune (including non-ASCII) is
// emitted as raw UTF-8. Forward slash is not escaped.
func encodeCanonicalString(b *strings.Builder, s string) {
	b.WriteByte('"')
	for _, r := range s {
		switch r {
		case '"':
			b.WriteString(`\"`)
		case '\\':
			b.WriteString(`\\`)
		case '\b':
			b.WriteString(`\b`)
		case '\t':
			b.WriteString(`\t`)
		case '\n':
			b.WriteString(`\n`)
		case '\f':
			b.WriteString(`\f`)
		case '\r':
			b.WriteString(`\r`)
		default:
			if r < 0x20 {
				b.WriteString(`\u00`)
				b.WriteByte(hexDigits[(r>>4)&0xf])
				b.WriteByte(hexDigits[r&0xf])
				continue
			}
			b.WriteRune(r)
		}
	}
	b.WriteByte('"')
}

func isASCII(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] >= utf8.RuneSelf {
			return false
		}
	}
	return true
}
