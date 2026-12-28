package logging

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"strings"
)

// NewContextAttrsHandler wraps next so every slog record emitted with a
// populated context automatically carries request_id, trace_id, tracestate,
// scope, tenant_id, company_id, user_id, module, operation, phase, and
// impersonator metadata without duplicating attributes already on the record.
func NewContextAttrsHandler(next slog.Handler) slog.Handler {
	if next == nil {
		next = slog.NewJSONHandler(io.Discard, nil)
	}
	return &contextAttrsHandler{next: next}
}

type contextAttrsHandler struct {
	next slog.Handler
}

func (h *contextAttrsHandler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.next.Enabled(ctx, level)
}

func (h *contextAttrsHandler) Handle(ctx context.Context, record slog.Record) error {
	if ctx == nil {
		return h.next.Handle(ctx, record)
	}
	extras := contextCorrelationAttrs(ctx)
	if len(extras) == 0 {
		return h.next.Handle(ctx, record)
	}
	present := make(map[string]struct{}, record.NumAttrs())
	record.Attrs(func(a slog.Attr) bool {
		present[a.Key] = struct{}{}
		return true
	})
	for _, a := range extras {
		if _, exists := present[a.Key]; !exists {
			record.AddAttrs(a)
		}
	}
	return h.next.Handle(ctx, record)
}

func (h *contextAttrsHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return &contextAttrsHandler{next: h.next.WithAttrs(attrs)}
}

func (h *contextAttrsHandler) WithGroup(name string) slog.Handler {
	return &contextAttrsHandler{next: h.next.WithGroup(name)}
}

func contextCorrelationAttrs(ctx context.Context) []slog.Attr {
	var out []slog.Attr
	appendStr := func(key, val string) {
		if val != "" {
			out = append(out, slog.String(key, val))
		}
	}
	appendStr("scope", ScopeFromContext(ctx))
	appendStr("request_id", RequestIDFromContext(ctx))
	appendStr("trace_id", TraceIDFromContext(ctx))
	if ts := TraceStateFromContext(ctx); ts != "" {
		if len(ts) > maxTraceStateLogLen {
			ts = ts[:maxTraceStateLogLen] + "...[truncated]"
		}
		out = append(out, slog.String("tracestate", ts))
	}
	appendStr("tenant_id", TenantIDFromContext(ctx))
	appendStr("company_id", CompanyIDFromContext(ctx))
	appendStr("user_id", UserIDFromContext(ctx))
	appendStr("module", ModuleFromContext(ctx))
	appendStr("operation", OperationFromContext(ctx))
	appendStr("phase", RequestPhaseFromContext(ctx))
	appendStr("impersonator_id", ImpersonatorIDFromContext(ctx))
	appendStr("impersonator_role", ImpersonatorRoleFromContext(ctx))
	appendStr("impersonation_reason", ImpersonationReasonFromContext(ctx))
	return out
}

// NewRedactingHandler wraps next so secret attribute keys are stripped and
// embedded emails/tokens are redacted from string values before writing.
func NewRedactingHandler(next slog.Handler) slog.Handler {
	if next == nil {
		next = slog.NewJSONHandler(io.Discard, nil)
	}
	return &redactingHandler{next: next}
}

type redactingHandler struct {
	next   slog.Handler
	groups []string
}

func (h *redactingHandler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.next.Enabled(ctx, level)
}

func (h *redactingHandler) Handle(ctx context.Context, record slog.Record) error {
	prefix := groupPrefix(h.groups)
	if !recordNeedsRedaction(record, prefix) {
		return h.next.Handle(ctx, record)
	}
	clean := slog.NewRecord(record.Time, record.Level, RedactText(record.Message), record.PC)
	record.Attrs(func(attr slog.Attr) bool {
		if kept, ok := redactAttr(attr, prefix); ok {
			clean.AddAttrs(kept)
		}
		return true
	})
	return h.next.Handle(ctx, clean)
}

func (h *redactingHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return &redactingHandler{
		next:   h.next.WithAttrs(redactAttrs(attrs, groupPrefix(h.groups))),
		groups: h.groups,
	}
}

func (h *redactingHandler) WithGroup(name string) slog.Handler {
	if name == "" {
		return h
	}
	groups := make([]string, len(h.groups)+1)
	copy(groups, h.groups)
	groups[len(h.groups)] = name
	return &redactingHandler{
		next:   h.next.WithGroup(name),
		groups: groups,
	}
}

func groupPrefix(groups []string) string {
	if len(groups) == 0 {
		return ""
	}
	return strings.Join(groups, ".") + "."
}

func needsTextRedaction(s string) bool {
	return strings.Contains(s, "@") ||
		((strings.Contains(s, "?") || strings.Contains(s, "&")) && strings.Contains(s, "=") && querySecretPat.MatchString(s)) ||
		tokenPattern.MatchString(s) ||
		(strings.Contains(s, "://") && dsnPattern.MatchString(s))
}

func recordNeedsRedaction(record slog.Record, prefix string) bool {
	if needsTextRedaction(record.Message) {
		return true
	}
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
	resolved, ok := safeResolveValue(attr.Value)
	if !ok || origKind == slog.KindLogValuer {
		return true
	}
	if attr.Key == "" && resolved.Equal(slog.Value{}) {
		return true
	}
	key := attr.Key
	if prefix != "" {
		key = prefix + key
	}
	if ShouldScrubKey(key) {
		return true
	}
	switch resolved.Kind() {
	case slog.KindString:
		s := resolved.String()
		return needsTextRedaction(s)
	case slog.KindAny:
		switch v := resolved.Any().(type) {
		case error:
			if orig, ok := safeFormatValue(v.Error); ok {
				return needsTextRedaction(orig)
			}
		case fmt.Stringer:
			if orig, ok := safeFormatValue(v.String); ok {
				return needsTextRedaction(orig)
			}
		}
	case slog.KindGroup:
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
	}
	return false
}
