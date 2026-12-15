// Package pgtext makes caller text and JSON storable in Postgres, which
// refuses outright what JSON and HTTP carry without complaint.
package pgtext

import (
	"bytes"
	"encoding/json"
	"strconv"
	"strings"
	"unicode/utf8"
)

// Text drops NUL and replaces invalid UTF-8 with U+FFFD; a Postgres text
// column refuses both (SQLSTATE 22021). A JSON string never holds invalid
// UTF-8, but a multipart field, file name or query value is raw bytes.
func Text(s string) string {
	if !utf8.ValidString(s) {
		s = strings.ToValidUTF8(s, "\uFFFD")
	}
	if strings.IndexByte(s, 0) < 0 {
		return s
	}
	return strings.ReplaceAll(s, "\x00", "")
}

// JSONB returns raw in a form a Postgres jsonb column accepts. jsonb refuses a
// \u0000 escape (SQLSTATE 22P05) and an unpaired surrogate escape (22P02), and
// JSON.stringify writes exactly those for a NUL or half an emoji in any string
// a page holds. A document carrying either is decoded (an unpaired surrogate
// becomes U+FFFD), its NULs dropped, and re-encoded; any other document is
// returned unchanged.
func JSONB(raw json.RawMessage) (json.RawMessage, error) {
	if !unsafeEscape(raw) {
		return raw, nil
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var value any
	if err := dec.Decode(&value); err != nil {
		return nil, err
	}
	var out bytes.Buffer
	enc := json.NewEncoder(&out)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(dropNUL(value)); err != nil {
		return nil, err
	}
	return json.RawMessage(bytes.TrimRight(out.Bytes(), "\n")), nil
}

// unsafeEscape reports whether raw holds a \u escape jsonb refuses: NUL, or
// any surrogate (a valid pair is rare, since JSON.stringify writes it as
// UTF-8, and re-encoding one is harmless).
func unsafeEscape(raw []byte) bool {
	for i := 0; i < len(raw)-1; i++ {
		if raw[i] != '\\' {
			continue
		}
		if raw[i+1] != 'u' {
			i++
			continue
		}
		if i+6 > len(raw) {
			return false
		}
		code, err := strconv.ParseUint(string(raw[i+2:i+6]), 16, 16)
		if err == nil && (code == 0 || (code >= 0xD800 && code <= 0xDFFF)) {
			return true
		}
		i += 5
	}
	return false
}

func dropNUL(value any) any {
	switch v := value.(type) {
	case string:
		return Text(v)
	case []any:
		for i := range v {
			v[i] = dropNUL(v[i])
		}
		return v
	case map[string]any:
		out := make(map[string]any, len(v))
		for key, child := range v {
			out[Text(key)] = dropNUL(child)
		}
		return out
	default:
		return value
	}
}
