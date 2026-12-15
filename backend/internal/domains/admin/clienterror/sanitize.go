package clienterror

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	// maxRequestBytes is the hard cap on the beacon body. The client's own
	// envelope tops out around 6 KB (300-char message, 8 stack frames, 500-char
	// extras); 32 KiB leaves headroom without making this a blob store.
	maxRequestBytes = 32 << 10

	maxNameLen      = 120
	maxMessageLen   = 300
	maxStackLen     = 4000
	maxWhereLen     = 80
	maxURLLen       = 500
	maxReleaseLen   = 60
	maxAppLen       = 40
	maxUserAgentLen = 512
	maxClientIPLen  = 64

	maxTagKeys   = 12
	maxExtraKeys = 12
	maxKeyLen    = 40
	maxTagValLen = 80
	maxExtraLen  = 500

	// Byte budgets for the two jsonb bags, matching the octet_length checks in
	// 132_client_error_reports.sql with a little headroom. Rune clamping alone
	// does NOT satisfy them: twelve 80-rune CJK tag values are ~3 KiB against a
	// 2 KiB column check, and the insert would fail — losing the crash instead of
	// truncating it.
	maxTagBytes   = 1800
	maxExtraBytes = 7800

	// A client clock hours away from ours is not evidence of anything, so an
	// out-of-range `at` is dropped rather than stored as a lie.
	maxClockSkew = 24 * time.Hour
)

var errEmptyReport = errors.New("report needs a name or a message")

// tokenPathSegments name path segments whose next segment is a bearer
// credential: booking book/manage links, interview guest and token links,
// invitations, and one-time reset, activation, redeem and unsubscribe links.
var tokenPathSegments = map[string]bool{
	"activate": true, "book": true, "guest": true, "invite": true, "manage": true,
	"redeem": true, "reset": true, "reset-password": true, "token": true, "unsubscribe": true,
}

var (
	// An absolute URL, or a path from its first slash, up to whitespace, a
	// quote or a bracket.
	embeddedURL  = regexp.MustCompile("(?:[A-Za-z][A-Za-z0-9+.-]*://|/)[^\\s\"'`<>()\\[\\]]+")
	urlUserinfo  = regexp.MustCompile(`^([A-Za-z][A-Za-z0-9+.-]*://)[^/?#@]*@`)
	emailAddress = regexp.MustCompile(`[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}`)
)

// scrubURL keeps what locates a failure (origin and path) and drops what can
// carry a credential: query, fragment, userinfo and token path segments. The
// Learn client scrubs too, but the endpoint is public and not every caller is
// that client.
func scrubURL(raw string) string {
	if cut := strings.IndexAny(raw, "?#"); cut >= 0 {
		raw = raw[:cut]
	}
	raw = urlUserinfo.ReplaceAllString(raw, "$1")
	// Read the keyword from the unmodified path: book/manage/<token> masks
	// "manage" first, and checking the masked copy then kept the token after it.
	original := strings.Split(raw, "/")
	segments := append([]string(nil), original...)
	for i := 1; i < len(segments); i++ {
		if segments[i] != "" && tokenPathSegments[strings.ToLower(original[i-1])] {
			segments[i] = ":token"
		}
	}
	return strings.Join(segments, "/")
}

// scrubText applies scrubURL to every URL or path in free text and masks
// email addresses. Firefox frames ("fn@https://...") are not addresses.
func scrubText(s string) string {
	s = embeddedURL.ReplaceAllStringFunc(s, scrubURL)
	return emailAddress.ReplaceAllString(s, "[email]")
}

// clip trims to at most n runes. Byte slicing would split a multi-byte rune and
// produce invalid UTF-8 that Postgres rejects outright.
func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}

// stripControl removes control characters other than newline and tab. Stack
// traces are multi-line; NUL bytes are rejected by Postgres text columns.
func stripControl(s string) string {
	return strings.Map(func(r rune) rune {
		if r == '\n' || r == '\t' {
			return r
		}
		if r < 0x20 || r == 0x7f {
			return -1
		}
		return r
	}, s)
}

func clean(s string, n int) string {
	return clip(stripControl(s), n)
}

// cleanText is clean for fields a page fills from its own state (messages,
// stacks, URLs), which can carry tokens and addresses.
func cleanText(s string, n int) string {
	return clip(scrubText(stripControl(s)), n)
}

// encodedBytes is what one jsonb pair costs on the wire: the two JSON-escaped
// strings plus the `": "` and `", "` Postgres renders between them. Go's encoder
// also escapes <, > and &, which Postgres does not, so this over-estimates
// rather than under — the direction that keeps the insert inside the check.
func encodedBytes(key, value string) int {
	k, _ := json.Marshal(key)
	v, _ := json.Marshal(value)
	return len(k) + len(v) + 4
}

// clampMap keeps at most maxKeys entries, in sorted key order so the result is
// deterministic (a Go map range is not) and a client cannot decide which of its
// keys survive by ordering them. budget is the encoded ceiling; a pair that
// would breach it is skipped rather than truncated, because half a value is not
// worth losing the rest of the bag over.
func clampMap(in map[string]string, maxKeys, maxValue, budget int) map[string]string {
	if len(in) == 0 {
		return map[string]string{}
	}
	keys := make([]string, 0, len(in))
	for k := range in {
		if clean(k, maxKeyLen) == "" {
			continue
		}
		keys = append(keys, k)
	}
	sort.Strings(keys)
	if len(keys) > maxKeys {
		keys = keys[:maxKeys]
	}
	out := make(map[string]string, len(keys))
	size := len("{}")
	for _, k := range keys {
		key, value := clean(k, maxKeyLen), cleanText(in[k], maxValue)
		// Two raw keys can clean to the same key; first one wins, and the second
		// must not be billed twice.
		if _, taken := out[key]; taken {
			continue
		}
		cost := encodedBytes(key, value)
		if size+cost > budget {
			continue
		}
		out[key] = value
		size += cost
	}
	return out
}

// fingerprint groups repeats of the same crash. It is computed here, not taken
// from the client: grouping must not depend on a page that is by definition
// misbehaving. The top stack frame is included so two different call sites
// throwing the same message stay distinguishable.
func fingerprint(name, message, stack string) string {
	top := ""
	for _, line := range strings.Split(stack, "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "at ") || strings.Contains(trimmed, "@") {
			top = trimmed
			break
		}
	}
	sum := sha256.Sum256([]byte(name + "|" + message + "|" + top))
	return hex.EncodeToString(sum[:])[:32]
}

// occurredAt converts the client's epoch-millisecond stamp, discarding anything
// implausible rather than storing a clock that is obviously wrong.
func occurredAt(atMs int64, now time.Time) *time.Time {
	if atMs <= 0 {
		return nil
	}
	t := time.UnixMilli(atMs).UTC()
	if t.Before(now.Add(-maxClockSkew)) || t.After(now.Add(maxClockSkew)) {
		return nil
	}
	return &t
}

// normalize validates and clamps a beacon payload. The error is safe to return
// to the caller verbatim; every other malformation is clamped, never rejected,
// because a dropped crash report is a crash we never learn about.
func normalize(in ReportInput, now time.Time) (Report, error) {
	out := Report{
		Name:    cleanText(in.Name, maxNameLen),
		Message: cleanText(in.Message, maxMessageLen),
		Stack:   cleanText(in.Stack, maxStackLen),
		Where:   cleanText(in.Where, maxWhereLen),
		URL:     clip(emailAddress.ReplaceAllString(scrubURL(stripControl(in.URL)), "[email]"), maxURLLen),
		Release: clean(in.Release, maxReleaseLen),
		App:     strings.ToLower(clean(in.App, maxAppLen)),
		Tags:    clampMap(in.Tags, maxTagKeys, maxTagValLen, maxTagBytes),
		Extra:   clampMap(in.Extra, maxExtraKeys, maxExtraLen, maxExtraBytes),
	}
	if out.App == "" {
		out.App = "learn"
	}
	// A report with neither a name nor a message identifies nothing and cannot
	// be grouped — that is the one payload worth refusing.
	if out.Name == "" && out.Message == "" {
		return Report{}, errEmptyReport
	}
	out.Fingerprint = fingerprint(out.Name, out.Message, out.Stack)
	out.OccurredAt = occurredAt(in.At, now)
	return out, nil
}
