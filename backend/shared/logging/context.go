// Package logging provides shared structured logging context propagation,
// PII/secret redaction, and HTTP request-ID middleware across LinearBits Core,
// Learn, ERP, and Jobs.
package logging

import (
	"context"
	"log/slog"
	"strings"
)

type contextKey uint8

const (
	requestIDKey contextKey = iota + 1
	traceIDKey
	traceStateKey
	scopeKey
	tenantIDKey
	companyIDKey
	userIDKey
	moduleKey
	operationKey
	phaseKey
	impersonatorIDKey
	impersonatorRoleKey
	impersonationReasonKey
	logExtrasKey
	loggerKey
)

// Canonical scope identifiers for structured logs.
const (
	ScopePlatform = "platform"
	ScopeLearn    = "learn"
	ScopeERP      = "erp"
	ScopeJobs     = "jobs"
)

const (
	maxTraceStateContextLen = 512
	maxTraceStateLogLen     = 256
)

// LogExtras holds mutable request-scoped fields enriched by handlers and read
// by the request summary logger on return.
type LogExtras struct {
	Entity         string
	Action         string
	TenantID       string
	CompanyID      string
	UserID         string
	ResourceID     string
	IdempotencyKey string
}

// WithRequestID stores the correlation request ID on ctx.
func WithRequestID(ctx context.Context, id string) context.Context {
	if ctx == nil || strings.TrimSpace(id) == "" {
		return ctx
	}
	return context.WithValue(ctx, requestIDKey, strings.TrimSpace(id))
}

// WithTraceID stores the distributed trace ID on ctx.
func WithTraceID(ctx context.Context, id string) context.Context {
	if ctx == nil || strings.TrimSpace(id) == "" {
		return ctx
	}
	return context.WithValue(ctx, traceIDKey, strings.TrimSpace(id))
}

// WithTraceState stores the W3C tracestate header value (trimmed, capped).
func WithTraceState(ctx context.Context, state string) context.Context {
	if ctx == nil {
		return nil
	}
	state = strings.TrimSpace(state)
	if state == "" {
		return ctx
	}
	if len(state) > maxTraceStateContextLen {
		state = state[:maxTraceStateContextLen] + "...[truncated]"
	}
	return context.WithValue(ctx, traceStateKey, state)
}

// WithScope stores the service scope (platform, learn, erp, jobs) on ctx.
func WithScope(ctx context.Context, scope string) context.Context {
	if ctx == nil || strings.TrimSpace(scope) == "" {
		return ctx
	}
	return context.WithValue(ctx, scopeKey, strings.TrimSpace(scope))
}

// WithTenantID stores the tenant ID on ctx.
func WithTenantID(ctx context.Context, id string) context.Context {
	if ctx == nil || id == "" {
		return ctx
	}
	return context.WithValue(ctx, tenantIDKey, id)
}

// WithCompanyID stores the company ID on ctx.
func WithCompanyID(ctx context.Context, id string) context.Context {
	if ctx == nil || id == "" {
		return ctx
	}
	return context.WithValue(ctx, companyIDKey, id)
}

// WithUserID stores the authenticated user/profile ID on ctx.
func WithUserID(ctx context.Context, id string) context.Context {
	if ctx == nil || id == "" {
		return ctx
	}
	return context.WithValue(ctx, userIDKey, id)
}

// WithModule stores the logical module name on ctx.
func WithModule(ctx context.Context, module string) context.Context {
	if ctx == nil || module == "" {
		return ctx
	}
	return context.WithValue(ctx, moduleKey, module)
}

// WithOperationName stores the operation name on ctx.
func WithOperationName(ctx context.Context, op string) context.Context {
	if ctx == nil || op == "" {
		return ctx
	}
	return context.WithValue(ctx, operationKey, op)
}

// WithOperation sets both module and operation on ctx in one call.
func WithOperation(ctx context.Context, module, operation string) context.Context {
	return WithOperationName(WithModule(ctx, module), operation)
}

// WithRequestPhase stores the request phase label on ctx.
func WithRequestPhase(ctx context.Context, phase string) context.Context {
	if ctx == nil || phase == "" {
		return ctx
	}
	return context.WithValue(ctx, phaseKey, phase)
}

// WithImpersonator stores the impersonating staff actor's ID and role on ctx.
func WithImpersonator(ctx context.Context, id, role string) context.Context {
	if ctx == nil {
		return nil
	}
	if id != "" {
		ctx = context.WithValue(ctx, impersonatorIDKey, id)
	}
	if role != "" {
		ctx = context.WithValue(ctx, impersonatorRoleKey, role)
	}
	return ctx
}

// WithImpersonationReason stores the impersonation audit reason on ctx.
func WithImpersonationReason(ctx context.Context, reason string) context.Context {
	if ctx == nil || reason == "" {
		return ctx
	}
	return context.WithValue(ctx, impersonationReasonKey, reason)
}

// WithAuditScope attaches non-empty tenant, company, and user IDs to ctx.
func WithAuditScope(ctx context.Context, tenantID, companyID, userID string) context.Context {
	ctx = WithTenantID(ctx, tenantID)
	ctx = WithCompanyID(ctx, companyID)
	ctx = WithUserID(ctx, userID)
	return ctx
}

// PropagateAuditScope copies tenant, company, and user IDs from src onto dst.
func PropagateAuditScope(dst, src context.Context) context.Context {
	if dst == nil {
		dst = RootContext("logging", "propagate_audit_scope")
	}
	if src == nil {
		return dst
	}
	return WithAuditScope(
		dst,
		TenantIDFromContext(src),
		CompanyIDFromContext(src),
		UserIDFromContext(src),
	)
}

// RootContext returns a background context tagged with module and operation.
func RootContext(module, operation string) context.Context {
	return WithOperation(context.Background(), module, operation)
}

// DetachedOperationContext returns a background-rooted context that retains
// correlation, scope, and audit metadata from src.
func DetachedOperationContext(src context.Context, module, operation string) context.Context {
	ctx := RootContext(module, operation)
	if src == nil {
		return ctx
	}
	ctx = PropagateAuditScope(ctx, src)
	if scope := ScopeFromContext(src); scope != "" {
		ctx = WithScope(ctx, scope)
	}
	if requestID := RequestIDFromContext(src); requestID != "" {
		ctx = WithRequestID(ctx, requestID)
	}
	if traceID := TraceIDFromContext(src); traceID != "" {
		ctx = WithTraceID(ctx, traceID)
	}
	if traceState := TraceStateFromContext(src); traceState != "" {
		ctx = WithTraceState(ctx, traceState)
	}
	if phase := RequestPhaseFromContext(src); phase != "" {
		ctx = WithRequestPhase(ctx, phase)
	}
	if impID := ImpersonatorIDFromContext(src); impID != "" {
		ctx = WithImpersonator(ctx, impID, ImpersonatorRoleFromContext(src))
	}
	if reason := ImpersonationReasonFromContext(src); reason != "" {
		ctx = WithImpersonationReason(ctx, reason)
	}
	return ctx
}

// WithRequestLogExtras attaches mutable request log metadata to ctx.
func WithRequestLogExtras(ctx context.Context, extras *LogExtras) context.Context {
	if ctx == nil {
		return nil
	}
	return context.WithValue(ctx, logExtrasKey, extras)
}

// WithLogger stores a preconfigured logger on ctx.
func WithLogger(ctx context.Context, logger *slog.Logger) context.Context {
	if ctx == nil {
		return nil
	}
	return context.WithValue(ctx, loggerKey, logger)
}

// L returns the context logger or slog.Default().
func L(ctx context.Context) *slog.Logger {
	if ctx == nil {
		return slog.Default()
	}
	if l, ok := ctx.Value(loggerKey).(*slog.Logger); ok && l != nil {
		return l
	}
	return slog.Default()
}

// SetRequestLogTarget populates entity and action on ctx's LogExtras.
func SetRequestLogTarget(ctx context.Context, entity, action string) {
	if e := logExtrasFromCtx(ctx); e != nil {
		e.Entity = entity
		e.Action = action
	}
}

// SetRequestLogIdentity populates tenant, company, and user IDs on LogExtras.
func SetRequestLogIdentity(ctx context.Context, tenantID, companyID, userID string) {
	if e := logExtrasFromCtx(ctx); e != nil {
		if tenantID != "" {
			e.TenantID = tenantID
		}
		if companyID != "" {
			e.CompanyID = companyID
		}
		if userID != "" {
			e.UserID = userID
		}
	}
}

// SetRequestLogResourceKeys populates resource_id and idempotency_key on LogExtras.
func SetRequestLogResourceKeys(ctx context.Context, resourceID, idempotencyKey string) {
	if e := logExtrasFromCtx(ctx); e != nil {
		if resourceID != "" {
			e.ResourceID = resourceID
		}
		if idempotencyKey != "" {
			e.IdempotencyKey = idempotencyKey
		}
	}
}

// RequestResourceFromLogExtras returns resource_id and idempotency_key.
func RequestResourceFromLogExtras(ctx context.Context) (resourceID, idempotencyKey string) {
	if e := logExtrasFromCtx(ctx); e != nil {
		return e.ResourceID, e.IdempotencyKey
	}
	return "", ""
}

// GetRequestLogExtras returns entity and action from ctx's LogExtras.
func GetRequestLogExtras(ctx context.Context) (entity, action string) {
	if e := logExtrasFromCtx(ctx); e != nil {
		return e.Entity, e.Action
	}
	return "", ""
}

// RequestIdentityFromLogExtras returns tenant, company, and user IDs from LogExtras.
func RequestIdentityFromLogExtras(ctx context.Context) (tenantID, companyID, userID string) {
	if e := logExtrasFromCtx(ctx); e != nil {
		return e.TenantID, e.CompanyID, e.UserID
	}
	return "", "", ""
}

func logExtrasFromCtx(ctx context.Context) *LogExtras {
	if ctx == nil {
		return nil
	}
	e, _ := ctx.Value(logExtrasKey).(*LogExtras)
	return e
}

func RequestIDFromContext(ctx context.Context) string     { return stringFromCtx(ctx, requestIDKey) }
func TraceIDFromContext(ctx context.Context) string       { return stringFromCtx(ctx, traceIDKey) }
func TraceStateFromContext(ctx context.Context) string    { return stringFromCtx(ctx, traceStateKey) }
func ScopeFromContext(ctx context.Context) string         { return stringFromCtx(ctx, scopeKey) }
func TenantIDFromContext(ctx context.Context) string      { return stringFromCtx(ctx, tenantIDKey) }
func CompanyIDFromContext(ctx context.Context) string     { return stringFromCtx(ctx, companyIDKey) }
func UserIDFromContext(ctx context.Context) string        { return stringFromCtx(ctx, userIDKey) }
func ModuleFromContext(ctx context.Context) string        { return stringFromCtx(ctx, moduleKey) }
func OperationFromContext(ctx context.Context) string     { return stringFromCtx(ctx, operationKey) }
func RequestPhaseFromContext(ctx context.Context) string  { return stringFromCtx(ctx, phaseKey) }
func ImpersonatorIDFromContext(ctx context.Context) string { return stringFromCtx(ctx, impersonatorIDKey) }
func ImpersonatorRoleFromContext(ctx context.Context) string {
	return stringFromCtx(ctx, impersonatorRoleKey)
}
func ImpersonationReasonFromContext(ctx context.Context) string {
	return stringFromCtx(ctx, impersonationReasonKey)
}

func stringFromCtx(ctx context.Context, key contextKey) string {
	if ctx == nil {
		return ""
	}
	if v, ok := ctx.Value(key).(string); ok {
		return v
	}
	return ""
}
