package feedback

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/mail"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/clientip"
)

const (
	maxSubjectLen    = 160
	maxMessageLen    = 8000
	maxEmailLen      = 200
	maxRouteLen      = 120
	maxPathLen       = 400
	maxPageTitleLen  = 300
	maxVersionLen    = 60
	maxUserAgentLen  = 512
	maxContextBytes  = 16384
	maxAdminNoteLen  = 8000
	maxResolutionLen = 2000
	// maxScreenshotBytes mirrors FEEDBACK_SCREENSHOT_MAX_BYTES on the client and
	// the bytes CHECK in migration 197. All three must move together.
	maxScreenshotBytes = 3 * 1024 * 1024
	// maxScreenshotEdge matches the width/height CHECKs in migration 197. It is
	// absurdly generous on purpose: it exists to reject a garbage value, not to
	// second-guess a legitimately tall page capture.
	maxScreenshotEdge = 20000
	// maxScreenshotPixels is the check that actually bites. Compressed size is no
	// defence against a decompression bomb: a 300 KB solid-colour PNG can carry a
	// 20000x20000 canvas, and the triage console puts whatever we store into an
	// <img>, where it becomes a ~1.6 GB decode in an operator's tab. Our own
	// client downscales the long edge to 1600 (2.6 MP); 32 MP leaves room for an
	// un-downscaled ultrawide capture and still refuses the bomb.
	maxScreenshotPixels = 32_000_000
)

// screenshotMimes is the accepted encoding allowlist, identical to the CHECK in
// migration 197 and to FeedbackScreenshotMime on the client.
var screenshotMimes = []string{"image/webp", "image/png", "image/jpeg"}

// referenceAlphabet omits vowels and look-alike glyphs (0/O, 1/I/L) so a
// reference read aloud or retyped from a screenshot survives the round trip.
const referenceAlphabet = "23456789BCDFGHJKMNPQRSTVWXYZ"

// newReference returns a short, human-quotable submission id ("FB-7K2QMX").
func newReference() string {
	b := make([]byte, 6)
	if _, err := rand.Read(b); err != nil {
		// Uniqueness is enforced by the unique index; the caller retries on
		// collision, so a degraded-entropy reference is safe, not silent data loss.
		return "FB-XXXXXX"
	}
	out := make([]byte, 6)
	for i, v := range b {
		out[i] = referenceAlphabet[int(v)%len(referenceAlphabet)]
	}
	return "FB-" + string(out)
}

func oneOf(value string, allowed []string) bool {
	for _, a := range allowed {
		if value == a {
			return true
		}
	}
	return false
}

// clip trims a string to at most n runes, preserving UTF-8 boundaries. Byte
// slicing would split a multi-byte rune and produce invalid UTF-8 that Postgres
// rejects outright.
func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}

// stripControl removes control characters other than newline and tab. Reporters
// paste from terminals and editors; NUL bytes in particular are rejected by
// Postgres text columns.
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

// normalizedSubmission is a validated, storage-ready submission.
type normalizedSubmission struct {
	SubmitInput
	context []byte
	// Priority is resolved server-side — from the reporter's entitlements, or
	// from an operator's own choice on the internal form — never from an
	// unprivileged request body, which would make the field meaningless within
	// a day. These five shadow their same-named counterparts on the embedded
	// SubmitInput, which normalize zeroes so the untrusted copies cannot be
	// reached by a later caller reaching one level deeper.
	Priority string
	// Status is the status the report is filed AT. Empty means the column
	// default ('new'), which is every customer report and most tasks.
	Status string
	// AssigneeID is set when an operator claimed the task as they filed it.
	AssigneeID *string
	// AdminNote is operator-only context written at capture time.
	AdminNote string
	// Internal marks a team task rather than customer feedback.
	Internal bool
	// screenshot carries the *decoded* capture, or nil. The base64 the client
	// sent is deliberately not kept: nothing downstream wants it, and holding a
	// 4 MB string per in-flight submission is a memory bill for nothing.
	screenshot *screenshotBlob
	// screenshotDropped names why an attachment was discarded, for telemetry.
	// Empty when there was nothing to attach or the attachment was accepted.
	screenshotDropped string
}

// screenshotBlob is one validated capture, ready to insert.
type screenshotBlob struct {
	Mime   string
	Width  int
	Height int
	Data   []byte
}

// normalize validates and clamps a public submission. The returned error is
// safe to show the reporter verbatim.
func normalize(in SubmitInput) (normalizedSubmission, error) {
	out := normalizedSubmission{SubmitInput: in}
	// Drop the operator-only fields off the untrusted copy immediately. They are
	// re-applied by handleSubmit, from normalizeOperator, only behind the
	// CanManageFeedback gate — so no path exists where a submitted value
	// reaches storage without passing that check.
	out.SubmitInput.Priority = ""
	out.SubmitInput.Status = ""
	out.SubmitInput.AssignToMe = false
	out.SubmitInput.AdminNote = ""
	out.SubmitInput.Internal = false

	out.Kind = strings.ToLower(strings.TrimSpace(in.Kind))
	if out.Kind == "" {
		out.Kind = "idea"
	}
	if !oneOf(out.Kind, kinds) {
		return out, fmt.Errorf("kind must be one of %s", strings.Join(kinds, ", "))
	}

	out.Severity = strings.ToLower(strings.TrimSpace(in.Severity))
	if !oneOf(out.Severity, severities) {
		return out, errors.New("severity must be low, medium, high, or critical")
	}
	// Severity only means something for a defect report.
	if out.Kind != "bug" {
		out.Severity = ""
	}

	if in.Rating != nil {
		r := *in.Rating
		if r < 1 || r > 5 {
			return out, errors.New("rating must be between 1 and 5")
		}
		out.Rating = &r
	}

	// Empty message is allowed — page context alone is enough for a quick ping.
	out.Message = stripControl(clip(in.Message, maxMessageLen))

	out.ContactEmail = strings.TrimSpace(clip(in.ContactEmail, maxEmailLen))
	if out.ContactEmail != "" {
		// A bare address only: "Bob <bob@x.com>" parses, but it is later handed
		// to SMTP RCPT verbatim, which wants the addr-spec.
		addr, err := mail.ParseAddress(out.ContactEmail)
		if err != nil || addr.Address != out.ContactEmail {
			return out, errors.New("please provide a valid email or leave it blank")
		}
	}
	// Consent without a reachable address is not consent to anything.
	out.AllowContact = in.AllowContact && out.ContactEmail != ""

	out.App = strings.ToLower(clip(in.App, 40))
	if !oneOf(out.App, apps) {
		out.App = "pad"
	}
	out.Route = stripControl(clip(in.Route, maxRouteLen))
	out.Path = stripControl(clip(in.Path, maxPathLen))
	out.PageTitle = stripControl(clip(in.PageTitle, maxPageTitleLen))
	out.AppVersion = stripControl(clip(in.AppVersion, maxVersionLen))

	out.Subject = singleLine(stripControl(clip(in.Subject, maxSubjectLen)))
	if out.Kind == "refund" && out.Subject == "" && strings.TrimSpace(out.Message) == "" {
		return out, errors.New("refund request needs a charge date, amount, or reason")
	}
	if out.Subject == "" {
		out.Subject = singleLine(defaultSubject(out.Message, out.PageTitle, out.Route, out.Kind))
	}

	ctx, err := normalizeContext(in.Context)
	if err != nil {
		return out, err
	}
	out.context = ctx

	out.Target = normalizeTarget(in.Target)

	out.screenshot, out.screenshotDropped = normalizeScreenshot(in.Screenshot)
	// The base64 has served its purpose. Clearing it keeps the decoded bytes the
	// single representation past this point and lets the string be collected.
	out.Screenshot = nil
	return out, nil
}

// normalizeScreenshot validates an attached capture, returning the decoded blob
// or nil plus the reason it was dropped.
//
// A bad attachment never fails the submission. The reporter's words are the
// report; the picture is a bonus, and refusing the whole POST because a browser
// produced an encoding we did not expect would throw away the one thing we
// actually needed. Every rejection path below therefore returns (nil, reason)
// and lets the text through.
func normalizeScreenshot(in *ScreenshotInput) (*screenshotBlob, string) {
	if in == nil {
		return nil, ""
	}

	mime := strings.ToLower(strings.TrimSpace(in.Mime))
	if !oneOf(mime, screenshotMimes) {
		return nil, "mime"
	}

	data, ok := decodeScreenshotData(in.Data)
	if !ok {
		return nil, "encoding"
	}
	if len(data) < 1 || len(data) > maxScreenshotBytes {
		return nil, "size"
	}
	// The declared mime decides the Content-Type we later serve back with
	// nosniff, so it is not allowed to be a claim: sniff the bytes and make the
	// payload prove it. A PNG announced as image/webp is dropped, not stored.
	if sniffImageMime(data) != mime {
		return nil, "content"
	}

	// Same rule for the size: read it out of the image header rather than
	// believing the two integers the client sent. Those are what the admin
	// console labels the capture with, and — more to the point — a declaration
	// nobody checks bounds nothing at all.
	width, height, ok := imageDimensions(mime, data)
	if !ok {
		return nil, "header"
	}
	if width < 1 || height < 1 || width > maxScreenshotEdge || height > maxScreenshotEdge {
		return nil, "dimensions"
	}
	if width*height > maxScreenshotPixels {
		return nil, "pixels"
	}

	return &screenshotBlob{Mime: mime, Width: width, Height: height, Data: data}, ""
}

// imageDimensions reads the pixel size out of an image header.
//
// Hand-parsed rather than handed to image.DecodeConfig: there is no WebP decoder
// in the standard library, so two of the three formats would need this code
// anyway, and reading four fixed offsets is both cheaper and easier to reason
// about than pulling full decoders in to answer a bounds question.
func imageDimensions(mime string, data []byte) (int, int, bool) {
	switch mime {
	case "image/png":
		// 8-byte signature, 4-byte chunk length, "IHDR", then two big-endian uint32.
		if len(data) < 24 || string(data[12:16]) != "IHDR" {
			return 0, 0, false
		}
		return int(be32(data[16:20])), int(be32(data[20:24])), true
	case "image/jpeg":
		return jpegDimensions(data)
	case "image/webp":
		return webpDimensions(data)
	}
	return 0, 0, false
}

func be32(b []byte) uint32 {
	return uint32(b[0])<<24 | uint32(b[1])<<16 | uint32(b[2])<<8 | uint32(b[3])
}

func le16(b []byte) int { return int(b[0]) | int(b[1])<<8 }

// jpegDimensions walks the segment chain to the frame header. The size lives in
// whichever SOFn segment comes first, and which SOFn it is depends on the
// encoding (baseline, progressive, arithmetic), so the marker is matched by
// range with the three non-frame markers in that range excluded.
func jpegDimensions(data []byte) (int, int, bool) {
	for i := 2; i+9 < len(data); {
		if data[i] != 0xFF {
			return 0, 0, false
		}
		marker := data[i+1]
		// Padding fill bytes are legal between segments.
		if marker == 0xFF {
			i++
			continue
		}
		length := int(data[i+2])<<8 | int(data[i+3])
		if length < 2 {
			return 0, 0, false
		}
		isFrame := marker >= 0xC0 && marker <= 0xCF &&
			marker != 0xC4 && marker != 0xC8 && marker != 0xCC
		if isFrame {
			// length(2) precision(1) height(2) width(2)
			if i+9 >= len(data) {
				return 0, 0, false
			}
			height := int(data[i+5])<<8 | int(data[i+6])
			width := int(data[i+7])<<8 | int(data[i+8])
			return width, height, true
		}
		// Start of scan: the entropy-coded data begins here and there is no
		// frame header left to find.
		if marker == 0xDA {
			return 0, 0, false
		}
		i += 2 + length
	}
	return 0, 0, false
}

// webpDimensions handles the three chunk layouts a RIFF/WEBP file can carry:
// VP8 (lossy), VP8L (lossless) and VP8X (extended, which states the canvas size
// up front). Offsets are from the WebP container spec.
func webpDimensions(data []byte) (int, int, bool) {
	if len(data) < 20 {
		return 0, 0, false
	}
	switch string(data[12:16]) {
	case "VP8 ":
		// 3-byte frame tag, 3-byte sync code, then 14-bit width and height.
		if len(data) < 30 || data[23] != 0x9D || data[24] != 0x01 || data[25] != 0x2A {
			return 0, 0, false
		}
		return le16(data[26:28]) & 0x3FFF, le16(data[28:30]) & 0x3FFF, true
	case "VP8L":
		// 1-byte signature, then 14 bits of (width-1) and 14 of (height-1)
		// packed little-endian across the next four bytes.
		if len(data) < 25 || data[20] != 0x2F {
			return 0, 0, false
		}
		bits := uint32(data[21]) | uint32(data[22])<<8 | uint32(data[23])<<16 | uint32(data[24])<<24
		return int(bits&0x3FFF) + 1, int((bits>>14)&0x3FFF) + 1, true
	case "VP8X":
		// 4 bytes of flags, then 24-bit little-endian (canvas width-1, height-1).
		if len(data) < 30 {
			return 0, 0, false
		}
		width := int(data[24]) | int(data[25])<<8 | int(data[26])<<16
		height := int(data[27]) | int(data[28])<<8 | int(data[29])<<16
		return width + 1, height + 1, true
	}
	return 0, 0, false
}

// decodeScreenshotData turns the wire string into bytes. The contract is bare
// base64, but a client that forgets to strip the data-URL header is making an
// obvious, harmless mistake — strip it rather than lose the capture. Padding is
// likewise optional.
func decodeScreenshotData(raw string) ([]byte, bool) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return nil, false
	}
	if strings.HasPrefix(s, "data:") {
		i := strings.Index(s, ",")
		if i < 0 {
			return nil, false
		}
		s = s[i+1:]
	}
	// Some encoders wrap at 76 columns; whitespace is never part of the payload.
	s = strings.Map(func(r rune) rune {
		if r == '\n' || r == '\r' || r == ' ' || r == '\t' {
			return -1
		}
		return r
	}, s)

	if data, err := base64.StdEncoding.DecodeString(s); err == nil {
		return data, true
	}
	if data, err := base64.RawStdEncoding.DecodeString(s); err == nil {
		return data, true
	}
	return nil, false
}

// sniffImageMime names what the bytes actually are. The three magic numbers are
// checked directly because they are the only encodings we accept and the test
// should read like the spec; anything else falls through to the stdlib sniffer,
// which by construction answers with a type that fails the allowlist.
func sniffImageMime(data []byte) string {
	switch {
	case len(data) >= 12 && string(data[0:4]) == "RIFF" && string(data[8:12]) == "WEBP":
		return "image/webp"
	case len(data) >= 8 && string(data[0:8]) == "\x89PNG\r\n\x1a\n":
		return "image/png"
	case len(data) >= 3 && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF:
		return "image/jpeg"
	}
	detected, _, _ := strings.Cut(http.DetectContentType(data), ";")
	return strings.TrimSpace(detected)
}

// normalizeContext guarantees the diagnostics envelope is a JSON object within
// the column's size cap. Anything else is dropped rather than failing the
// submission — losing diagnostics is better than losing the report.
func normalizeContext(raw json.RawMessage) ([]byte, error) {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || trimmed == "null" {
		return []byte("{}"), nil
	}
	if len(trimmed) > maxContextBytes {
		return nil, errors.New("attached page details are too large")
	}
	var probe map[string]any
	if err := json.Unmarshal([]byte(trimmed), &probe); err != nil {
		//nolint:nilerr // invalid context JSON degrades to empty object
		return []byte("{}"), nil
	}
	// jsonb refuses \u0000, so one NUL in any value failed the insert.
	compact, err := json.Marshal(stripContextNUL(probe))
	if err != nil {
		//nolint:nilerr // unmarshalable sanitized context degrades to empty object
		return []byte("{}"), nil
	}
	// The column checks octet_length(context::text), and jsonb prints a space
	// after every ':' and ',', so a compact body under the cap could still
	// fail the insert.
	if jsonbTextBytes(compact) > maxContextBytes {
		return nil, errors.New("attached page details are too large")
	}
	return compact, nil
}

// stripContextNUL removes NUL from every key and string value.
func stripContextNUL(v any) any {
	switch t := v.(type) {
	case string:
		return strings.ReplaceAll(t, "\x00", "")
	case []any:
		for i := range t {
			t[i] = stripContextNUL(t[i])
		}
		return t
	case map[string]any:
		out := make(map[string]any, len(t))
		for k, val := range t {
			out[strings.ReplaceAll(k, "\x00", "")] = stripContextNUL(val)
		}
		return out
	default:
		return v
	}
}

// jsonbTextBytes is the length Postgres gives compact JSON as jsonb text: one
// extra byte for each ':' and ',' outside a string.
func jsonbTextBytes(compact []byte) int {
	n := len(compact)
	inString, escaped := false, false
	for _, c := range compact {
		switch {
		case escaped:
			escaped = false
		case inString && c == '\\':
			escaped = true
		case c == '"':
			inString = !inString
		case !inString && (c == ':' || c == ','):
			n++
		}
	}
	return n
}

// singleLine folds every run of whitespace into one space. A subject becomes a
// mail header, and both transports refuse one that carries a line break: the
// ticket saved but no notification or operator reply for it ever sent.
func singleLine(s string) string {
	return strings.Join(strings.Fields(s), " ")
}

// summarize derives a subject line from the first sentence of the message so
// the inbox is scannable even when the reporter did not title their report.
func summarize(message string) string {
	line := message
	if i := strings.IndexAny(line, ".\n"); i > 0 {
		line = line[:i]
	}
	return clip(line, 80)
}

// defaultSubject keeps the inbox scannable when the reporter skips both subject
// and message — fall back to the page they were on, then the kind+route.
func defaultSubject(message, pageTitle, route, kind string) string {
	if message != "" {
		return summarize(message)
	}
	if pageTitle != "" {
		return clip(pageTitle, 80)
	}
	if route != "" {
		return clip(kind+" · "+route, 80)
	}
	return "Feedback"
}

// clientIP resolves the caller address used for abuse triage; it is never
// returned on the reporter-facing API. Parsing X-Forwarded-For here would let a
// reporter pin their submissions on any address they name, so resolution goes
// through the shared resolver that only trusts the header behind our edge.
func clientIP(r *http.Request) string {
	return clip(clientip.From(r), 64)
}
