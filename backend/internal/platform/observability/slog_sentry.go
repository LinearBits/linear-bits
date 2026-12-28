package observability

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"regexp"
	"strings"
	"sync"
	"time"

	sentry "github.com/getsentry/sentry-go"
)

// Messages already reported via CapturePanic — forwarding them from slog would
// double-count the same crash (once as Fatal panic, once as Error log).
var panicAlreadyReported = map[string]struct{}{
	"panic recovered":              {},
	"recovered goroutine panic":    {},
	"worker panic recovered":       {},
	"voiceclone: background panic": {},
	// The mounted ERP reports these itself (erpcontract.Options.ReportPanic).
	"jobs.panic":                     {},
	"jobs.panic.critical":            {},
	"eventbus.handler.panic":         {},
	"server.process.panic_recovered": {},
}

// Keys that must not leave the process through Sentry or structured stdout.
// This matches SendDefaultPII: false across both observability sinks.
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
}

var emailPattern = regexp.MustCompile(`[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[^\s@<>"'(),;:]+`)

func redactEmails(s string) string {
	if !strings.Contains(s, "@") {
		return s
	}
	return emailPattern.ReplaceAllString(s, "[email]")
}

// scrubEventText is the client's BeforeSend: error text reaches Sentry raw on
// every path (exceptions, messages, tags, slog context), and any of them can
// quote an address, so the last stop scrubs them all.
func scrubEventText(event *sentry.Event, _ *sentry.EventHint) *sentry.Event {
	if event == nil {
		return nil
	}
	event.Message = redactEmails(event.Message)
	for i := range event.Exception {
		event.Exception[i].Value = redactEmails(event.Exception[i].Value)
	}
	for key, value := range event.Tags {
		event.Tags[key] = redactEmails(value)
	}
	for _, ctx := range event.Contexts {
		for key, value := range ctx {
			if s, ok := value.(string); ok {
				ctx[key] = redactEmails(s)
			}
		}
	}
	for _, crumb := range event.Breadcrumbs {
		if crumb == nil {
			continue
		}
		crumb.Message = redactEmails(crumb.Message)
		for key, value := range crumb.Data {
			if s, ok := value.(string); ok {
				crumb.Data[key] = redactEmails(s)
			}
		}
	}
	return event
}

// Stack traces carry no PII, so they stay in stdout where they are the only
// trace of a panic when Sentry is off; Sentry gets stacks from CapturePanic.
var sentryOnlyScrubAttrKeys = map[string]struct{}{
	"stack": {},
}

// SentryOptInKey is the slog attr that opts an Info record into Sentry.
// Errors and warnings are always forwarded; Info is not, unless this is true:
//
//	slog.Info("deploy marker", observability.SentryOptIn())
const SentryOptInKey = "sentry"

// SentryOptIn returns the attr that marks an Info log as important enough for Sentry.
func SentryOptIn() slog.Attr { return slog.Bool(SentryOptInKey, true) }

// NewSentryHandler wraps next so every slog record still reaches stdout, and
// Error/Warn (plus Info tagged sentry=true) are forwarded to Sentry when
// reporting is enabled.
func NewSentryHandler(next slog.Handler) slog.Handler {
	if next == nil {
		next = slog.NewJSONHandler(io.Discard, nil)
	}
	return &sentryHandler{next: next}
}

type sentryHandler struct {
	next   slog.Handler
	attrs  []slog.Attr
	groups []string
}

func (h *sentryHandler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.next.Enabled(ctx, level)
}

func (h *sentryHandler) Handle(ctx context.Context, record slog.Record) error {
	err := h.next.Handle(ctx, redactedLogRecord(record, groupPrefix(h.groups)))
	h.forward(record)
	return err
}

func (h *sentryHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	cloned := *h
	cloned.next = h.next.WithAttrs(redactedLogAttrs(attrs, groupPrefix(h.groups)))
	cloned.attrs = append(cloneAttrs(h.attrs), attrs...)
	return &cloned
}

func redactedLogRecord(record slog.Record, prefix string) slog.Record {
	// Fast path: skip allocating a cloned Record when every attribute passes as-is
	// (the common case for routine Info request logs).
	if !recordNeedsRedaction(record, prefix) {
		return record
	}
	redacted := slog.NewRecord(record.Time, record.Level, record.Message, record.PC)
	record.Attrs(func(attr slog.Attr) bool {
		if clean, ok := redactedLogAttr(attr, prefix); ok {
			redacted.AddAttrs(clean)
		}
		return true
	})
	return redacted
}

func recordNeedsRedaction(record slog.Record, prefix string) bool {
	needs := false
	record.Attrs(func(attr slog.Attr) bool {
		if attrNeedsRedaction(attr, prefix) {
			needs = true
			return false
		}
		return true
	})
	return needs
}

func attrNeedsRedaction(attr slog.Attr, prefix string) bool {
	origKind := attr.Value.Kind()
	resolved := attr.Value.Resolve()
	if origKind == slog.KindLogValuer {
		return true
	}
	if attr.Key == "" && resolved.Equal(slog.Value{}) {
		return true
	}
	key := attr.Key
	if prefix != "" {
		key = prefix + attr.Key
	}
	if shouldScrubAttr(key) {
		return true
	}
	if resolved.Kind() != slog.KindGroup {
		return false
	}
	children := resolved.Group()
	if len(children) == 0 {
		return true
	}
	childPrefix := key + "."
	for _, child := range children {
		if attrNeedsRedaction(child, childPrefix) {
			return true
		}
	}
	return false
}

func redactedLogAttrs(attrs []slog.Attr, prefix string) []slog.Attr {
	out := make([]slog.Attr, 0, len(attrs))
	for _, attr := range attrs {
		if clean, ok := redactedLogAttr(attr, prefix); ok {
			out = append(out, clean)
		}
	}
	return out
}

func redactedLogAttr(attr slog.Attr, prefix string) (slog.Attr, bool) {
	attr.Value = attr.Value.Resolve()
	if attr.Equal(slog.Attr{}) {
		return slog.Attr{}, false
	}
	key := prefix + attr.Key
	if shouldScrubAttr(key) {
		return slog.Attr{}, false
	}
	if attr.Value.Kind() != slog.KindGroup {
		return attr, true
	}
	children := redactedLogAttrs(attr.Value.Group(), key+".")
	if len(children) == 0 {
		return slog.Attr{}, false
	}
	return slog.Attr{Key: attr.Key, Value: slog.GroupValue(children...)}, true
}

func (h *sentryHandler) WithGroup(name string) slog.Handler {
	if name == "" {
		return h
	}
	cloned := *h
	cloned.next = h.next.WithGroup(name)
	cloned.groups = append(append([]string{}, h.groups...), name)
	return &cloned
}

// warnEventInterval is how often one Warn message may reach Sentry. Warnings
// are routine and often caused by the user (a cancelled sign-in, a refused
// request); a burst of one used to spend the event quota and drown errors.
const warnEventInterval = 10 * time.Minute

// maxThrottledWarnings bounds the per-message table; past it the table starts
// over, which at worst lets a warning through early.
const maxThrottledWarnings = 1024

type warnThrottle struct {
	mu   sync.Mutex
	last map[string]time.Time
}

var sentryWarnThrottle = &warnThrottle{}

func (t *warnThrottle) allow(message string, now time.Time) bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	if at, ok := t.last[message]; ok && now.Sub(at) < warnEventInterval {
		return false
	}
	if t.last == nil || len(t.last) >= maxThrottledWarnings {
		t.last = map[string]time.Time{}
	}
	t.last[message] = now
	return true
}

// warnThrottleKey is what one warning is throttled by: its message, and the
// failure it names when it carries an event attr. Every telemetry.Failure
// logs the same "product event" message, and one failure must not silence
// the others.
func warnThrottleKey(message string, attrs map[string]any) string {
	if event, ok := attrs["event"].(string); ok && event != "" {
		return message + "\x00" + event
	}
	return message
}

func (h *sentryHandler) forward(record slog.Record) {
	if !sentryRT.enabled.Load() && !hasErrorSink() {
		return
	}
	if _, skip := panicAlreadyReported[record.Message]; skip {
		return
	}

	// Every request writes an Info line; decide before building the attr map.
	if record.Level < slog.LevelWarn && (record.Level < slog.LevelInfo || !h.optedIn(record)) {
		return
	}
	attrs := collectAttrs(h.attrs, h.groups, record)
	if _, hasError := attrs["error"]; !hasError {
		if err, ok := attrs["err"].(error); ok {
			attrs["error"] = err
			delete(attrs, "err")
		}
	}
	if err, ok := attrs["error"].(error); ok && errors.Is(err, context.Canceled) {
		return
	}
	if record.Level >= slog.LevelWarn && record.Level < slog.LevelError &&
		!sentryWarnThrottle.allow(warnThrottleKey(record.Message, attrs), time.Now()) {
		return
	}
	optInInfo := false
	if v, ok := attrs[SentryOptInKey]; ok {
		optInInfo = boolish(v)
		delete(attrs, SentryOptInKey)
	}

	switch {
	case record.Level >= slog.LevelError:
		// always
	case record.Level >= slog.LevelWarn:
		// always
	case record.Level >= slog.LevelInfo && optInInfo:
		// important Info only
	default:
		return
	}

	tags, extra := splitTagsExtra(attrs)
	if tags == nil {
		tags = map[string]string{}
	}
	tags["source"] = "slog"

	level := slogLevelToSentry(record.Level)
	errVal, hasErr := attrs["error"]
	if record.Level >= slog.LevelError && hasErr {
		if err, ok := errVal.(error); ok && err != nil {
			captureSlogException(err, tags, extra)
			return
		}
	}
	// splitTagsExtra skips "error"; without this a warning reached Sentry
	// carrying only its message, never the cause.
	if hasErr && errVal != nil {
		if s := fmt.Sprint(errVal); s != "" && s != "<nil>" {
			if extra == nil {
				extra = map[string]string{}
			}
			extra["error"] = scrubClip(s, 500)
		}
	}
	CaptureMessage(record.Message, level, tags, extra)
}

// optedIn reports whether collectAttrs would yield a truthy SentryOptInKey,
// without allocating the map: later attrs win, as map writes do.
func (h *sentryHandler) optedIn(record slog.Record) bool {
	if len(h.groups) > 0 {
		return false // every key is prefixed, so the bare opt-in key cannot appear
	}
	opt := false
	var visit func(a slog.Attr)
	visit = func(a slog.Attr) {
		a.Value = a.Value.Resolve()
		if a.Value.Kind() == slog.KindGroup {
			if a.Key == "" {
				for _, ga := range a.Value.Group() {
					visit(ga)
				}
			}
			return
		}
		if a.Key == SentryOptInKey {
			opt = boolish(a.Value.Any())
		}
	}
	for _, a := range h.attrs {
		visit(a)
	}
	record.Attrs(func(a slog.Attr) bool {
		visit(a)
		return true
	})
	return opt
}

func collectAttrs(base []slog.Attr, groups []string, record slog.Record) map[string]any {
	out := make(map[string]any, len(base)+8)
	prefix := groupPrefix(groups)
	for _, a := range base {
		putAttr(out, prefix, a)
	}
	record.Attrs(func(a slog.Attr) bool {
		putAttr(out, prefix, a)
		return true
	})
	return out
}

func putAttr(out map[string]any, prefix string, a slog.Attr) {
	a.Value = a.Value.Resolve()
	if a.Equal(slog.Attr{}) {
		return
	}
	key := a.Key
	if prefix != "" {
		key = prefix + key
	}
	if a.Value.Kind() == slog.KindGroup {
		groupPrefix := key
		if groupPrefix != "" {
			groupPrefix += "."
		}
		for _, ga := range a.Value.Group() {
			putAttr(out, groupPrefix, ga)
		}
		return
	}
	out[key] = a.Value.Any()
}

func groupPrefix(groups []string) string {
	if len(groups) == 0 {
		return ""
	}
	return strings.Join(groups, ".") + "."
}

func splitTagsExtra(attrs map[string]any) (tags map[string]string, extra map[string]string) {
	for key, value := range attrs {
		if key == "error" {
			continue
		}
		if shouldScrubAttr(key) || shouldScrubSentryAttr(key) {
			continue
		}
		s := fmt.Sprint(value)
		if s == "" || s == "<nil>" {
			continue
		}
		// Short scalar-looking values become tags; longer strings stay as extra.
		if len(s) <= 64 && !strings.ContainsAny(s, "\n\r") {
			if tags == nil {
				tags = map[string]string{}
			}
			tags[key] = redactEmails(s)
			continue
		}
		if extra == nil {
			extra = map[string]string{}
		}
		extra[key] = scrubClip(s, 500)
	}
	return tags, extra
}

// scrubClip redacts emails before cutting s to at most limit bytes on a rune
// boundary: a cut can leave "jane@exam", which the pattern no longer recognises.
func scrubClip(s string, limit int) string {
	s = redactEmails(s)
	if len(s) <= limit {
		return s
	}
	cut := limit
	for cut > 0 && (s[cut]&0xC0) == 0x80 {
		cut--
	}
	return s[:cut]
}

func shouldScrubAttr(key string) bool {
	return keyIn(scrubAttrKeys, key)
}

func shouldScrubSentryAttr(key string) bool {
	return keyIn(sentryOnlyScrubAttrKeys, key)
}

func keyIn(keys map[string]struct{}, key string) bool {
	lower := key
	if !isLowerASCII(key) {
		lower = strings.ToLower(key)
	}
	if _, ok := keys[lower]; ok {
		return true
	}
	// Nested or compound keys like "auth.email", "user_email", "x-api-key",
	// or "reset.token": check the trailing segment after '.', '_', or '-'.
	if i := strings.LastIndexAny(lower, "._-"); i >= 0 {
		if _, ok := keys[lower[i+1:]]; ok {
			return true
		}
	}
	return false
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

func boolish(v any) bool {
	switch t := v.(type) {
	case bool:
		return t
	case string:
		switch strings.ToLower(strings.TrimSpace(t)) {
		case "1", "true", "yes":
			return true
		}
	}
	return false
}

func slogLevelToSentry(level slog.Level) sentry.Level {
	switch {
	case level >= slog.LevelError:
		return sentry.LevelError
	case level >= slog.LevelWarn:
		return sentry.LevelWarning
	default:
		return sentry.LevelInfo
	}
}

func cloneAttrs(attrs []slog.Attr) []slog.Attr {
	if len(attrs) == 0 {
		return nil
	}
	out := make([]slog.Attr, len(attrs))
	copy(out, attrs)
	return out
}
