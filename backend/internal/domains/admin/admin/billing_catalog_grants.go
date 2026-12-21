package admin

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// grantOperationRef names the operator's intent so a retried manual grant lands
// once. Mirrors compOperationRef: a request without a key gets no ref, because
// the ref's only job is to recognise a retry and a keyless request can never be
// one. The actor is part of the ref so two operators' keys cannot collide.
func grantOperationRef(actor *identitykit.Profile, r *http.Request) string {
	key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if key == "" {
		return ""
	}
	actorID := "unknown"
	if actor != nil && strings.TrimSpace(actor.ID) != "" {
		actorID = actor.ID
	}
	sum := sha256.Sum256([]byte(key))
	return fmt.Sprintf("admin-grant-op:%s:%x", actorID, sum[:12])
}

func (h *Handler) handleAdminCreateGrant(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBilling)
	if !ok {
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement engine unavailable")
		return
	}
	var body struct {
		ProfileID      string  `json:"profile_id"`
		EntitlementKey string  `json:"entitlement_key"`
		ContentRefType string  `json:"content_ref_type"`
		ContentRefID   string  `json:"content_ref_id"`
		Amount         *int    `json:"amount"`
		Reason         string  `json:"reason"`
		ExpiresAt      *string `json:"expires_at"`
		Replace        bool    `json:"replace"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if strings.TrimSpace(body.ProfileID) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "profile_id required")
		return
	}
	if refuseSelfGrant(w, actor, body.ProfileID) {
		return
	}
	body.EntitlementKey = strings.TrimSpace(body.EntitlementKey)
	body.ContentRefType = strings.TrimSpace(body.ContentRefType)
	body.ContentRefID = strings.TrimSpace(body.ContentRefID)
	body.Reason = strings.TrimSpace(pgtext.Text(body.Reason))
	if body.Reason == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "reason required")
		return
	}
	if (body.ContentRefType == "") != (body.ContentRefID == "") {
		httputil.WriteErr(w, http.StatusBadRequest, "content_ref_type and content_ref_id are both required")
		return
	}
	if body.EntitlementKey == "" && body.ContentRefID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "entitlement_key or content ref required")
		return
	}
	if body.EntitlementKey != "" && body.ContentRefID != "" {
		httputil.WriteErr(w, http.StatusBadRequest, "choose entitlement_key or content ref")
		return
	}
	if body.Amount != nil && body.EntitlementKey == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "entitlement_key required for meter amount")
		return
	}
	if body.Amount != nil && *body.Amount <= 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "amount must be positive")
		return
	}
	if body.Amount != nil && *body.Amount > entitlementkit.MaxMeterBalance {
		httputil.WriteErr(w, http.StatusBadRequest, "amount exceeds meter limit")
		return
	}
	var expiresAt *time.Time
	if body.ExpiresAt != nil {
		raw := strings.TrimSpace(*body.ExpiresAt)
		if raw != "" {
			t, err := time.Parse(time.RFC3339, raw)
			if err != nil {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid expires_at")
				return
			}
			// An entitlement grant replaces the account's live grant of the same
			// key, so a date already behind us revoked working access and put an
			// already-expired grant in its place, reported as success.
			if !t.After(time.Now()) {
				httputil.WriteErr(w, http.StatusBadRequest, "expires_at must be in the future")
				return
			}
			expiresAt = &t
		}
	}
	// Atomic revoke + grant (+ optional meter ledger). Meter amounts adjust the
	// ledger only — the grant row does not store Amount, so Resolve Limits are
	// not double-counted.
	replace := body.Replace || (strings.TrimSpace(body.EntitlementKey) != "" && body.Amount == nil)
	mutation, err := h.engine.AdminCreateGrantWithAudit(r.Context(), entitlementkit.AdminCreateGrantParams{
		ProfileID:      body.ProfileID,
		ActorProfileID: actor.ID,
		EntitlementKey: body.EntitlementKey,
		ContentRefType: body.ContentRefType,
		ContentRefID:   body.ContentRefID,
		MeterAmount:    body.Amount,
		Reason:         body.Reason,
		ExpiresAt:      expiresAt,
		Replace:        replace,
		OperationRef:   grantOperationRef(actor, r),
	}, func(ctx context.Context, tx audit.Executor, mutation entitlementkit.AdminGrantMutation) error {
		after, _ := json.Marshal(map[string]any{
			"profile_id": mutation.ProfileID, "entitlement_key": mutation.EntitlementKey,
			"content_ref_type": mutation.ContentRefType, "content_ref_id": mutation.ContentRefID,
			"meter_amount": mutation.MeterAmount, "reason": mutation.Reason,
			"replaced_grant_ids": mutation.ReplacedGrantIDs,
		})
		return insertAudit(ctx, tx, actor, r, auditEntry{
			Action: "billing.grant_create", Resource: "billing_grant", RecordID: mutation.ID,
			Summary: "Created admin grant for " + mutation.ProfileID, After: after,
		})
	})
	if err != nil {
		writeAdminGrantError(w, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok": true, "id": mutation.ID, "replayed": mutation.Replayed,
	})
}

type adminGrantRow struct {
	ID                  string     `json:"id"`
	ProfileID           string     `json:"profile_id"`
	ProfileLabel        string     `json:"profile_label"`
	SourceKind          string     `json:"source_kind"`
	Reason              string     `json:"reason"`
	EntitlementKey      string     `json:"entitlement_key"`
	EntitlementKind     string     `json:"entitlement_kind"`
	ContentRefType      string     `json:"content_ref_type"`
	ContentRefID        string     `json:"content_ref_id"`
	GrantAmount         int        `json:"amount,omitempty"`
	MeterAmount         int        `json:"meter_amount,omitempty"`
	StartsAt            time.Time  `json:"starts_at"`
	ExpiresAt           *time.Time `json:"expires_at"`
	RevokedAt           *time.Time `json:"revoked_at"`
	RevocationReason    string     `json:"revocation_reason,omitempty"`
	RevokedByProfileID  string     `json:"revoked_by_profile_id,omitempty"`
	CreatedAt           time.Time  `json:"created_at"`
	State               string     `json:"state"`
	Revocable           bool       `json:"revocable"`
	ReversedMeterAmount int        `json:"reversed_meter_amount,omitempty"`
}

func (h *Handler) handleAdminListGrants(w http.ResponseWriter, r *http.Request) {
	// Manual entitlement grants are the write surface's ledger, so listing them
	// follows the same boundary as revoking one. Read-only billing (support,
	// or a `view` grant) sees revenue and a customer's plan, not the comps.
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBilling); !ok {
		return
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	state := strings.TrimSpace(r.URL.Query().Get("state"))
	if state == "" {
		state = "active"
	}
	if state != "active" && state != "history" && state != "all" {
		httputil.WriteErr(w, http.StatusBadRequest, "state must be active, history, or all")
		return
	}
	sourceKind := strings.TrimSpace(r.URL.Query().Get("source_kind"))
	if sourceKind == "" {
		sourceKind = entitlementkit.GrantAdmin
	}
	// Every source a billing.grants row can carry is filterable. Support answers
	// "why does this account have this problem?" from this list, and a token
	// unlock that the filter refused to name would make that unanswerable.
	if !slices.Contains([]string{
		"all", entitlementkit.GrantAdmin, entitlementkit.GrantPurchase,
		entitlementkit.GrantPromo, entitlementkit.GrantReferral, entitlementkit.GrantToken,
	}, sourceKind) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid source_kind")
		return
	}

	where := []string{"true"}
	args := []any{}
	addArg := func(value any) string {
		args = append(args, value)
		return "$" + strconv.Itoa(len(args))
	}
	if sourceKind != "all" {
		where = append(where, "g.source_kind = "+addArg(sourceKind))
	}
	activeSQL := "g.revoked_at is null and g.starts_at <= now() and (g.expires_at is null or g.expires_at > now())"
	if state == "active" {
		where = append(where, "("+activeSQL+")")
	} else if state == "history" {
		where = append(where, "not ("+activeSQL+")")
	}
	if profileID := strings.TrimSpace(r.URL.Query().Get("profile_id")); profileID != "" {
		if _, err := database.ParseUUID(profileID); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid profile_id")
			return
		}
		where = append(where, "g.profile_id = "+addArg(profileID)+"::uuid")
	}
	if key := strings.TrimSpace(r.URL.Query().Get("entitlement_key")); key != "" {
		where = append(where, "g.entitlement_key = "+addArg(key))
	}
	if q := strings.TrimSpace(r.URL.Query().Get("q")); q != "" {
		// Taken literally, like the Accounts search: entitlement keys are full of
		// `_`, and an unescaped one matched any character in its place.
		ph := addArg(likeContains(q))
		where = append(where, "(g.id::text ilike "+ph+` escape '\' or coalesce(p.email, '') ilike `+ph+` escape '\' or coalesce(p.display_name, '') ilike `+ph+` escape '\' or coalesce(g.entitlement_key, '') ilike `+ph+` escape '\')`)
	}
	whereSQL := strings.Join(where, " and ")

	var total int
	if err := h.db.Pool().QueryRow(r.Context(), `
select count(*) from billing.grants g
left join public.profiles p on p.id = g.profile_id
where `+whereSQL, args...).Scan(&total); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "grant list failed")
		return
	}
	start, end := parsePagination(r)
	listArgs := append(append([]any{}, args...), start, end-start)
	rows, err := h.db.Pool().Query(r.Context(), `
select g.id::text, g.profile_id::text,
       coalesce(nullif(p.email, ''), nullif(p.display_name, ''), g.profile_id::text),
       g.source_kind, coalesce(g.source_id, ''), coalesce(g.entitlement_key, ''),
       coalesce(e.kind, ''), coalesce(g.content_ref_type, ''), coalesce(g.content_ref_id, ''),
       coalesce(g.amount, 0),
       coalesce((select sum(l.delta) from billing.meter_ledger l
                 where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
                   and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text
                   and l.delta > 0), 0)::int,
       g.starts_at, g.expires_at, g.revoked_at, coalesce(g.revocation_reason, ''),
       coalesce(g.revoked_by_profile_id::text, ''), g.created_at,
       case when g.revoked_at is not null then 'revoked'
            when g.expires_at is not null and g.expires_at <= now() then 'expired'
            when g.starts_at > now() then 'scheduled' else 'active' end,
       g.source_kind = 'admin' and g.revoked_at is null and g.starts_at <= now()
         and (g.expires_at is null or g.expires_at > now())
         and (coalesce(e.kind, '') <> 'meter' or exists (
           select 1 from billing.meter_ledger l
           where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
             and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text
             and l.delta > 0
         )),
       coalesce(-(select sum(l.delta) from billing.meter_ledger l
                  where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
                    and l.reason = 'admin_grant_revoke' and l.ref_id = 'admin-grant:' || g.id::text
                    and l.delta < 0), 0)::int
from billing.grants g
left join public.profiles p on p.id = g.profile_id
left join billing.entitlements e on e.key = g.entitlement_key
where `+whereSQL+`
order by g.created_at desc, g.id desc
offset $`+strconv.Itoa(len(args)+1)+` limit $`+strconv.Itoa(len(args)+2), listArgs...)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "grant list failed")
		return
	}
	defer rows.Close()
	out := make([]adminGrantRow, 0, end-start)
	for rows.Next() {
		var row adminGrantRow
		if err := rows.Scan(
			&row.ID, &row.ProfileID, &row.ProfileLabel, &row.SourceKind, &row.Reason,
			&row.EntitlementKey, &row.EntitlementKind, &row.ContentRefType, &row.ContentRefID,
			&row.GrantAmount, &row.MeterAmount, &row.StartsAt, &row.ExpiresAt, &row.RevokedAt,
			&row.RevocationReason, &row.RevokedByProfileID, &row.CreatedAt, &row.State,
			&row.Revocable, &row.ReversedMeterAmount,
		); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "grant list failed")
			return
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "grant list failed")
		return
	}
	w.Header().Set("X-Total-Count", strconv.Itoa(total))
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": out, "total": total})
}

func (h *Handler) handleAdminRevokeGrant(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBilling)
	if !ok {
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement engine unavailable")
		return
	}
	var body struct {
		Reason string `json:"reason"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	body.Reason = strings.TrimSpace(pgtext.Text(body.Reason))
	if body.Reason == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "reason required")
		return
	}
	// Characters, like every other operator reason: a byte count refused a
	// 300-character reason written in a non-Latin script.
	if utf8.RuneCountInString(body.Reason) > 500 {
		httputil.WriteErr(w, http.StatusBadRequest, "reason is too long (max 500 characters)")
		return
	}
	mutation, err := h.engine.AdminRevokeGrant(
		r.Context(), r.PathValue("id"), actor.ID, body.Reason,
		func(ctx context.Context, tx audit.Executor, mutation entitlementkit.AdminGrantMutation) error {
			before, _ := json.Marshal(map[string]any{
				"profile_id": mutation.ProfileID, "entitlement_key": mutation.EntitlementKey,
				"content_ref_type": mutation.ContentRefType, "content_ref_id": mutation.ContentRefID,
				"revoked_at": nil,
			})
			after, _ := json.Marshal(map[string]any{
				"profile_id": mutation.ProfileID, "entitlement_key": mutation.EntitlementKey,
				"content_ref_type": mutation.ContentRefType, "content_ref_id": mutation.ContentRefID,
				"revoked_at":            mutation.RevokedAt,
				"revocation_reason":     mutation.RevocationReason,
				"reversed_meter_amount": mutation.ReversedMeterAmount,
			})
			target := mutation.EntitlementKey
			if target == "" {
				target = mutation.ContentRefType + ":" + mutation.ContentRefID
			}
			return insertAudit(ctx, tx, actor, r, auditEntry{
				Action: "billing.grant_revoke", Resource: "billing_grant", RecordID: mutation.ID,
				Summary: "Revoked " + target + " grant for " + mutation.ProfileID + ": " + mutation.RevocationReason,
				Before:  before, After: after,
			})
		},
	)
	if err != nil {
		writeAdminGrantError(w, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok": true, "id": mutation.ID, "revoked_at": mutation.RevokedAt,
		"reversed_meter_amount": mutation.ReversedMeterAmount,
	})
}

func writeAdminGrantError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, entitlementkit.ErrAdminGrantInvalid):
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, entitlementkit.ErrAdminGrantNotFound):
		httputil.WriteErr(w, http.StatusNotFound, "grant not found")
	case errors.Is(err, entitlementkit.ErrAdminGrantWrongSource):
		httputil.WriteErr(w, http.StatusConflict, "only manually-created admin grants can be revoked")
	case errors.Is(err, entitlementkit.ErrAdminGrantNotActive):
		httputil.WriteErr(w, http.StatusConflict, "grant is already inactive")
	case errors.Is(err, entitlementkit.ErrAdminGrantKeyReused):
		httputil.WriteErr(w, http.StatusConflict, "this Idempotency-Key was already used for a different grant")
	case errors.Is(err, entitlementkit.ErrAdminGrantLegacyMeter):
		httputil.WriteErr(w, http.StatusConflict, "this legacy meter grant cannot be safely reversed")
	default:
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "grant operation failed")
	}
}
