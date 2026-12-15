package admin

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleListPromoCodes(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if utf8.RuneCountInString(q) > ledgerMaxQueryLen {
		httputil.WriteErr(w, http.StatusBadRequest, errLedgerQueryTooLong.Error())
		return
	}
	status := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("status")))
	if status != "" && status != "all" && !promoListStatuses[status] {
		httputil.WriteErr(w, http.StatusBadRequest,
			"status must be live, scheduled, expired, exhausted, inactive, archived, or all")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	// Status is derived (dates and capacity), so it is computed once in Go
	// rather than restated in SQL; the code ledger is small enough to filter
	// after the read.
	rows, err := h.db.Pool().Query(r.Context(), promoCodeSelect+`
where $1 = '' or c.code ilike $2 escape '\' or c.description ilike $2 escape '\'
   or coalesce(c.campaign, '') ilike $2 escape '\'
order by c.created_at desc, c.id desc
limit `+fmt.Sprint(promoListCap), q, likeContains(q))
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	now := time.Now().UTC()
	items := make([]promoCodeRow, 0, 32)
	for rows.Next() {
		row, err := scanPromoCodeRow(rows, now)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "scan failed")
			return
		}
		if status != "" && status != "all" && row.Status != status {
			continue
		}
		items = append(items, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	total := len(items)
	start, end := promoListWindow(r)
	start, end = min(start, total), min(end, total)
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"items": items[start:end], "total": total})
}

func (h *Handler) handleCreatePromoCode(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	raw, ok := decodePromoCodeBody(w, r)
	if !ok {
		return
	}
	spec := defaultPromoCodeSpec()
	if err := applyPromoCodeInput(&spec, raw, true); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := normalizePromoCodeSpec(&spec); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	// A retried create (same Idempotency-Key) answers with the code the first
	// request made, generated or typed, instead of a second code or a 409.
	ref := promoOperationRef(actor, r)
	if replayed, ok := h.replayPromoCreate(w, r, ref); ok || replayed {
		return
	}
	generated := spec.Code == ""
	var id string
	var err error
	for attempt := 0; attempt < promoCodeGenAttempts; attempt++ {
		if generated {
			if spec.Code, err = newPromoCode(spec.TrialDays); err != nil {
				httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not generate a code")
				return
			}
		}
		id, err = h.insertPromoCode(r.Context(), actor, r, spec, ref)
		if !errors.Is(err, errPromoCodeExists) || !generated {
			break
		}
	}
	// Two concurrent retries: the loser's unique violation may be the key's.
	if errors.Is(err, errPromoCodeExists) {
		if replayed, ok := h.replayPromoCreate(w, r, ref); ok || replayed {
			return
		}
	}
	switch {
	case errors.Is(err, errPromoCodeExists):
		httputil.WriteErr(w, http.StatusConflict, "a promo code with that code already exists")
		return
	case errors.Is(err, errPromoUnknownPlans):
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	case err != nil:
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not create the promo code")
		return
	}
	row, err := h.loadPromoCode(r.Context(), h.db.Pool(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read the promo code")
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, row)
}

// promoOperationRef keys a create to the console's Idempotency-Key, scoped to
// the operator the way compOperationRef scopes a gift. No key, no ref.
func promoOperationRef(actor *identitykit.Profile, r *http.Request) string {
	key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if key == "" {
		return ""
	}
	actorID := "unknown"
	if actor != nil && strings.TrimSpace(actor.ID) != "" {
		actorID = actor.ID
	}
	sum := sha256.Sum256([]byte(key))
	return fmt.Sprintf("admin-promo:%s:%x", actorID, sum[:12])
}

// replayPromoCreate answers 200 with the code an earlier request under the
// same ref created. ok reports that it wrote a response (the replay, or an
// error); replayed is false when there is nothing to replay.
func (h *Handler) replayPromoCreate(w http.ResponseWriter, r *http.Request, ref string) (replayed, ok bool) {
	if ref == "" {
		return false, false
	}
	var id string
	err := h.db.Pool().QueryRow(r.Context(),
		`select id::text from billing.promo_codes where operation_ref = $1`, ref).Scan(&id)
	if database.IsNoRows(err) {
		return false, false
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read the promo code")
		return false, true
	}
	row, err := h.loadPromoCode(r.Context(), h.db.Pool(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read the promo code")
		return false, true
	}
	httputil.WriteJSON(w, http.StatusOK, row)
	return true, true
}

func (h *Handler) insertPromoCode(ctx context.Context, actor *identitykit.Profile, r *http.Request, spec promoCodeSpec, ref string) (string, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := requirePromoPlans(ctx, tx, spec.PlanIDs); err != nil {
		return "", err
	}
	var id string
	if err := tx.QueryRow(ctx, `
insert into billing.promo_codes
  (code, description, trial_days, plan_ids, intervals, new_customers_only, max_redemptions,
   per_customer_limit, starts_at, expires_at, active, campaign, created_by_profile_id, operation_ref)
values ($1, $2, $3, $4::text[], $5::text[], $6, $7, $8, $9, $10, $11, $12, $13::uuid, $14)
returning id::text`,
		spec.Code, spec.Description, spec.TrialDays, spec.PlanIDs, spec.Intervals, spec.NewCustomersOnly,
		spec.MaxRedemptions, spec.PerCustomerLimit, spec.StartsAt, spec.ExpiresAt, spec.Active,
		spec.Campaign, actor.ID, nullableRef(ref),
	).Scan(&id); err != nil {
		if database.IsUniqueViolation(err) {
			return "", errPromoCodeExists
		}
		return "", err
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditPromoCreate, Resource: promoAuditResource, RecordID: id,
		Summary: fmt.Sprintf("Created promo code %s (%s)", spec.Code, promoTrialLabel(spec.TrialDays)),
		After:   promoSpecJSON(spec),
	}); err != nil {
		return "", err
	}
	return id, tx.Commit(ctx)
}

// promoPathID reads and validates the {id} wildcard.
func promoPathID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return "", false
	}
	return id, true
}

func (h *Handler) handlePatchPromoCode(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	id, ok := promoPathID(w, r)
	if !ok {
		return
	}
	raw, ok := decodePromoCodeBody(w, r)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not update the promo code")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var before promoCodeSpec
	err = tx.QueryRow(ctx, `
select code, description, trial_days, plan_ids, intervals, new_customers_only, max_redemptions,
       per_customer_limit, starts_at, expires_at, active, campaign
from billing.promo_codes where id = $1::uuid for update`, id,
	).Scan(&before.Code, &before.Description, &before.TrialDays, &before.PlanIDs, &before.Intervals,
		&before.NewCustomersOnly, &before.MaxRedemptions, &before.PerCustomerLimit, &before.StartsAt,
		&before.ExpiresAt, &before.Active, &before.Campaign)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, errPromoNotFound.Error())
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lookup failed")
		return
	}
	after := before
	after.PlanIDs = slices.Clone(before.PlanIDs)
	after.Intervals = slices.Clone(before.Intervals)
	if err := applyPromoCodeInput(&after, raw, false); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := normalizePromoCodeSpec(&after); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := requirePromoPlans(ctx, tx, after.PlanIDs); err != nil {
		if errors.Is(err, errPromoUnknownPlans) {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lookup failed")
		return
	}
	if _, err := tx.Exec(ctx, `
update billing.promo_codes set
  description = $2, trial_days = $3, plan_ids = $4::text[], intervals = $5::text[],
  new_customers_only = $6, max_redemptions = $7, per_customer_limit = $8, starts_at = $9,
  expires_at = $10, active = $11, campaign = $12, updated_at = now()
where id = $1::uuid`,
		id, after.Description, after.TrialDays, after.PlanIDs, after.Intervals, after.NewCustomersOnly,
		after.MaxRedemptions, after.PerCustomerLimit, after.StartsAt, after.ExpiresAt, after.Active,
		after.Campaign); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not update the promo code")
		return
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditPromoUpdate, Resource: promoAuditResource, RecordID: id,
		Summary: fmt.Sprintf("Updated promo code %s", before.Code),
		Before:  promoSpecJSON(before), After: promoSpecJSON(after),
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not update the promo code")
		return
	}
	row, err := h.loadPromoCode(ctx, h.db.Pool(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read the promo code")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, row)
}

func (h *Handler) handleArchivePromoCode(w http.ResponseWriter, r *http.Request) {
	h.setPromoCodeArchived(w, r, true)
}

func (h *Handler) handleRestorePromoCode(w http.ResponseWriter, r *http.Request) {
	h.setPromoCodeArchived(w, r, false)
}

// setPromoCodeArchived archives or restores a code. Repeating the request is a
// no-op that answers the current row and writes no second audit entry.
func (h *Handler) setPromoCodeArchived(w http.ResponseWriter, r *http.Request, archive bool) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	id, ok := promoPathID(w, r)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not update the promo code")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()
	update := `update billing.promo_codes set archived_at = now(), updated_at = now()
where id = $1::uuid and archived_at is null returning code`
	action, verb := auditPromoArchive, "Archived"
	if !archive {
		update = `update billing.promo_codes set archived_at = null, updated_at = now()
where id = $1::uuid and archived_at is not null returning code`
		action, verb = auditPromoRestore, "Restored"
	}
	var code string
	err = tx.QueryRow(ctx, update, id).Scan(&code)
	switch {
	case database.IsNoRows(err):
		// Already in the asked-for state, or no such code.
	case err != nil:
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not update the promo code")
		return
	default:
		if err := insertAudit(ctx, tx, actor, r, auditEntry{
			Action: action, Resource: promoAuditResource, RecordID: id,
			Summary: fmt.Sprintf("%s promo code %s", verb, code),
		}); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
			return
		}
		if err := tx.Commit(ctx); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not update the promo code")
			return
		}
	}
	row, err := h.loadPromoCode(ctx, h.db.Pool(), id)
	if errors.Is(err, errPromoNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read the promo code")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, row)
}

// promoRedemptionRow is one Checkout that carried the code.
type promoRedemptionRow struct {
	ID                string  `json:"id"`
	ProfileID         *string `json:"profile_id"`
	Email             *string `json:"email"`
	PlanID            string  `json:"plan_id"`
	Interval          string  `json:"interval"`
	TrialDays         int     `json:"trial_days"`
	Status            string  `json:"status"`
	StartedAt         string  `json:"started_at"`
	TrialStartedAt    *string `json:"trial_started_at"`
	ConvertedAt       *string `json:"converted_at"`
	CanceledAt        *string `json:"canceled_at"`
	CheckoutSessionID *string `json:"checkout_session_id"`
}

func (h *Handler) handleListPromoRedemptions(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	id, ok := promoPathID(w, r)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	var exists bool
	var total int
	if err := h.db.Pool().QueryRow(ctx, `
select exists (select 1 from billing.promo_codes where id = $1::uuid),
       (select count(*)::int from billing.promo_redemptions where promo_code_id = $1::uuid)`, id,
	).Scan(&exists, &total); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !exists {
		httputil.WriteErr(w, http.StatusNotFound, errPromoNotFound.Error())
		return
	}
	start, end := parsePagination(r)
	rows, err := h.db.Pool().Query(ctx, `
select r.id::text, r.profile_id::text, nullif(p.email, ''), r.plan_id, r.interval, r.trial_days,
       case when r.status = 'started' and r.started_at <= now() - interval '24 hours'
            then 'expired' else r.status end,
       r.started_at, r.trial_started_at, r.converted_at, r.canceled_at, r.checkout_session_id
from billing.promo_redemptions r
left join public.profiles p on p.id = r.profile_id
where r.promo_code_id = $1::uuid
order by r.started_at desc, r.id desc
offset $2 limit $3`, id, start, end-start)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	items := make([]promoRedemptionRow, 0, end-start)
	for rows.Next() {
		var (
			row                                     promoRedemptionRow
			startedAt                               time.Time
			trialStartedAt, convertedAt, canceledAt *time.Time
		)
		if err := rows.Scan(&row.ID, &row.ProfileID, &row.Email, &row.PlanID, &row.Interval, &row.TrialDays,
			&row.Status, &startedAt, &trialStartedAt, &convertedAt, &canceledAt, &row.CheckoutSessionID); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "scan failed")
			return
		}
		row.StartedAt = startedAt.UTC().Format(time.RFC3339)
		row.TrialStartedAt, row.ConvertedAt, row.CanceledAt =
			rfc3339Ptr(trialStartedAt), rfc3339Ptr(convertedAt), rfc3339Ptr(canceledAt)
		items = append(items, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"items": items, "total": total})
}

// promoSeriesPoint is one UTC day of redemption events: Checkouts opened with a
// code, trials that started, trials that converted and trials canceled.
type promoSeriesPoint struct {
	Date      string `json:"date"`
	Started   int    `json:"started"`
	Trialing  int    `json:"trialing"`
	Converted int    `json:"converted"`
	Canceled  int    `json:"canceled"`
}

// handlePromoOverview answers the Growth overview's promo cards for a window:
// the redemptions whose Checkout opened in it (stats derived like a code's
// own) and a zero-filled daily series of each event on the day it happened.
// Same window rules as the referral overview (?days= 7..365, default 30).
func (h *Handler) handlePromoOverview(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	days, err := parseReferralOverviewDays(r.URL.Query().Get("days"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	now := time.Now().UTC()
	start := referralWindowStart(now, days)

	var started, trialing, converted, canceled, expired int
	if err := h.db.Pool().QueryRow(ctx, `
select
  count(*) filter (where r.status = 'started' and r.started_at > now() - interval '24 hours')::int,
  count(*) filter (where r.status = 'trialing')::int,
  count(*) filter (where r.status = 'converted')::int,
  count(*) filter (where r.status = 'canceled')::int,
  count(*) filter (where r.status = 'expired'
    or (r.status = 'started' and r.started_at <= now() - interval '24 hours'))::int
from billing.promo_redemptions r
where r.started_at >= $1`, start).Scan(&started, &trialing, &converted, &canceled, &expired); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}

	rows, err := h.db.Pool().Query(ctx, `
with days as (
  select generate_series($1::date, $2::date, interval '1 day')::date as d
),
events as (
  select (started_at at time zone 'UTC')::date as d, 1 as s, 0 as t, 0 as c, 0 as x
  from billing.promo_redemptions where started_at >= $3
  union all
  select (trial_started_at at time zone 'UTC')::date, 0, 1, 0, 0
  from billing.promo_redemptions where trial_started_at >= $3
  union all
  select (converted_at at time zone 'UTC')::date, 0, 0, 1, 0
  from billing.promo_redemptions where converted_at >= $3
  union all
  select (canceled_at at time zone 'UTC')::date, 0, 0, 0, 1
  from billing.promo_redemptions where canceled_at >= $3
)
select to_char(days.d, 'YYYY-MM-DD'),
       coalesce(sum(e.s), 0)::int, coalesce(sum(e.t), 0)::int,
       coalesce(sum(e.c), 0)::int, coalesce(sum(e.x), 0)::int
from days left join events e on e.d = days.d
group by days.d
order by days.d`, start.Format("2006-01-02"), now.Format("2006-01-02"), start)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	series := make([]promoSeriesPoint, 0, days)
	for rows.Next() {
		var p promoSeriesPoint
		if err := rows.Scan(&p.Date, &p.Started, &p.Trialing, &p.Converted, &p.Canceled); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "scan failed")
			return
		}
		series = append(series, p)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"days":   days,
		"stats":  newPromoStats(started, trialing, converted, canceled, expired),
		"series": series,
	})
}
