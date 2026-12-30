// Package audit writes rows to platform.audit_logs (platform + admin audit log).
//
// It is a platform package: any domain that performs a privileged mutation
// records it here instead of importing internal/admin, which owns only the
// read side (the audit browser).
package audit

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
)

// Canonical audit action verbs shared across admin domains.
const (
	ActionCreate    = "create"
	ActionUpdate    = "update"
	ActionDelete    = "delete"
	ActionConfig    = "config_change"
	ActionPublish   = "publish"
	ActionUnpublish = "unpublish"
	// ActionView records a staff read of one person's data.
	ActionView = "view"
)

// Entry is one audit row before the request-derived columns are added.
type Entry struct {
	Action   string
	Resource string
	RecordID string
	Summary  string
	Before   json.RawMessage
	After    json.RawMessage
}

// RequestMeta carries HTTP request provenance without requiring repository or
// service layers to depend on *http.Request.
type RequestMeta struct {
	IPAddress any
	UserAgent string
	RequestID string
}

// RequestMetaFromRequest extracts request provenance for audit logging at the
// HTTP handler boundary.
func RequestMetaFromRequest(r *http.Request) RequestMeta {
	if r == nil {
		return RequestMeta{}
	}
	return RequestMeta{
		IPAddress: clientip.From(r),
		UserAgent: ClipUTF8(r.UserAgent(), 512),
		RequestID: ClipUTF8(strings.TrimSpace(r.Header.Get("X-Request-ID")), 128),
	}
}

// Executor is satisfied by *pgxpool.Pool and pgx.Tx.
type Executor interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

// Record writes one audit row best-effort: an audit failure must never fail or
// roll back the operation being recorded, so nothing is returned.
func Record(ctx context.Context, exec Executor, actor *identitykit.Profile, r *http.Request, action, resource, recordID, summary string) {
	if exec == nil || r == nil {
		return
	}
	RecordWithMeta(ctx, exec, actor, RequestMetaFromRequest(r), action, resource, recordID, summary)
}

// RecordWithMeta writes one audit row best-effort using transport-neutral RequestMeta.
func RecordWithMeta(ctx context.Context, exec Executor, actor *identitykit.Profile, meta RequestMeta, action, resource, recordID, summary string) {
	RecordEntryWithMeta(ctx, exec, actor, meta, Entry{
		Action: action, Resource: resource, RecordID: recordID, Summary: summary,
	})
}

// RecordEntry writes one Entry best-effort: an audit failure never fails or
// rolls back the operation being recorded.
func RecordEntry(ctx context.Context, exec Executor, actor *identitykit.Profile, r *http.Request, e Entry) {
	RecordEntryWithMeta(ctx, exec, actor, RequestMetaFromRequest(r), e)
}

// RecordEntryWithMeta writes one Entry best-effort using transport-neutral RequestMeta.
func RecordEntryWithMeta(ctx context.Context, exec Executor, actor *identitykit.Profile, meta RequestMeta, e Entry) {
	if exec == nil {
		return
	}
	if err := InsertEntryWithMeta(ctx, exec, actor, meta, e); err != nil {
		slog.WarnContext(ctx, "admin: audit insert failed", "error", err, "action", e.Action, "resource", e.Resource)
	}
}

// Insert writes one audit row and returns the error, for callers that put the
// row in the mutation's own transaction.
func Insert(
	ctx context.Context,
	exec Executor,
	actor *identitykit.Profile,
	r *http.Request,
	action, resource, recordID, summary string,
	before, after json.RawMessage,
) error {
	if exec == nil || r == nil {
		return fmt.Errorf("audit executor and request are required")
	}
	return InsertEntryWithMeta(ctx, exec, actor, RequestMetaFromRequest(r), Entry{
		Action: action, Resource: resource, RecordID: recordID, Summary: summary,
		Before: before, After: after,
	})
}

// InsertWithMeta writes one audit row using transport-neutral RequestMeta.
func InsertWithMeta(
	ctx context.Context,
	exec Executor,
	actor *identitykit.Profile,
	meta RequestMeta,
	action, resource, recordID, summary string,
	before, after json.RawMessage,
) error {
	if exec == nil {
		return fmt.Errorf("audit executor is required")
	}
	return InsertEntryWithMeta(ctx, exec, actor, meta, Entry{
		Action: action, Resource: resource, RecordID: recordID, Summary: summary,
		Before: before, After: after,
	})
}

// InsertEntry is Insert without the nil guards; exec and r must be non-nil.
func InsertEntry(ctx context.Context, exec Executor, actor *identitykit.Profile, r *http.Request, e Entry) error {
	return InsertEntryWithMeta(ctx, exec, actor, RequestMetaFromRequest(r), e)
}

// InsertEntryWithMeta is InsertWithMeta without nil checks.
func InsertEntryWithMeta(ctx context.Context, exec Executor, actor *identitykit.Profile, meta RequestMeta, e Entry) error {
	var actorID *string
	var actorEmail, actorRole string
	if actor != nil {
		if id := strings.TrimSpace(actor.ID); id != "" {
			actorID = &id
		}
		actorEmail = actor.Email
		actorRole = actor.ResolvedAdminRole()
	}
	ua := ClipUTF8(meta.UserAgent, 512)
	requestID := ClipUTF8(strings.TrimSpace(meta.RequestID), 128)
	_, err := exec.Exec(ctx, `
insert into platform.audit_logs
  (source_domain, actor_profile_id, actor_email, actor_role,
   action, resource, record_id, summary, before_json, after_json, metadata, ip_address, user_agent)
values ('pad_admin', $1::uuid, $2, $3,
   $4, $5, $6, $7, $8::jsonb, $9::jsonb,
   case when $12::text is null then '{}'::jsonb else jsonb_build_object('request_id', $12::text) end,
   $10, $11)`,
		actorID, nullIfEmpty(actorEmail), nullIfEmpty(actorRole), e.Action, e.Resource,
		nullIfEmpty(e.RecordID), nullIfEmpty(e.Summary), rawOrNil(e.Before), rawOrNil(e.After),
		meta.IPAddress, nullIfEmpty(ua), nullIfEmpty(requestID),
	)
	return err
}

// InsertViewOnce records that actor read one block of a person's data (resource
// and subjectID name the record, block the part of it shown), unless the same
// actor already has a view row for that block and subject newer than window: a
// support session that reloads the page leaves one row, not one per request.
// It reports whether a row was written.
func InsertViewOnce(
	ctx context.Context,
	exec Executor,
	actor *identitykit.Profile,
	meta RequestMeta,
	resource, subjectID, block, summary string,
	window time.Duration,
) (bool, error) {
	if exec == nil {
		return false, fmt.Errorf("audit executor is required")
	}
	var actorID *string
	var actorEmail, actorRole string
	if actor != nil {
		if id := strings.TrimSpace(actor.ID); id != "" {
			actorID = &id
		}
		actorEmail = actor.Email
		actorRole = actor.ResolvedAdminRole()
	}
	after, err := json.Marshal(map[string]string{"block": block})
	if err != nil {
		return false, err
	}
	tag, err := exec.Exec(ctx, `
insert into platform.audit_logs
  (source_domain, actor_profile_id, actor_email, actor_role,
   action, resource, record_id, summary, after_json, metadata, ip_address, user_agent)
select 'pad_admin', $1::uuid, $2, $3,
   '`+ActionView+`', $4, $5, $6, $7::jsonb,
   case when $10::text is null then '{}'::jsonb else jsonb_build_object('request_id', $10::text) end,
   $8, $9
where not exists (
  select 1 from platform.audit_logs
   where resource = $4 and record_id = $5 and action = '`+ActionView+`'
     and actor_profile_id = $1::uuid and after_json ->> 'block' = $11
     and created_at > now() - $12::int * interval '1 second')`,
		actorID, nullIfEmpty(actorEmail), nullIfEmpty(actorRole), resource, subjectID,
		nullIfEmpty(summary), string(after), meta.IPAddress,
		nullIfEmpty(ClipUTF8(meta.UserAgent, 512)), nullIfEmpty(ClipUTF8(strings.TrimSpace(meta.RequestID), 128)),
		block, int(window/time.Second),
	)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

// ClipUTF8 bounds client-supplied text for a text column to maxBytes. Headers
// and form values may carry arbitrary bytes, and a byte cut can split a UTF-8
// sequence; either way Postgres refuses the row, and since the audit insert
// shares the mutation's transaction, one odd User-Agent failed every admin
// write it sent.
func ClipUTF8(v string, maxBytes int) string {
	v = strings.ToValidUTF8(v, "")
	if len(v) <= maxBytes {
		return v
	}
	cut := maxBytes
	for cut > 0 && !utf8.RuneStart(v[cut]) {
		cut--
	}
	return v[:cut]
}

// ClipRunes keeps at most maxRunes Unicode scalar values from s, never splitting a rune.
func ClipRunes(s string, maxRunes int) string {
	if maxRunes <= 0 {
		return ""
	}
	if utf8.RuneCountInString(s) <= maxRunes {
		return s
	}
	return string([]rune(s)[:maxRunes])
}

func nullIfEmpty(s string) any {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return s
}

func rawOrNil(r json.RawMessage) any {
	if len(r) == 0 {
		return nil
	}
	return string(r)
}
