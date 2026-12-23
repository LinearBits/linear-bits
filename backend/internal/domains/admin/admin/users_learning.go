package admin

// The Accounts module's per-learner support view: what one member has done,
// what they are enrolled in, what mail they get and what their meters say,
// read from the learning tables that nothing in the console surfaced before.
// Every block is independent — a table that does not exist on this database
// (an older environment, a feature never enabled) reports `available: false`
// and the rest of the view still answers.
//
// Read-only (the usage block may create zero-balance meter rows, exactly as
// the learner's own /api/billing/usage read does). Nothing here returns an
// unsubscribe token, a mail body, an identity subject or a credential JWS.

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5/pgtype"
)

func (h *Handler) tableExists(ctx context.Context, name string) (bool, error) {
	t, err := h.firstExistingTable(ctx, name)
	return t != "", err
}

func (h *Handler) handleUserLearning(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	id := r.PathValue("id")
	uid, err := database.ParseUUID(id)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	var xp int
	var termsVersion *string
	err = h.db.Pool().QueryRow(ctx, `select xp, terms_version from public.profiles where id = $1`, uid).Scan(&xp, &termsVersion)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "user not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "user lookup failed")
		return
	}

	view := userLearningView{ProfileID: id}
	blocks := []struct {
		name string
		dst  *map[string]any
		read func(context.Context, pgtype.UUID) (map[string]any, error)
	}{
		{"progress", &view.Progress, func(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
			return h.learningProgressBlock(ctx, uid, xp)
		}},
		{"enrollments", &view.Enrollments, h.learningEnrollmentsBlock},
		{"reviews", &view.Reviews, h.learningReviewsBlock},
		{"counts", &view.Counts, h.learningCountsBlock},
		{"mail", &view.Mail, h.learningMailBlock},
		{"terms", &view.Terms, func(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
			return h.learningTermsBlock(ctx, uid, termsVersion)
		}},
		{"identities", &view.Identities, h.learningIdentitiesBlock},
		{"referral", &view.Referral, h.learningReferralBlock},
		{"usage", &view.Usage, func(ctx context.Context, _ pgtype.UUID) (map[string]any, error) {
			if !actor.IsPlatformOwner() {
				return unavailableBlock(), nil
			}
			return h.learningUsageBlock(ctx, database.PgUUIDString(uid))
		}},
	}
	for _, b := range blocks {
		out, err := b.read(ctx, uid)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "learning "+b.name+" failed")
			return
		}
		*b.dst = out
	}
	w.Header().Set("Cache-Control", "no-store")
	h.writeStaffView(w, r, actor, database.PgUUIDString(uid), staffViewLearning, view)
}

// ---- progress ---------------------------------------------------------------

func (h *Handler) learningProgressBlock(ctx context.Context, uid pgtype.UUID, xp int) (map[string]any, error) {
	ok, err := h.tableExists(ctx, "public.problem_progress")
	if err != nil || !ok {
		return unavailableBlock(), err
	}
	var attempted, solved int
	var lastActivity *time.Time
	if err := h.db.Pool().QueryRow(ctx, `
select count(*) filter (where attempts > 0)::int,
       count(*) filter (where mastered)::int,
       max(last_attempt_at)
from public.problem_progress where profile_id = $1`, uid).Scan(&attempted, &solved, &lastActivity); err != nil {
		return nil, err
	}
	streak, active30, lastDay, err := h.learningActivityDays(ctx, uid)
	if err != nil {
		return nil, err
	}
	if lastDay != nil && (lastActivity == nil || lastDay.After(*lastActivity)) {
		lastActivity = lastDay
	}
	return map[string]any{
		"available":      true,
		"attempted":      attempted,
		"solved":         solved,
		"lastActivityAt": lastActivity,
		"xpTotal":        xp,
		"streakDays":     streak,
		"activeDays30":   active30,
	}, nil
}

// learningActivityDays reads the learner's study days (learning_activity_days,
// migration 281) and derives the current daily streak the same way the
// learner's dashboard does: consecutive UTC days ending today or yesterday.
func (h *Handler) learningActivityDays(ctx context.Context, uid pgtype.UUID) (streak, active30 int, last *time.Time, err error) {
	ok, err := h.tableExists(ctx, "public.learning_activity_days")
	if err != nil || !ok {
		return 0, 0, nil, err
	}
	rows, err := h.db.Pool().Query(ctx, `
select distinct day from public.learning_activity_days
where profile_id = $1 and day >= (current_date - interval '400 days')
order by day desc`, uid)
	if err != nil {
		return 0, 0, nil, err
	}
	defer rows.Close()
	var days []time.Time
	for rows.Next() {
		var d time.Time
		if err := rows.Scan(&d); err != nil {
			return 0, 0, nil, err
		}
		days = append(days, time.Date(d.Year(), d.Month(), d.Day(), 0, 0, 0, 0, time.UTC))
	}
	if err := rows.Err(); err != nil {
		return 0, 0, nil, err
	}
	now := time.Now().UTC()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	cutoff := today.AddDate(0, 0, -30)
	for _, d := range days {
		if !d.Before(cutoff) {
			active30++
		}
	}
	if len(days) > 0 {
		d := days[0]
		last = &d
	}
	return dailyStreakFrom(days, today), active30, last, nil
}

// ---- enrollments ------------------------------------------------------------

func (h *Handler) learningEnrollmentsBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	ok, err := h.tableExists(ctx, "public.course_enrollments")
	if err != nil || !ok {
		return unavailableBlock(), err
	}
	rows, err := h.db.Pool().Query(ctx, `
select course_id, completed_at is not null, progress, enrolled_at, updated_at
from public.course_enrollments where profile_id = $1
order by updated_at desc limit 100`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []map[string]any{}
	for rows.Next() {
		var courseID string
		var completed bool
		var progress float32
		var enrolledAt, updatedAt time.Time
		if err := rows.Scan(&courseID, &completed, &progress, &enrolledAt, &updatedAt); err != nil {
			return nil, err
		}
		status := "active"
		if completed {
			status = "completed"
		}
		items = append(items, map[string]any{
			"courseId": courseID, "status": status, "progress": progress,
			"enrolledAt": enrolledAt, "updatedAt": updatedAt,
		})
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return map[string]any{"available": true, "items": items}, nil
}

// ---- reviews ----------------------------------------------------------------

func (h *Handler) learningReviewsBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	ok, err := h.tableExists(ctx, "public.review_schedule")
	if err != nil || !ok {
		return unavailableBlock(), err
	}
	var due, scheduled int
	if err := h.db.Pool().QueryRow(ctx, `
select count(*) filter (where due <= now())::int, count(*)::int
from public.review_schedule where profile_id = $1`, uid).Scan(&due, &scheduled); err != nil {
		return nil, err
	}
	return map[string]any{"available": true, "due": due, "scheduled": scheduled}, nil
}

// ---- counts -----------------------------------------------------------------

func (h *Handler) learningCountsBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	tableNames := make([]string, len(learningCountTables))
	for i, c := range learningCountTables {
		tableNames[i] = c.table
	}
	rows, err := h.db.Pool().Query(ctx,
		`select t from unnest($1::text[]) as t where to_regclass(t) is not null`,
		tableNames,
	)
	if err != nil {
		return nil, err
	}
	exists := make(map[string]bool, len(learningCountTables))
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			rows.Close()
			return nil, err
		}
		exists[name] = true
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	out := make(map[string]any, len(learningCountTables))
	presentIdx := make([]int, 0, len(learningCountTables))
	var sqlBuf strings.Builder
	sqlBuf.WriteString("select ")
	for i, c := range learningCountTables {
		if !exists[c.table] {
			out[c.key] = nil
			continue
		}
		if len(presentIdx) > 0 {
			sqlBuf.WriteString(", ")
		}
		presentIdx = append(presentIdx, i)
		sqlBuf.WriteString("(select count(*)::int from ")
		sqlBuf.WriteString(c.table)
		sqlBuf.WriteString(" where ")
		sqlBuf.WriteString(c.owner)
		sqlBuf.WriteString(" = $1)")
	}
	if len(presentIdx) == 0 {
		return out, nil
	}
	counts := make([]int, len(presentIdx))
	scanDest := make([]any, len(presentIdx))
	for i := range presentIdx {
		scanDest[i] = &counts[i]
	}
	if err := h.db.Pool().QueryRow(ctx, sqlBuf.String(), uid).Scan(scanDest...); err != nil {
		return nil, err
	}
	for i, tblIdx := range presentIdx {
		out[learningCountTables[tblIdx].key] = counts[i]
	}
	return out, nil
}

// ---- mail -------------------------------------------------------------------

func (h *Handler) learningMailBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	out := map[string]any{
		"available": false, "reminders": nil, "drip": nil,
		"notifications": nil, "recentLifecycle": []map[string]any{},
	}
	if ok, err := h.tableExists(ctx, "public.learning_reminder_preferences"); err != nil {
		return nil, err
	} else if ok {
		out["available"] = true
		var optedIn bool
		var cadence, tz string
		var qStart, qEnd *string
		var inAt, outAt *time.Time
		var updatedAt time.Time
		err := h.db.Pool().QueryRow(ctx, `
select opted_in, cadence, timezone, quiet_hours_start::text, quiet_hours_end::text,
       opted_in_at, opted_out_at, updated_at
from public.learning_reminder_preferences where profile_id = $1`, uid).
			Scan(&optedIn, &cadence, &tz, &qStart, &qEnd, &inAt, &outAt, &updatedAt)
		if err != nil && !database.IsNoRows(err) {
			return nil, err
		}
		if err == nil {
			out["reminders"] = map[string]any{
				"optedIn": optedIn, "cadence": cadence, "timezone": tz,
				"quietHoursStart": qStart, "quietHoursEnd": qEnd,
				"optedInAt": inAt, "optedOutAt": outAt, "updatedAt": updatedAt,
			}
		}
	}
	if ok, err := h.tableExists(ctx, "public.learning_drip_preferences"); err != nil {
		return nil, err
	} else if ok {
		out["available"] = true
		var outAt *time.Time
		var createdAt time.Time
		err := h.db.Pool().QueryRow(ctx, `
select opted_out_at, created_at from public.learning_drip_preferences where profile_id = $1`, uid).
			Scan(&outAt, &createdAt)
		if err != nil && !database.IsNoRows(err) {
			return nil, err
		}
		if err == nil {
			out["drip"] = map[string]any{"optedOut": outAt != nil, "optedOutAt": outAt, "createdAt": createdAt}
		}
	}
	if ok, err := h.tableExists(ctx, "kernel.notification_preferences"); err != nil {
		return nil, err
	} else if ok {
		out["available"] = true
		rows, err := h.db.Pool().Query(ctx, `
select event, channel, cadence, enabled, timezone, quiet_hours_start::text, quiet_hours_end::text, updated_at
from kernel.notification_preferences
where profile_id = $1 and workspace = 'candidate'
order by event, channel limit 200`, uid)
		if err != nil {
			return nil, err
		}
		items := []map[string]any{}
		for rows.Next() {
			var event, channel, cadence, tz string
			var enabled bool
			var qStart, qEnd *string
			var updatedAt time.Time
			if err := rows.Scan(&event, &channel, &cadence, &enabled, &tz, &qStart, &qEnd, &updatedAt); err != nil {
				rows.Close()
				return nil, err
			}
			items = append(items, map[string]any{
				"event": event, "channel": channel, "cadence": cadence, "enabled": enabled,
				"timezone": tz, "quietHoursStart": qStart, "quietHoursEnd": qEnd, "updatedAt": updatedAt,
			})
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return nil, err
		}
		out["notifications"] = items
	}
	if ok, err := h.tableExists(ctx, "public.learning_lifecycle_mail"); err != nil {
		return nil, err
	} else if ok {
		out["available"] = true
		rows, err := h.db.Pool().Query(ctx, `
select kind, sent_at from public.learning_lifecycle_mail
where profile_id = $1 order by sent_at desc limit 10`, uid)
		if err != nil {
			return nil, err
		}
		items := []map[string]any{}
		for rows.Next() {
			var kind string
			var sentAt time.Time
			if err := rows.Scan(&kind, &sentAt); err != nil {
				rows.Close()
				return nil, err
			}
			// The table records a send, never a bounce, so every row is "sent".
			items = append(items, map[string]any{"kind": kind, "sentAt": sentAt, "status": "sent"})
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return nil, err
		}
		out["recentLifecycle"] = items
	}
	return out, nil
}

// ---- terms ------------------------------------------------------------------

func (h *Handler) learningTermsBlock(ctx context.Context, uid pgtype.UUID, profileVersion *string) (map[string]any, error) {
	ok, err := h.tableExists(ctx, "public.terms_acceptances")
	if err != nil || !ok {
		return unavailableBlock(), err
	}
	var version, surface *string
	var acceptedAt *time.Time
	err = h.db.Pool().QueryRow(ctx, `
select version, accepted_at, surface from public.terms_acceptances
where profile_id = $1 order by accepted_at desc, id desc limit 1`, uid).Scan(&version, &acceptedAt, &surface)
	if err != nil && !database.IsNoRows(err) {
		return nil, err
	}
	if version == nil {
		version = profileVersion
	}
	return map[string]any{
		"available": true, "version": version, "acceptedAt": acceptedAt, "surface": surface,
		"profileVersion": profileVersion,
	}, nil
}

// ---- identities -------------------------------------------------------------

func (h *Handler) learningIdentitiesBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	ok, err := h.tableExists(ctx, "public.auth_identities")
	if err != nil || !ok {
		return unavailableBlock(), err
	}
	rows, err := h.db.Pool().Query(ctx, `
select provider, email_verified, phone_verified, created_at, updated_at
from public.auth_identities where profile_id = $1 order by created_at`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []map[string]any{}
	for rows.Next() {
		var provider string
		var emailVerified, phoneVerified bool
		var createdAt, updatedAt time.Time
		if err := rows.Scan(&provider, &emailVerified, &phoneVerified, &createdAt, &updatedAt); err != nil {
			return nil, err
		}
		items = append(items, map[string]any{
			"provider": provider, "verified": emailVerified || phoneVerified,
			"createdAt": createdAt, "lastUsedAt": updatedAt,
		})
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return map[string]any{"available": true, "items": items}, nil
}

// ---- referral ---------------------------------------------------------------

func (h *Handler) learningReferralBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	ok, err := h.tableExists(ctx, "public.referral_codes")
	if err != nil || !ok {
		return unavailableBlock(), err
	}
	var code *string
	err = h.db.Pool().QueryRow(ctx, `select code from public.referral_codes where profile_id = $1`, uid).Scan(&code)
	if err != nil && !database.IsNoRows(err) {
		return nil, err
	}
	var claims, rewarded int
	if err := h.db.Pool().QueryRow(ctx, `
select count(*)::int, count(*) filter (where referrer_rewarded_at is not null)::int
from public.comp_invitations
where source = 'referral' and referrer_profile_id = $1`, uid).Scan(&claims, &rewarded); err != nil {
		return nil, err
	}
	return map[string]any{"available": true, "code": code, "claims": claims, "rewardsGranted": rewarded}, nil
}
