package httputil

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"sync/atomic"

	"github.com/LinearBits/linear-bits/shared/logging"
)

// ContentTypeProblemJSON is the canonical RFC 7807 media type for API errors.
const ContentTypeProblemJSON = "application/problem+json; charset=utf-8"

const defaultErrorTypeBaseURL = "https://linearbits.com/errors/"

var errorTypeBaseURL atomic.Value // string

// ConfigureErrorTypeBaseURL sets the prefix used for RFC 7807 problem `type` URIs.
func ConfigureErrorTypeBaseURL(base string) {
	trimmed := strings.TrimSpace(base)
	if trimmed == "" {
		trimmed = defaultErrorTypeBaseURL
	}
	errorTypeBaseURL.Store(strings.TrimRight(trimmed, "/") + "/")
}

func problemTypeURI(code string) string {
	base, _ := errorTypeBaseURL.Load().(string)
	if base == "" {
		base = defaultErrorTypeBaseURL
	}
	code = strings.TrimSpace(code)
	if code == "" {
		return base + "unknown"
	}
	return base + code
}

// Problem is the unified RFC 7807 superset error envelope served by Learn, ERP,
// and Jobs APIs. Error mirrors Detail so both RFC 7807 clients and legacy
// string-error readers see the exact same message.
type Problem struct {
	Type      string         `json:"type"`
	Title     string         `json:"title"`
	Status    int            `json:"status"`
	Detail    string         `json:"detail"`
	Error     string         `json:"error"`
	Code      string         `json:"code"`
	Reason    string         `json:"reason,omitempty"`
	ErrorCode int            `json:"error_code,omitempty"`
	RequestID string         `json:"request_id,omitempty"`
	TraceID   string         `json:"trace_id,omitempty"`
	Fields    map[string]any `json:"fields,omitempty"`
	Details   any            `json:"details,omitempty"`
}

// DefaultCodeForStatus maps an HTTP status code to a canonical snake_case code.
func DefaultCodeForStatus(status int) string {
	switch status {
	case http.StatusBadRequest:
		return "bad_request"
	case http.StatusUnauthorized:
		return "unauthorized"
	case http.StatusPaymentRequired:
		return "payment_required"
	case http.StatusForbidden:
		return "forbidden"
	case http.StatusNotFound:
		return "not_found"
	case http.StatusMethodNotAllowed:
		return "method_not_allowed"
	case http.StatusConflict:
		return "conflict"
	case http.StatusGone:
		return "gone"
	case http.StatusPreconditionFailed:
		return "precondition_failed"
	case http.StatusRequestEntityTooLarge:
		return "payload_too_large"
	case http.StatusUnsupportedMediaType:
		return "unsupported_media_type"
	case http.StatusUnprocessableEntity:
		return "validation_error"
	case http.StatusTooManyRequests:
		return "rate_limited"
	case http.StatusBadGateway:
		return "bad_gateway"
	case http.StatusServiceUnavailable:
		return "service_unavailable"
	case http.StatusGatewayTimeout:
		return "request_timeout"
	case http.StatusInternalServerError:
		return "internal_error"
	default:
		if status >= 500 {
			return "internal_error"
		}
		if status >= 400 {
			return "client_error"
		}
		return "unknown"
	}
}

// NewProblem constructs a Problem envelope populated with request correlation IDs.
func NewProblem(r *http.Request, status int, code, detail string) Problem {
	if status <= 0 {
		status = http.StatusInternalServerError
	}
	code = strings.TrimSpace(code)
	if code == "" {
		code = DefaultCodeForStatus(status)
	}
	title := http.StatusText(status)
	if title == "" {
		title = "Error"
	}
	p := Problem{
		Type:   problemTypeURI(code),
		Title:  title,
		Status: status,
		Detail: detail,
		Error:  detail,
		Code:   code,
	}
	if r != nil {
		ctx := r.Context()
		reqID := logging.RequestIDFromContext(ctx)
		if reqID == "" {
			reqID = logging.SanitizeRequestID(r.Header.Get(logging.RequestIDHeader))
		}
		p.RequestID = reqID
		p.TraceID = logging.TraceIDFromContext(ctx)
	}
	return p
}

// WriteProblem writes a Problem envelope using application/problem+json. The
// envelope always carries the request id: from r when the caller has it, else
// from the X-Request-ID header the request-id middleware set on w.
func WriteProblem(w http.ResponseWriter, r *http.Request, p Problem) {
	if p.Status <= 0 {
		p.Status = http.StatusInternalServerError
	}
	if p.Code == "" {
		p.Code = DefaultCodeForStatus(p.Status)
	}
	if p.Type == "" {
		p.Type = problemTypeURI(p.Code)
	}
	if p.Title == "" {
		p.Title = http.StatusText(p.Status)
	}
	if p.Detail == "" && p.Error != "" {
		p.Detail = p.Error
	}
	if p.Error == "" && p.Detail != "" {
		p.Error = p.Detail
	}
	if r != nil {
		if p.RequestID == "" {
			p.RequestID = logging.RequestIDFromContext(r.Context())
			if p.RequestID == "" {
				p.RequestID = logging.SanitizeRequestID(r.Header.Get(logging.RequestIDHeader))
			}
		}
		if p.TraceID == "" {
			p.TraceID = logging.TraceIDFromContext(r.Context())
		}
	}
	// A bare WriteErr(w, ...) has no request to read the id from, but the
	// request-id middleware has already put it on the response, so every one of
	// the handlers that never passed a request still answers with the id the
	// caller can quote to support and that the logs carry.
	if p.RequestID == "" {
		p.RequestID = logging.SanitizeRequestID(w.Header().Get(logging.RequestIDHeader))
	}
	if len(p.RequestID) > 128 {
		p.RequestID = p.RequestID[:128]
	}
	w.Header().Set("Content-Type", ContentTypeProblemJSON)
	w.WriteHeader(p.Status)
	if err := json.NewEncoder(w).Encode(p); err != nil && isEncodeFault(err) {
		logCtx := context.Background()
		if r != nil {
			logCtx = r.Context()
		}
		logEncodeFault(logCtx, p.Status, err)
	}
}

// WriteErrForRequest writes a Problem envelope enriched with request correlation IDs.
func WriteErrForRequest(w http.ResponseWriter, r *http.Request, status int, code, msg string) {
	WriteProblem(w, r, NewProblem(r, status, code, msg))
}

// WriteValidationErr writes a 422 Problem envelope with structured field errors.
func WriteValidationErr(w http.ResponseWriter, r *http.Request, msg string, fields map[string]any) {
	p := NewProblem(r, http.StatusUnprocessableEntity, "validation_error", msg)
	if len(fields) > 0 {
		p.Fields = fields
	}
	WriteProblem(w, r, p)
}
